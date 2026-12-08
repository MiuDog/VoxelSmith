/**
 * Writes resolved slots into a voxel builder. Each slot writes only inside its own voxel
 * box (`slotVoxelBox`), so slots never overwrite each other.
 *
 * Presentation belongs to the style: every style carries a `render` table with a recipe
 * for every face / edge / corner form, and each slot is drawn by the style of the cell
 * that owns it. `NEUTRAL_RENDERER` is the white-box presentation and the starting point
 * for new styles.
 */
import type { VoxelGridBuilderLike } from "@/engine/core/types";
import { DEFAULT_METRICS, LatticeMetrics, SlotCoord, cellOfCenter, facesAround, slotAxis, slotVoxelBox } from "@/engine/spatial/lattice";
import { hashSlot } from "@/engine/spatial/hash";
import { solveRoofs, voxelizeRoofs } from "@/engine/spatial/roofs";
import type { SpatialResolver } from "@/engine/spatial/resolver";
import { dropBelow, onMass, wallSides } from "@/engine/spatial/cellForms";
import { MASSING_FORMS } from "@/engine/spatial/massing";
import { isMassingRenderer } from "@/engine/spatial/types";
import type {
  CellRecipeContext,
  CenterResolution,
  MaterialRole,
  RecipeContext,
  RuleSet,
  SlotResolution,
  StyleRenderer,
  StyleSpec,
} from "@/engine/spatial/types";

export const MATERIAL_ROLES: MaterialRole[] = ["structure", "wall", "wall_upper", "roof", "floor", "trim", "opening", "glass", "railing", "base"];

export function pickMaterial(style: StyleSpec, role: MaterialRole, at: SlotCoord): string {
  const list = style.materials[role];
  if (list.length === 1) return list[0].block;
  const total = list.reduce((n, w) => n + (w.weight ?? 1), 0);
  let r = (hashSlot(at, role.length) / 2 ** 32) * total;
  for (const w of list) {
    r -= w.weight ?? 1;
    if (r < 0) return w.block;
  }
  return list[list.length - 1].block;
}

function makeContext(style: StyleSpec, slot: SlotCoord, out: VoxelGridBuilderLike, resolver: SpatialResolver, metrics: LatticeMetrics): RecipeContext {
  const box = slotVoxelBox(slot, metrics);
  const inside = (x: number, y: number, z: number) =>
    x >= box.min[0] && x <= box.max[0] && y >= box.min[1] && y <= box.max[1] && z >= box.min[2] && z <= box.max[2];
  const ctx: RecipeContext = {
    style,
    slot,
    box,
    pick: (role) => pickMaterial(style, role, slot),
    fill: (role) => out.fill(box.min[0], box.min[1], box.min[2], box.max[0], box.max[1], box.max[2], ctx.pick(role)),
    set: (x, y, z, block, props) => {
      if (inside(x, y, z)) out.set(x, y, z, block, props);
    },
    faceLocal: (u, v) => (slotAxis(slot) === 0 ? [box.min[0], box.min[1] + v, box.min[2] + u] : [box.min[0] + u, box.min[1] + v, box.min[2]]),
    wallRole: () => (slot.ly <= 1 ? "wall" : "wall_upper"),
    surfaceRole: (fallback) => {
      for (const f of facesAround(slot)) {
        if (slotAxis(f) !== 1) continue;
        const r = resolver.get(f);
        if (r?.kind !== "face") continue;
        if (r.form === "roof") return "roof";
        if (r.form === "foundation") return "base";
        if (r.form === "floor" || r.form === "soffit") return "floor";
      }
      return fallback;
    },
    resolve: (s) => resolver.get(s),
  };
  return ctx;
}

const FACING = { "+x": "east", "-x": "west", "+z": "south", "-z": "north", "+y": "up", "-y": "down" } as const;
const nothing = () => {};
const fillWith = (role: MaterialRole) => (ctx: RecipeContext) => ctx.fill(role);

