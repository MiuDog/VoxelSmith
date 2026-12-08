/**
 * Writes resolved slots into a voxel builder. Each slot writes only inside its own voxel
 * box (`slotVoxelBox`), so slots never overwrite each other.
 *
 * Every face / edge / corner form has a recipe here; a style only supplies materials and
 * grammar knobs, so a new style automatically renders every structural state.
 */
import type { VoxelGridBuilderLike } from "@/engine/core/types";
import { DEFAULT_METRICS, LatticeMetrics, SlotCoord, facesAround, slotAxis, slotVoxelBox } from "@/engine/spatial/lattice";
import { hashSlot } from "@/engine/spatial/hash";
import { solveRoofs, voxelizeRoofs } from "@/engine/spatial/roofs";
import type { SpatialResolver } from "@/engine/spatial/resolver";
import type {
  CornerForm,
  EdgeForm,
  EdgeResolution,
  FaceForm,
  FaceResolution,
  MaterialRole,
  RuleSet,
  SlotResolution,
  StyleSpec,
  CornerResolution,
} from "@/engine/spatial/types";

type Box = { min: [number, number, number]; max: [number, number, number] };

interface Ctx {
  out: VoxelGridBuilderLike;
  style: StyleSpec;
  slot: SlotCoord;
  box: Box;
  resolver: SpatialResolver;
}

function pick(ctx: Ctx, role: MaterialRole): string {
  return pickMaterial(ctx.style, role, ctx.slot);
}

