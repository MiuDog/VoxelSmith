/**
 * 中世紀木構 `medieval` – see docs/styles.md §4.1 for the design and the full structure rules.
 *
 * Stone ground storey, plaster and timber-frame storeys above, steep stair-block gable
 * roofs with an overhang and a chimney. Three sub-palettes, one per building.
 */
import { NEUTRAL_RENDERER } from "@/engine/spatial/voxelize";
import { jettyStruts } from "@/engine/spatial/massing";
import { HORIZONTAL_DIRS, OPPOSITE, centerOf, cellNeighbor, incidentCells, slotAxis, type Dir } from "@/engine/spatial/lattice";
import type {
  CellRecipe,
  CellRecipeContext,
  CornerRecipe,
  EdgeRecipe,
  FaceRecipe,
  JunctionRecipe,
  MaterialRole,
  RecipeContext,
  StyleRenderer,
  StyleSpec,
  WeightedBlock,
} from "@/engine/spatial/types";

const b = (...ids: Array<string | [string, number]>): WeightedBlock[] =>
  ids.map((x) => (typeof x === "string" ? { block: `minecraft:${x}` } : { block: `minecraft:${x[0]}`, weight: x[1] }));

// ---------------------------------------------------------------------------
// Block helpers
// ---------------------------------------------------------------------------

const FACING: Record<Dir, string> = { "+x": "east", "-x": "west", "+z": "south", "-z": "north", "+y": "up", "-y": "down" };

/** Stairs / slab of the same material as a planks or stone block. */
function variant(block: string, kind: "stairs" | "slab"): string {
  if (block.endsWith("_planks")) return block.replace(/_planks$/, `_${kind}`);
  const table: Record<string, string> = {
    "minecraft:cobblestone": `minecraft:cobblestone_${kind}`,
    "minecraft:stone_bricks": `minecraft:stone_brick_${kind}`,
    "minecraft:deepslate_tiles": `minecraft:deepslate_tile_${kind}`,
    "minecraft:bricks": `minecraft:brick_${kind}`,
    "minecraft:mud_bricks": `minecraft:mud_brick_${kind}`,
  };
  return table[block] ?? block;
}

const logProps = (block: string, axis: "x" | "y" | "z") => (block.endsWith("_log") ? { axis } : undefined);

/** Fill the slot box with a role, giving logs the right axis. */
function fillAxis(ctx: RecipeContext, role: MaterialRole, axis: "x" | "y" | "z") {
  const block = ctx.pick(role);
  const { min, max } = ctx.box;
  for (let x = min[0]; x <= max[0]; x++) for (let y = min[1]; y <= max[1]; y++) for (let z = min[2]; z <= max[2]; z++) ctx.set(x, y, z, block, logProps(block, axis));
}

/** Axis of a horizontal edge slot (the direction it runs in). */
const edgeAxis = (ctx: RecipeContext): "x" | "z" => (slotAxis(ctx.slot) === 0 ? "x" : "z");

/** True when every structure touching this slot is a cover (canopy): the style draws covers as extras. */
function coverOnly(ctx: RecipeContext): boolean {
  let any = false;
  for (const c of incidentCells(ctx.slot)) {
    const r = ctx.resolve(centerOf(c));
    if (r?.kind !== "center") continue;
    if (r.family !== "cover") return false;
    any = true;
  }
  return any;
}

// ---------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------

type Pattern = "post" | "cross" | "chevron";
const PATTERNS: Pattern[] = ["post", "cross", "chevron"];

/** Timber pattern of a framed wall: one per building storey, so a storey reads as one design. */
function patternOf(ctx: RecipeContext): Pattern {
  return PATTERNS[(ctx.seed + ctx.slot.ly * 7) % PATTERNS.length];
}

const PATTERN_CELLS: Record<Pattern, Array<[number, number]>> = {
  post: [[2, 0], [2, 1], [2, 2], [2, 3], [2, 4]],
  cross: [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [4, 0], [3, 1], [1, 3], [0, 4]],
  chevron: [[0, 0], [1, 1], [2, 2], [3, 1], [4, 0]],
};

