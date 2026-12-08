/**
 * Massing presentation ("純模型"): one plain solid shape per cell, in the proportions of its
 * cell form. No roofs, windows or doors: what is checked here is only whether adjacency
 * picked the right form (a deck between two rooms reads as a bridge, a canopy against a
 * wall reads as an awning, a room with nothing below stands on posts...).
 *
 * Colours come from material roles, so a massing style is still just a palette:
 *   wall      → rooms            floor   → deck slabs         roof → covers (canopies)
 *   structure → posts            railing → deck rims          trim → covered-porch roofs
 */
import { Dir, HORIZONTAL_DIRS, OPPOSITE, cellNeighbor, centerOf } from "@/engine/spatial/lattice";
import type { CellForm, CellRecipe, CellRecipeContext, MassingRenderer, MaterialRole } from "@/engine/spatial/types";

type Corner = [number, number];

function corners(ctx: CellRecipeContext): Array<{ at: Corner; sides: Dir[] }> {
  const { min, max } = ctx.box;
  return [
    { at: [min[0], min[2]], sides: ["-x", "-z"] },
    { at: [max[0], min[2]], sides: ["+x", "-z"] },
    { at: [min[0], max[2]], sides: ["-x", "+z"] },
    { at: [max[0], max[2]], sides: ["+x", "+z"] },
  ];
}

function slab(ctx: CellRecipeContext, y: number, role: MaterialRole): void {
  const { min, max } = ctx.box;
  ctx.fill(min[0], y, min[2], max[0], y, max[2], role);
}

/** A one-voxel line along the top of side `d` at height `y`. */
function rim(ctx: CellRecipeContext, d: Dir, y: number, role: MaterialRole): void {
  const { min, max } = ctx.box;
  if (d === "+x") ctx.fill(max[0], y, min[2], max[0], y, max[2], role);
  else if (d === "-x") ctx.fill(min[0], y, min[2], min[0], y, max[2], role);
  else if (d === "+z") ctx.fill(min[0], y, max[2], max[0], y, max[2], role);
  else ctx.fill(min[0], y, min[2], max[0], y, min[2], role);
}

/** Posts at the cell corners that are not against a wall, from y0 up to y1. */
function posts(ctx: CellRecipeContext, y0: number, y1: number, role: MaterialRole, skipWalls = true): void {
  if (y1 < y0) return;
  for (const { at, sides } of corners(ctx)) {
    if (skipWalls && sides.some((s) => ctx.leanSides.includes(s))) continue;
    ctx.fill(at[0], y0, at[1], at[0], y1, at[1], role);
  }
}

/** Posts from just under the cell down to whatever carries it. */
function stilts(ctx: CellRecipeContext): void {
  if (ctx.dropBelow <= 0) return;
  const y0 = ctx.box.min[1];
  posts(ctx, y0 - ctx.dropBelow * ctx.stride.y, y0 - 1, "structure");
}

/** Rims on every side that has no wall and no other deck or room beside it. */
function openRims(ctx: CellRecipeContext, y: number, open: (d: Dir) => boolean): void {
  for (const d of HORIZONTAL_DIRS) if (open(d)) rim(ctx, d, y, "railing");
}

/**
 * Diagonal struts under an overhang: from the wall of the storey below the room it hangs
 * off, up and out to the overhang's underside, two per supporting wall. Every room with
 * nothing below shows what carries it (owner, 2026-12-08).
 */
export function jettyStruts(ctx: CellRecipeContext, put: (x: number, y: number, z: number) => void): void {
  const { min, max } = ctx.box;
  const S = ctx.stride.xz;
  const reach = Math.min(S - 1, ctx.stride.y - 1);
  for (const w of ctx.wallSides) {
    const n = cellNeighbor(ctx.cell, w);
    const below = ctx.resolve(centerOf(cellNeighbor(n, "-y")));
    if (n.cy > 0 && below?.kind !== "center") continue; // that room hangs too: nothing to brace on
    for (const u of [1, S - 1]) {
      for (let t = 1; t <= reach; t++) {
        const y = min[1] - 1 - (reach - t);
        const x = w === "+x" ? max[0] - t : w === "-x" ? min[0] + t : min[0] + u;
        const z = w === "+z" ? max[2] - t : w === "-z" ? min[2] + t : min[2] + u;
        put(x, y, z);
        if (t > 1) put(x, y - 1, z); // two voxels deep so the strut reads at a distance
      }
    }
  }
}

const room: CellRecipe = (ctx) => {
  const { min, max } = ctx.box;
  ctx.fill(min[0], min[1], min[2], max[0], max[1], max[2], "wall");
};