function pickMaterial(style: StyleSpec, role: MaterialRole, at: SlotCoord): string {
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

const fillBox = (ctx: Ctx, role: MaterialRole) => {
  const { min, max } = ctx.box;
  ctx.out.fill(min[0], min[1], min[2], max[0], max[1], max[2], pick(ctx, role));
};

/** Local (u, v) on a vertical face: u runs along the wall, v up from its bottom. */
function faceLocal(ctx: Ctx, u: number, v: number): [number, number, number] {
  const { min } = ctx.box;
  return slotAxis(ctx.slot) === 0 ? [min[0], min[1] + v, min[2] + u] : [min[0] + u, min[1] + v, min[2]];
}

const wallRole = (ctx: Ctx): MaterialRole => (ctx.slot.ly <= 1 ? "wall" : "wall_upper");

/** Role of the nearest horizontal face around an edge/corner, so seams match the surface. */
function surfaceRole(ctx: Ctx, fallback: MaterialRole): MaterialRole {
  for (const f of facesAround(ctx.slot)) {
    if (slotAxis(f) !== 1) continue;
    const r = ctx.resolver.get(f);
    if (r?.kind !== "face") continue;
    if (r.form === "roof") return "roof";
    if (r.form === "foundation") return "base";
    if (r.form === "floor" || r.form === "soffit") return "floor";
  }
  return fallback;
}

const FACING = { "+x": "east", "-x": "west", "+z": "south", "-z": "north", "+y": "up", "-y": "down" } as const;

const FACE_RECIPES: Record<FaceForm, (ctx: Ctx, r: FaceResolution) => void> = {
  none: () => {},
  open: () => {},
  passage: () => {},
  wall: (ctx) => fillBox(ctx, wallRole(ctx)),
  window: (ctx) => {
    fillBox(ctx, wallRole(ctx));
    const glass = pick(ctx, "glass");
    for (let u = 1; u <= 3; u++) for (let v = 2; v <= 3; v++) ctx.out.set(...faceLocal(ctx, u, v), glass);
  },
  door: (ctx, r) => {
    fillBox(ctx, wallRole(ctx));
    const door = pick(ctx, "opening");
    const facing = FACING[r.outward];
    ctx.out.set(...faceLocal(ctx, 2, 0), door, { facing, half: "lower", hinge: "left", open: "false" });
    ctx.out.set(...faceLocal(ctx, 2, 1), door, { facing, half: "upper", hinge: "left", open: "false" });
  },
  partition: (ctx) => {
    fillBox(ctx, wallRole(ctx));
    for (let v = 0; v <= 2; v++) ctx.out.set(...faceLocal(ctx, 2, v), "minecraft:air");
  },
  railing: (ctx) => {
    const rail = pick(ctx, "railing");
    for (let u = 0; u <= 4; u++) ctx.out.set(...faceLocal(ctx, u, 0), rail);
  },
  floor: (ctx) => fillBox(ctx, "floor"),
  soffit: (ctx) => fillBox(ctx, "floor"),
  foundation: (ctx) => fillBox(ctx, "base"),
  roof: (ctx) => fillBox(ctx, "roof"),
};

const EDGE_RECIPES: Record<EdgeForm, (ctx: Ctx, r: EdgeResolution) => void> = {
  none: () => {},
  corner_post: (ctx) => fillBox(ctx, "structure"),
  inner_corner: (ctx) => fillBox(ctx, "structure"),
  double_corner: (ctx) => fillBox(ctx, "structure"),
  pilaster: (ctx) => fillBox(ctx, ctx.style.grammar.corner === "post" ? "structure" : wallRole(ctx)),
  eave: (ctx) => fillBox(ctx, "trim"),
  roof_seam: (ctx) => fillBox(ctx, "roof"),
  setback: (ctx) => fillBox(ctx, "trim"),
  floor_band: (ctx) => fillBox(ctx, ctx.style.grammar.floorBand ? "trim" : wallRole(ctx)),
  plinth: (ctx) => fillBox(ctx, ctx.style.grammar.base === "plinth" ? "base" : "floor"),
  overhang: (ctx) => fillBox(ctx, "floor"),
  floor_seam: (ctx) => fillBox(ctx, surfaceRole(ctx, "floor")),
  rail_joint: (ctx) => ctx.out.set(ctx.box.min[0], ctx.box.min[1], ctx.box.min[2], pick(ctx, "railing")),
};

const CORNER_RECIPES: Record<CornerForm, (ctx: Ctx, r: CornerResolution) => void> = {
  none: () => {},
  post_cap: (ctx) => fillBox(ctx, "structure"),
  post_base: (ctx) => fillBox(ctx, "structure"),
  post_hang: (ctx) => fillBox(ctx, "structure"),
  post_joint: (ctx) => fillBox(ctx, "structure"),
  inner_joint: (ctx) => fillBox(ctx, "structure"),
  roof_joint: (ctx) => fillBox(ctx, "roof"),
  floor_joint: (ctx) => fillBox(ctx, surfaceRole(ctx, "floor")),
  wall_joint: (ctx) => fillBox(ctx, ctx.style.grammar.floorBand ? "trim" : wallRole(ctx)),
};

/** All forms a style must be able to render; used by completeness checks and tests. */
export const RENDERED_FORMS = {
  face: Object.keys(FACE_RECIPES) as FaceForm[],
  edge: Object.keys(EDGE_RECIPES) as EdgeForm[],
  corner: Object.keys(CORNER_RECIPES) as CornerForm[],
};

export function voxelizeSlot(r: SlotResolution, ctxBase: Omit<Ctx, "slot" | "box" | "style">, rules: RuleSet, defaultStyle: string, metrics: LatticeMetrics): void {
  if (r.kind === "center" || r.kind === "junction") return; // centers are interior space; junctions are hints for now
  const style = rules.styles[r.style ?? defaultStyle] ?? rules.styles[defaultStyle];
  if (!style) return;
  const ctx: Ctx = { ...ctxBase, style, slot: r.slot, box: slotVoxelBox(r.slot, metrics) };
  if (r.kind === "face") (FACE_RECIPES as Record<string, typeof FACE_RECIPES.none>)[r.form]?.(ctx, r);
  else if (r.kind === "edge") (EDGE_RECIPES as Record<string, typeof EDGE_RECIPES.none>)[r.form]?.(ctx, r);
  else (CORNER_RECIPES as Record<string, typeof CORNER_RECIPES.none>)[r.form]?.(ctx, r);
}

export function voxelizeSpatial(
  resolver: SpatialResolver,
  rules: RuleSet,
  out: VoxelGridBuilderLike,
  opts: { defaultStyle: string; metrics?: LatticeMetrics }
): void {
  const metrics = opts.metrics ?? DEFAULT_METRICS;
  for (const r of resolver.all()) voxelizeSlot(r, { out, resolver }, rules, opts.defaultStyle, metrics);
  // Roof volumes occupy the air above roof faces, after all slots are written.
  const regions = solveRoofs(resolver, rules, { defaultStyle: opts.defaultStyle, metrics, isSolidAt: (c) => resolver.isSolidCell(c) });
  voxelizeRoofs(regions, rules, out, (styleId, role, x, y, z) => pickMaterial(rules.styles[styleId], role, { lx: x, ly: y, lz: z }));
}

/** Problems that would stop a style from rendering every structural state. */
export function checkStyleCompleteness(style: StyleSpec, knownBlock?: (id: string) => boolean): string[] {
  const problems: string[] = [];
  const roles: MaterialRole[] = ["structure", "wall", "wall_upper", "roof", "floor", "trim", "opening", "glass", "railing", "base"];
  for (const role of roles) {
    const list = style.materials[role];
    if (!list?.length) problems.push(`${style.id}: 缺少材質角色 ${role}`);
    else for (const w of list) if (knownBlock && !knownBlock(w.block)) problems.push(`${style.id}: ${role} 使用未知方塊 ${w.block}`);
  }
  return problems;
}