/** Plain wall of the storey's band: stone ground storey, plaster with timber above. */
function wallBody(ctx: RecipeContext, framed = true) {
  const band = ctx.storey();
  if (band === "base") return ctx.fill("base");
  ctx.fill(band === "top" ? "wall_upper" : "wall");
  if (!framed) return;
  const timber = ctx.pick("structure").replace(/^minecraft:(?!stripped_)(.*_log)$/, "minecraft:stripped_$1");
  for (const [u, v] of PATTERN_CELLS[patternOf(ctx)]) ctx.set(...ctx.faceLocal(u, v), timber);
}

const wall: FaceRecipe = (ctx) => wallBody(ctx);

const window: FaceRecipe = (ctx) => {
  const glass = ctx.pick("glass");
  if (ctx.storey() === "base") {
    ctx.fill("base");
    for (const v of [1, 2]) ctx.set(...ctx.faceLocal(2, v), glass);
    ctx.set(...ctx.faceLocal(2, 3), ctx.pick("trim")); // timber lintel in the stone
    return;
  }
  wallBody(ctx, false);
  const structure = ctx.pick("structure");
  const axis = slotAxis(ctx.slot) === 0 ? "z" : "x";
  for (let u = 0; u <= 4; u++) ctx.set(...ctx.faceLocal(u, 4), structure, logProps(structure, axis)); // head beam
  for (let u = 1; u <= 3; u++) ctx.set(...ctx.faceLocal(u, 1), ctx.pick("trim")); // sill
  for (let u = 1; u <= 3; u++) for (const v of [2, 3]) ctx.set(...ctx.faceLocal(u, v), glass);
};

const door: FaceRecipe = (ctx, r) => {
  wallBody(ctx, false);
  const d = ctx.pick("opening");
  const facing = FACING[r.outward];
  ctx.set(...ctx.faceLocal(2, 0), d, { facing, half: "lower", hinge: "left", open: "false" });
  ctx.set(...ctx.faceLocal(2, 1), d, { facing, half: "upper", hinge: "left", open: "false" });
  const axis = slotAxis(ctx.slot) === 0 ? "z" : "x";
  const beam = ctx.pick("structure");
  for (let u = 1; u <= 3; u++) ctx.set(...ctx.faceLocal(u, 2), beam, logProps(beam, axis));
};

const partition: FaceRecipe = (ctx) => {
  wallBody(ctx, false);
  for (let v = 0; v <= 2; v++) ctx.set(...ctx.faceLocal(2, v), "minecraft:air");
};

const railing: FaceRecipe = (ctx) => {
  const rail = ctx.pick("railing");
  for (let u = 0; u <= 4; u++) ctx.set(...ctx.faceLocal(u, 0), rail);
};

const roofFace: FaceRecipe = (ctx) => {
  if (coverOnly(ctx)) return; // canopies are drawn as extras
  ctx.fill("trim");
};

// ---------------------------------------------------------------------------
// Edges and corners: posts and beams
// ---------------------------------------------------------------------------

/** True when every structure touching this slot is a deck (porch family). */
function deckOnly(ctx: RecipeContext): boolean {
  let any = false;
  for (const c of incidentCells(ctx.slot)) {
    const r = ctx.resolve(centerOf(c));
    if (r?.kind !== "center") continue;
    if (r.family !== "deck" && r.family !== "stair") return false;
    any = true;
  }
  return any;
}

const post: EdgeRecipe = (ctx) => {
  if (coverOnly(ctx)) return;
  if (deckOnly(ctx) && slotAxis(ctx.slot) === 1) {
    // Outer corner of a terrace / balcony / bridge: a railing post closing the railing
    // ring, not a storey-high column (porch roofs and bridges add their own posts).
    ctx.set(ctx.box.min[0], ctx.box.min[1], ctx.box.min[2], ctx.pick("railing"));
    return;
  }
  fillAxis(ctx, ctx.storey() === "base" ? "base" : "structure", "y");
};
const beam: EdgeRecipe = (ctx) => fillAxis(ctx, "trim", edgeAxis(ctx));
const timberBeam: EdgeRecipe = (ctx) => fillAxis(ctx, "structure", edgeAxis(ctx));

const postCorner: CornerRecipe = (ctx) => {
  if (coverOnly(ctx)) return;
  fillAxis(ctx, ctx.storey() === "base" ? "base" : "structure", "y");
};

// ---------------------------------------------------------------------------
// Cell extras (docs/styles.md §4.1 "結構規則")
// ---------------------------------------------------------------------------