/** Whether the neighbour on side `d` is a structure that continues the walking surface. */
function continues(ctx: CellRecipeContext, d: Dir): boolean {
  if (ctx.wallSides.includes(d)) return true;
  const n = ctx.resolve(centerOf(cellNeighbor(ctx.cell, d)));
  return n?.kind === "center" && (n.family === "deck" || n.family === "stair");
}

const top = (ctx: CellRecipeContext) => ctx.box.max[1] - 1;

const recipes: Record<CellForm, CellRecipe> = {
  room,
  jetty: (ctx, r) => {
    room(ctx, r);
    jettyStruts(ctx, (x, y, z) => ctx.fill(x, y, z, x, y, z, "structure"));
  },
  stilted_room: (ctx, r) => {
    stilts(ctx);
    room(ctx, r);
  },

  porch: (ctx) => {
    slab(ctx, ctx.box.min[1], "floor");
    slab(ctx, top(ctx), "trim");
    posts(ctx, ctx.box.min[1] + 1, top(ctx) - 1, "structure");
  },
  platform: (ctx) => slab(ctx, ctx.box.min[1], "floor"),
  terrace: (ctx) => {
    const y = ctx.box.min[1] + 1; // the plane below is the roof of what carries it
    slab(ctx, y, "floor");
    openRims(ctx, y + 1, (d) => !continues(ctx, d));
  },
  balcony: (ctx) => {
    slab(ctx, ctx.box.min[1], "floor");
    openRims(ctx, ctx.box.min[1] + 1, (d) => !continues(ctx, d));
  },
  bridge: (ctx) => {
    slab(ctx, ctx.box.min[1], "floor");
    openRims(ctx, ctx.box.min[1] + 1, (d) => !continues(ctx, d));
  },
  gallery: (ctx) => {
    slab(ctx, ctx.box.min[1], "floor");
    openRims(ctx, ctx.box.min[1] + 1, (d) => !continues(ctx, d));
  },
  stilted_deck: (ctx) => {
    stilts(ctx);
    slab(ctx, ctx.box.min[1], "floor");
  },

  awning: (ctx) => {
    // Slopes down away from its wall: the first wall side found is the high side.
    const wall = ctx.wallSides[0];
    const { min, max } = ctx.box;
    const away = OPPOSITE[wall];
    const span = ctx.stride.xz;
    const high = top(ctx);
    const drop = Math.max(1, Math.floor(ctx.stride.y / 3));
    for (let t = 0; t <= span; t++) {
      const y = high - Math.round((t * drop) / span);
      const along = away === "+x" ? min[0] + t : away === "-x" ? max[0] - t : away === "+z" ? min[2] + t : max[2] - t;
      if (away === "+x" || away === "-x") ctx.fill(along, y, min[2], along, y, max[2], "roof");
      else ctx.fill(min[0], y, along, max[0], y, along, "roof");
    }
  },
  corner_awning: (ctx) => {
    // Two slopes, each leaning on one wall, meeting on the diagonal.
    const { min, max } = ctx.box;
    const span = ctx.stride.xz;
    const high = top(ctx);
    const drop = Math.max(1, Math.floor(ctx.stride.y / 3));
    const dist = (d: Dir, x: number, z: number) => (d === "+x" ? max[0] - x : d === "-x" ? x - min[0] : d === "+z" ? max[2] - z : z - min[2]);
    for (let x = min[0]; x <= max[0]; x++)
      for (let z = min[2]; z <= max[2]; z++) {
        const t = Math.min(...ctx.wallSides.map((d) => dist(d, x, z)));
        const y = high - Math.round((t * drop) / span);
        ctx.fill(x, y, z, x, y, z, "roof");
      }
  },
  covered_walk: (ctx) => slab(ctx, top(ctx), "roof"),
  stall: (ctx) => {
    slab(ctx, top(ctx), "roof");
    posts(ctx, ctx.box.min[1], top(ctx) - 1, "roof", false);
  },

  stair: (ctx, r) => {
    // Rises toward the first open (deck) side.
    const up = HORIZONTAL_DIRS.find((d) => r.sockets[d] === "deck") ?? "+z";
    const { min, max } = ctx.box;
    const span = ctx.stride.xz;
    for (let t = 0; t <= span; t++) {
      const y = min[1] + Math.round((t * ctx.stride.y) / span);
      const along = up === "+x" ? min[0] + t : up === "-x" ? max[0] - t : up === "+z" ? min[2] + t : max[2] - t;
      if (up === "+x" || up === "-x") ctx.fill(along, min[1], min[2], along, y, max[2], "floor");
      else ctx.fill(min[0], min[1], along, max[0], y, along, "floor");
    }
  },
};

export const MASSING_RENDERER: MassingRenderer = { kind: "massing", cell: recipes };

/** Cell forms a massing style must present; for completeness checks and tests. */
export const MASSING_FORMS = Object.keys(recipes) as CellForm[];