/** White-box presentation; also the base that other styles copy and change. */
export const NEUTRAL_RENDERER: StyleRenderer = {
  face: {
    none: nothing,
    open: nothing,
    passage: nothing,
    wall: (ctx) => ctx.fill(ctx.wallRole()),
    window: (ctx) => {
      ctx.fill(ctx.wallRole());
      const glass = ctx.pick("glass");
      for (let u = 1; u <= 3; u++) for (let v = 2; v <= 3; v++) ctx.set(...ctx.faceLocal(u, v), glass);
    },
    door: (ctx, r) => {
      ctx.fill(ctx.wallRole());
      const door = ctx.pick("opening");
      const facing = FACING[r.outward];
      ctx.set(...ctx.faceLocal(2, 0), door, { facing, half: "lower", hinge: "left", open: "false" });
      ctx.set(...ctx.faceLocal(2, 1), door, { facing, half: "upper", hinge: "left", open: "false" });
    },
    partition: (ctx) => {
      ctx.fill(ctx.wallRole());
      for (let v = 0; v <= 2; v++) ctx.set(...ctx.faceLocal(2, v), "minecraft:air");
    },
    railing: (ctx) => {
      const rail = ctx.pick("railing");
      for (let u = 0; u <= 4; u++) ctx.set(...ctx.faceLocal(u, 0), rail);
    },
    floor: fillWith("floor"),
    soffit: fillWith("floor"),
    foundation: fillWith("base"),
    roof: fillWith("roof"),
  },
  edge: {
    none: nothing,
    corner_post: fillWith("structure"),
    inner_corner: fillWith("structure"),
    double_corner: fillWith("structure"),
    pilaster: (ctx) => ctx.fill(ctx.style.grammar.corner === "post" ? "structure" : ctx.wallRole()),
    eave: fillWith("trim"),
    roof_seam: fillWith("roof"),
    setback: fillWith("trim"),
    floor_band: (ctx) => ctx.fill(ctx.style.grammar.floorBand ? "trim" : ctx.wallRole()),
    plinth: (ctx) => ctx.fill(ctx.style.grammar.base === "plinth" ? "base" : "floor"),
    overhang: fillWith("floor"),
    floor_seam: (ctx) => ctx.fill(ctx.surfaceRole("floor")),
    rail_joint: (ctx) => ctx.set(ctx.box.min[0], ctx.box.min[1], ctx.box.min[2], ctx.pick("railing")),
  },
  corner: {
    none: nothing,
    post_cap: fillWith("structure"),
    post_base: fillWith("structure"),
    post_hang: fillWith("structure"),
    post_joint: fillWith("structure"),
    inner_joint: fillWith("structure"),
    roof_joint: fillWith("roof"),
    floor_joint: (ctx) => ctx.fill(ctx.surfaceRole("floor")),
    wall_joint: (ctx) => ctx.fill(ctx.style.grammar.floorBand ? "trim" : ctx.wallRole()),
  },
};

/** All forms a style must present; used by completeness checks and tests. */
export const RENDERED_FORMS = {
  face: Object.keys(NEUTRAL_RENDERER.face) as Array<keyof StyleRenderer["face"]>,
  edge: Object.keys(NEUTRAL_RENDERER.edge) as Array<keyof StyleRenderer["edge"]>,
  corner: Object.keys(NEUTRAL_RENDERER.corner) as Array<keyof StyleRenderer["corner"]>,
};

export function voxelizeSlot(
  r: SlotResolution,
  env: { out: VoxelGridBuilderLike; resolver: SpatialResolver },
  rules: RuleSet,
  defaultStyle: string,
  metrics: LatticeMetrics
): void {
  if (r.kind === "center" || r.kind === "junction") return; // centers are interior space; junctions are hints for now
  const style = rules.styles[r.style ?? defaultStyle] ?? rules.styles[defaultStyle];
  if (!style || isMassingRenderer(style.render)) return; // massing styles draw whole cells instead
  const render = style.render;
  const ctx = makeContext(style, r.slot, env.out, env.resolver, metrics);
  if (r.kind === "face") render.face[r.form](ctx, r);
  else if (r.kind === "edge") render.edge[r.form](ctx, r);
  else render.corner[r.form](ctx, r);
}