/** Stairs block for brackets and lean-to roofs, from the palette's trim / roof. */
const trimStairs = (ctx: CellRecipeContext) => variant(ctx.pick("trim"), "stairs");
const roofStairs = (ctx: CellRecipeContext) => {
  const r = ctx.pick("roof");
  return r.endsWith("_stairs") ? r : variant(r, "stairs");
};

/** Voxel at offset t (0..S) from side `d` going inward, at position u along that side. */
function onSide(ctx: CellRecipeContext, d: Dir, t: number, u: number): [number, number] {
  const { min, max } = ctx.box;
  if (d === "+x") return [max[0] - t, min[2] + u];
  if (d === "-x") return [min[0] + t, min[2] + u];
  if (d === "+z") return [min[0] + u, max[2] - t];
  return [min[0] + u, min[2] + t];
}

function corners(ctx: CellRecipeContext): Array<{ x: number; z: number; sides: Dir[] }> {
  const { min, max } = ctx.box;
  return [
    { x: min[0], z: min[2], sides: ["-x", "-z"] },
    { x: max[0], z: min[2], sides: ["+x", "-z"] },
    { x: min[0], z: max[2], sides: ["-x", "+z"] },
    { x: max[0], z: max[2], sides: ["+x", "+z"] },
  ];
}

/** Log posts at the corners away from walls, from y0 to y1. */
function posts(ctx: CellRecipeContext, y0: number, y1: number, skipWalls = true) {
  if (y1 < y0) return;
  const log = ctx.pick("structure");
  for (const c of corners(ctx)) {
    if (skipWalls && c.sides.some((s) => ctx.leanSides.includes(s))) continue;
    for (let y = y0; y <= y1; y++) if (!ctx.has(c.x, y, c.z)) ctx.set(c.x, y, c.z, log, logProps(log, "y"));
  }
}

/** Posts from under the cell down to whatever carries it, braced at the top. */
function stilts(ctx: CellRecipeContext) {
  if (ctx.dropBelow <= 0) return;
  const y0 = ctx.box.min[1];
  posts(ctx, y0 - ctx.dropBelow * ctx.stride.y, y0 - 1, false);
  braces(ctx, HORIZONTAL_DIRS.filter((d) => !ctx.wallSides.includes(d)));
}

/** Upside-down stairs under the outer bottom edge on the given sides (knee braces). */
function braces(ctx: CellRecipeContext, sides: readonly Dir[]) {
  const y = ctx.box.min[1] - 1;
  const st = trimStairs(ctx);
  const S = ctx.stride.xz;
  for (const d of sides) {
    for (const u of [1, S - 1]) {
      const [x, z] = onSide(ctx, d, 0, u);
      if (!ctx.has(x, y, z)) ctx.set(x, y, z, st, { facing: FACING[OPPOSITE[d]], half: "top", shape: "straight" });
    }
  }
}

/**
 * Lean-to roof on the given sides: high along each of them, dropping away. One side is a
 * single slope; two perpendicular sides (an inner corner) make two slopes that meet on the
 * diagonal, each voxel taking the slope of the nearer side.
 */
function leanTo(ctx: CellRecipeContext, sides: Dir | readonly Dir[], top: number, drop: number, block = roofStairs(ctx)) {
  const walls = (typeof sides === "string" ? [sides] : sides).slice(0, 2);
  if (!walls.length) return;
  const S = ctx.stride.xz;
  const { min, max } = ctx.box;
  const dist = (d: Dir, x: number, z: number) => (d === "+x" ? max[0] - x : d === "-x" ? x - min[0] : d === "+z" ? max[2] - z : z - min[2]);
  for (let x = min[0]; x <= max[0]; x++)
    for (let z = min[2]; z <= max[2]; z++) {
      let wall = walls[0];
      for (const d of walls) if (dist(d, x, z) < dist(wall, x, z)) wall = d;
      const t = dist(wall, x, z);
      const y = top - Math.floor((t * (drop + 1)) / (S + 1));
      if (!ctx.has(x, y, z)) ctx.set(x, y, z, block, { facing: FACING[wall], half: "bottom", shape: "straight" });
    }
}

/** True when a deck stands on this cell (an upper gallery): the porch roof is its floor. */
function deckAbove(ctx: CellRecipeContext): boolean {
  const r = ctx.resolve(centerOf(cellNeighbor(ctx.cell, "+y")));
  return r?.kind === "center" && r.family === "deck";
}

/** Axis a run of decks follows: the horizontal axis with a deck or room on either side. */
function runAxis(ctx: CellRecipeContext): "x" | "z" {
  const cont = (d: Dir) => {
    const r = ctx.resolve(centerOf(cellNeighbor(ctx.cell, d)));
    return r?.kind === "center" && (r.family === "deck" || r.family === "volume");
  };
  return cont("+x") || cont("-x") ? "x" : "z";
}

const jetty: CellRecipe = (ctx) => {
  // Diagonal timber struts from the wall below up to the overhang, plus knee braces
  // along its outer edge.
  const log = ctx.pick("structure");
  jettyStruts(ctx, (x, y, z) => {
    if (!ctx.has(x, y, z)) ctx.set(x, y, z, log, logProps(log, "y"));
  });
  braces(ctx, HORIZONTAL_DIRS.filter((d) => !ctx.wallSides.includes(d)));
};

const stiltedRoom: CellRecipe = (ctx) => stilts(ctx);

const porch: CellRecipe = (ctx) => {
  const top = ctx.box.max[1] - 1;
  if (deckAbove(ctx)) {
    // A gallery stands on this porch: posts up to its floor, no roof of its own.
    posts(ctx, ctx.box.min[1] + 1, ctx.box.max[1] - 1);
    return;
  }
  posts(ctx, ctx.box.min[1] + 1, top - 2);
  leanTo(ctx, ctx.leanSides, top, 2);
};

/** Upper gallery on a porch: the face slots already draw its floor and railing. */
const gallery: CellRecipe = () => {};

const balcony: CellRecipe = (ctx) => braces(ctx, HORIZONTAL_DIRS.filter((d) => !ctx.wallSides.includes(d)));

/** Covered timber bridge: corner posts, side beams and a small gable across the run. */
const bridge: CellRecipe = (ctx) => {
  const y0 = ctx.box.min[1];
  const S = ctx.stride.xz;
  posts(ctx, y0 + 1, y0 + 3, false);
  const axis = runAxis(ctx);
  const trim = ctx.pick("trim");
  const st = roofStairs(ctx);
  const slab = st.replace("_stairs", "_slab");
  const { min } = ctx.box;
  for (let a = 0; a <= S; a++) {
    for (let t = 0; t <= S; t++) {
      const x = axis === "x" ? min[0] + a : min[0] + t;
      const z = axis === "x" ? min[2] + t : min[2] + a;
      if (t === 0 || t === S) ctx.set(x, y0 + 4, z, trim); // side beam under the eave
      const fromEdge = Math.min(t, S - t);
      const y = y0 + 4 + Math.min(fromEdge, 2);
      const ridge = fromEdge === Math.floor(S / 2);
      if (ridge) ctx.set(x, y, z, slab, { type: "bottom" });
      else {
        const inward: Dir = axis === "x" ? (t < S / 2 ? "+z" : "-z") : t < S / 2 ? "+x" : "-x";
        ctx.set(x, y + (t === 0 || t === S ? 1 : 0), z, st, { facing: FACING[inward], half: "bottom", shape: "straight" });
      }
    }
  }
};

const stiltedDeck: CellRecipe = (ctx) => stilts(ctx);

const awning: CellRecipe = (ctx) => leanTo(ctx, ctx.wallSides[0], ctx.box.min[1] + 4, 1);
const cornerAwning: CellRecipe = (ctx) => leanTo(ctx, ctx.wallSides, ctx.box.min[1] + 4, 1);

const coveredWalk: CellRecipe = (ctx) => {
  const y = ctx.box.max[1] - 1;
  const slab = variant(ctx.pick("trim"), "slab");
  const { min, max } = ctx.box;
  for (let x = min[0]; x <= max[0]; x++) for (let z = min[2]; z <= max[2]; z++) if (!ctx.has(x, y, z)) ctx.set(x, y, z, slab, { type: "top" });
};