export function voxelizeSpatial(
  resolver: SpatialResolver,
  rules: RuleSet,
  out: VoxelGridBuilderLike,
  opts: { defaultStyle: string; metrics?: LatticeMetrics }
): void {
  const metrics = opts.metrics ?? DEFAULT_METRICS;
  voxelizeMassing(resolver, rules, out, opts.defaultStyle, metrics);
  for (const r of resolver.all()) voxelizeSlot(r, { out, resolver }, rules, opts.defaultStyle, metrics);
  // Roof volumes occupy the air above roof faces, after all slots are written.
  const regions = solveRoofs(resolver, rules, { defaultStyle: opts.defaultStyle, metrics, isSolidAt: (c) => resolver.isSolidCell(c) });
  voxelizeRoofs(regions, rules, out, (styleId, role, x, y, z) => pickMaterial(rules.styles[styleId], role, { lx: x, ly: y, lz: z }));
}

/** Lighter shapes first so rooms win the boundary planes they share with decks and covers. */
const FAMILY_ORDER = { cover: 0, deck: 1, stair: 2, volume: 3 } as const;

/** Draws every cell whose style is a massing style (one shape per cell form). */
export function voxelizeMassing(
  resolver: SpatialResolver,
  rules: RuleSet,
  out: VoxelGridBuilderLike,
  defaultStyle: string,
  metrics: LatticeMetrics = DEFAULT_METRICS
): void {
  const cells: Array<{ r: CenterResolution; style: StyleSpec }> = [];
  for (const r of resolver.all()) {
    if (r.kind !== "center") continue;
    const style = rules.styles[r.style] ?? rules.styles[defaultStyle];
    if (style && isMassingRenderer(style.render)) cells.push({ r, style });
  }
  cells.sort((a, b) => FAMILY_ORDER[a.r.family] - FAMILY_ORDER[b.r.family]);
  const q = resolver.formQuery;
  for (const { r, style } of cells) {
    if (!isMassingRenderer(style.render)) continue;
    const cell = cellOfCenter(r.slot);
    const sx = metrics.strideXZ;
    const sy = metrics.strideY;
    const min: [number, number, number] = [cell.cx * sx, cell.cy * sy, cell.cz * sx];
    const ctx: CellRecipeContext = {
      style,
      cell,
      box: { min, max: [min[0] + sx, min[1] + sy, min[2] + sx] },
      stride: { xz: sx, y: sy },
      pick: (role) => pickMaterial(style, role, r.slot),
      fill: (x0, y0, z0, x1, y1, z1, role) => out.fill(x0, y0, z0, x1, y1, z1, pickMaterial(style, role, r.slot)),
      wallSides: wallSides(q, cell),
      dropBelow: dropBelow(q, cell),
      onMass: onMass(q, cell),
      resolve: (s) => resolver.get(s),
    };
    style.render.cell[r.form](ctx, r);
  }
}

/** Problems that would stop a style from presenting every structural state. */
export function checkStyleCompleteness(style: StyleSpec, knownBlock?: (id: string) => boolean): string[] {
  const problems: string[] = [];
  for (const role of MATERIAL_ROLES) {
    const list = style.materials[role];
    if (!list?.length) problems.push(`${style.id}: 缺少材質角色 ${role}`);
    else for (const w of list) if (knownBlock && !knownBlock(w.block)) problems.push(`${style.id}: ${role} 使用未知方塊 ${w.block}`);
  }
  if (style.render && isMassingRenderer(style.render)) {
    for (const form of MASSING_FORMS)
      if (typeof (style.render.cell as Record<string, unknown>)[form] !== "function") problems.push(`${style.id}: 沒有定義 cell:${form} 的呈現方式`);
    return problems;
  }
  for (const kind of ["face", "edge", "corner"] as const)
    for (const form of RENDERED_FORMS[kind])
      if (typeof ((style.render as StyleRenderer | undefined)?.[kind] as Record<string, unknown> | undefined)?.[form] !== "function")
        problems.push(`${style.id}: 沒有定義 ${kind}:${form} 的呈現方式`);
  return problems;
}