/** Market stall: fence posts, a barrel counter and a striped wool canopy (colour by seed). */
const STRIPES: Array<[string, string]> = [
  ["minecraft:red_wool", "minecraft:white_wool"],
  ["minecraft:blue_wool", "minecraft:white_wool"],
  ["minecraft:yellow_wool", "minecraft:green_wool"],
];
const stall: CellRecipe = (ctx) => {
  const { min, max } = ctx.box;
  const y0 = min[1];
  const fence = ctx.pick("railing");
  for (const c of corners(ctx)) for (let y = y0; y <= y0 + 3; y++) ctx.set(c.x, y, c.z, fence);
  const [a, c2] = STRIPES[ctx.seed % STRIPES.length];
  for (let x = min[0]; x <= max[0]; x++) for (let z = min[2]; z <= max[2]; z++) ctx.set(x, y0 + 4, z, (ctx.seed & 1 ? x : z) % 2 === 0 ? a : c2);
  const front = HORIZONTAL_DIRS[ctx.seed % 4];
  for (let u = 1; u < ctx.stride.xz; u++) {
    const [x, z] = onSide(ctx, front, 1, u);
    ctx.set(x, y0, z, "minecraft:barrel", { facing: "up" });
  }
};

// Junction extras: what appears in the one-cell gaps between houses.

const alley: JunctionRecipe = (ctx, r) => {
  // A timber beam across the gap at eave height, with a lantern hanging from its middle.
  const across = r.bounded.includes("+x") && r.bounded.includes("-x") ? "x" : "z";
  // Only between two walls: a deck or canopy on one side has nothing to carry the beam.
  const ends: Dir[] = across === "x" ? ["+x", "-x"] : ["+z", "-z"];
  if (!ends.every((d) => ctx.wallSides.includes(d))) return;
  const y = ctx.box.max[1] - 1;
  const beamBlock = ctx.pick("structure");
  const { min } = ctx.box;
  const mid = Math.floor(ctx.stride.xz / 2);
  for (let t = 0; t <= ctx.stride.xz; t++) {
    const x = across === "x" ? min[0] + t : min[0] + mid;
    const z = across === "x" ? min[2] + mid : min[2] + t;
    if (!ctx.has(x, y, z)) ctx.set(x, y, z, beamBlock, logProps(beamBlock, across));
  }
  ctx.set(min[0] + mid, y - 1, min[2] + mid, "minecraft:lantern", { hanging: "true" });
};

const cornerNook: JunctionRecipe = (ctx, r) => {
  if (!r.grounded) return;
  const { min, max } = ctx.box;
  const x = r.bounded.includes("+x") ? max[0] - 1 : min[0] + 1;
  const z = r.bounded.includes("+z") ? max[2] - 1 : min[2] + 1;
  ctx.set(x, min[1], z, "minecraft:barrel", { facing: "up" });
};

const courtyard: JunctionRecipe = (ctx, r) => {
  if (!r.grounded) return;
  // A small well in the middle: stone ring, water, two posts and a roof slab.
  const { min } = ctx.box;
  const m = Math.floor(ctx.stride.xz / 2);
  const cx = min[0] + m, cz = min[2] + m, y = min[1];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) ctx.set(cx + dx, y, cz + dz, dx === 0 && dz === 0 ? "minecraft:water" : ctx.pick("base"));
  for (const dx of [-1, 1]) for (let h = 1; h <= 2; h++) ctx.set(cx + dx, y + h, cz, ctx.pick("railing"));
  for (let dx = -1; dx <= 1; dx++) ctx.set(cx + dx, y + 3, cz, variant(ctx.pick("trim"), "slab"), { type: "bottom" });
};

const cove: JunctionRecipe = (ctx, r) => {
  if (!r.grounded) return;
  const { min } = ctx.box;
  const m = Math.floor(ctx.stride.xz / 2);
  ctx.set(min[0] + m, min[1], min[2] + m, "minecraft:hay_block");
};

const arcade: JunctionRecipe = (ctx) => {
  const { min, max } = ctx.box;
  const m = Math.floor(ctx.stride.xz / 2);
  ctx.set(min[0] + m, max[1] - 1, min[2] + m, "minecraft:lantern", { hanging: "true" });
};

// ---------------------------------------------------------------------------

/** Canopies are drawn whole as extras, so their slot edges and corners draw nothing. */
function notOnCovers<T extends EdgeRecipe | CornerRecipe>(table: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, f] of Object.entries(table))
    out[k] = ((ctx: RecipeContext, r: never) => {
      if (!coverOnly(ctx)) (f as (c: RecipeContext, r: never) => void)(ctx, r);
    }) as T;
  return out;
}

const render: StyleRenderer = {
  face: {
    ...NEUTRAL_RENDERER.face,
    wall,
    window,
    door,
    partition,
    railing,
    roof: roofFace,
    floor: (ctx) => ctx.fill("floor"),
    soffit: (ctx) => ctx.fill("floor"),
    foundation: (ctx) => ctx.fill("base"),
  },
  edge: notOnCovers({
    ...NEUTRAL_RENDERER.edge,
    corner_post: post,
    inner_corner: post,
    double_corner: post,
    pilaster: post,
    eave: beam,
    roof_seam: (ctx) => {
      if (!coverOnly(ctx)) fillAxis(ctx, "trim", edgeAxis(ctx));
    },
    setback: beam,
    floor_band: timberBeam,
    plinth: (ctx) => ctx.fill("base"),
    overhang: timberBeam,
    floor_seam: (ctx) => ctx.fill(ctx.surfaceRole("floor") === "roof" ? "trim" : ctx.surfaceRole("floor")),
    rail_joint: (ctx) => ctx.set(ctx.box.min[0], ctx.box.min[1], ctx.box.min[2], ctx.pick("railing")),
  }) as StyleRenderer["edge"],
  corner: notOnCovers({
    ...NEUTRAL_RENDERER.corner,
    post_cap: postCorner,
    post_base: (ctx) => ctx.fill("base"),
    post_hang: postCorner,
    post_joint: postCorner,
    inner_joint: postCorner,
    roof_joint: (ctx) => {
      if (!coverOnly(ctx)) ctx.fill("trim");
    },
    floor_joint: (ctx) => ctx.fill(ctx.surfaceRole("floor") === "roof" ? "trim" : ctx.surfaceRole("floor")),
    wall_joint: (ctx) => fillAxis(ctx, "structure", "x"),
  }) as StyleRenderer["corner"],
  cell: {
    jetty,
    stilted_room: stiltedRoom,
    porch,
    balcony,
    bridge,
    gallery,
    stilted_deck: stiltedDeck,
    awning,
    corner_awning: cornerAwning,
    covered_walk: coveredWalk,
    stall,
  },
  junction: {
    alley,
    arcade,
    corner_nook: cornerNook,
    courtyard,
    cove,
  },
};

export const MEDIEVAL_STYLE: StyleSpec = {
  id: "medieval",
  label: "中世紀木構",
  // Fallback for any role a palette leaves out (= the oak & plaster palette).
  materials: {
    base: b(["cobblestone", 2], "stone_bricks", "mossy_stone_bricks"),
    wall: b("calcite"),
    wall_upper: b("calcite"),
    structure: b("dark_oak_log"),
    trim: b("dark_oak_planks"),
    roof: b("dark_oak_stairs"),
    floor: b("spruce_planks"),
    railing: b("dark_oak_fence"),
    opening: b("dark_oak_door"),
    glass: b("glass_pane"),
  },
  palettes: [
    { id: "medieval.oak_plaster", label: "深木白泥", materials: {} },
    {
      id: "medieval.spruce_stone",
      label: "雲杉石屋",
      materials: {
        base: b(["stone_bricks", 2], "andesite", "cracked_stone_bricks"),
        wall: b("spruce_planks"),
        wall_upper: b("spruce_planks"),
        structure: b("spruce_log"),
        trim: b("spruce_planks"),
        roof: b("deepslate_tile_stairs"),
        floor: b("oak_planks"),
        railing: b("spruce_fence"),
        opening: b("spruce_door"),
      },
    },
    {
      id: "medieval.timber_brick",
      label: "紅磚木構",
      materials: {
        base: b(["bricks", 2], "stone_bricks"),
        wall: b("white_terracotta"),
        wall_upper: b("white_terracotta"),
        structure: b("dark_oak_log"),
        trim: b("spruce_planks"),
        roof: b("spruce_stairs"),
        floor: b("spruce_planks"),
        railing: b("spruce_fence"),
        opening: b("spruce_door"),
      },
    },
  ],
  grammar: { roof: "gable", corner: "post", floorBand: true, windowRhythm: "alternate", base: "plinth", eave: "overhang", roofOverhang: true, chimney: true },
  render,
};
