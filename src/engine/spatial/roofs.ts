/**
 * Cross-cell roof solving.
 *
 * Roof faces (top faces with form "roof") that touch each other at the same height and
 * share a style form one roof region. The roof volume lives in the air directly above the
 * region – the space that the slots of those air cells own – so it never touches another
 * structure's slots. Its height at each voxel column is the distance to the nearest eave,
 * where an eave is a region boundary that opens to the air. A boundary against a higher
 * wall is not an eave, so a roof leaning on a wall becomes a lean-to automatically.
 *
 *   gable   – distance across the locally narrower run (each wing of an L/U gets its own
 *             ridge); the ends of each ridge get gable walls
 *   hip     – distance in all four directions
 *   mansard – hip, capped at half the storey height (flat top)
 *   flat    – no roof volume
 *
 * Height is capped at one storey (strideY - 1) so roofs never reach the next storey.
 */
import type { VoxelGridBuilderLike } from "@/engine/core/types";
import { CellCoord, DEFAULT_METRICS, LatticeMetrics, cellKeyOf, cellNeighbor, faceOf } from "@/engine/spatial/lattice";
import type { SpatialResolver } from "@/engine/spatial/resolver";
import { isMassingRenderer } from "@/engine/spatial/types";
import type { RuleSet, StyleGrammar } from "@/engine/spatial/types";

export interface RoofRegion {
  /** Cells whose top face is part of this roof. */
  cells: CellCoord[];
  styleId: string;
  profile: StyleGrammar["roof"];
  /** Voxel y of the roof plane (the top faces). */
  baseY: number;
  /** Tie-break ridge direction for gables (long axis of the region's bounding box). */
  ridgeAxis: "x" | "z";
  /** Column heights above baseY, keyed "x,z". 0 = no roof volume on that column. */
  heights: Map<string, number>;
  /** Columns on the gable ends (filled with wall instead of roof material). */
  gableEnds: Set<string>;
}

const colKey = (x: number, z: number) => `${x},${z}`;

export function solveRoofs(
  resolver: SpatialResolver,
  rules: RuleSet,
  opts: { defaultStyle: string; metrics?: LatticeMetrics; isSolidAt: (c: CellCoord) => boolean }
): RoofRegion[] {
  const m = opts.metrics ?? DEFAULT_METRICS;
  const roofCells = new Map<number, { c: CellCoord; style: string }>();
  for (const r of resolver.all()) {
    if (r.kind !== "face" || r.form !== "roof" || r.slot.ly % 2 !== 0) continue;
    // Roof faces sit on top of a cell: the cell below the face.
    const c = { cx: (r.slot.lx - 1) >> 1, cy: r.slot.ly / 2 - 1, cz: (r.slot.lz - 1) >> 1 };
    // A cell form the style draws as its own extra (e.g. a canopy) owns its roof.
    const center = resolver.get({ lx: 2 * c.cx + 1, ly: 2 * c.cy + 1, lz: 2 * c.cz + 1 });
    if (center?.kind === "center" && center.family !== "volume") {
      const st = rules.styles[center.style] ?? rules.styles[opts.defaultStyle];
      if (st && !isMassingRenderer(st.render) && st.render.cell?.[center.form]) continue;
    }
    roofCells.set(cellKeyOf(c), { c, style: r.style ?? opts.defaultStyle });
  }

  const regions: RoofRegion[] = [];
  const seen = new Set<number>();
  for (const [k, start] of roofCells) {
    if (seen.has(k)) continue;
    const style = rules.styles[start.style] ?? rules.styles[opts.defaultStyle];
    const cells: CellCoord[] = [];
    const stack = [start.c];
    seen.add(k);
    while (stack.length) {
      const c = stack.pop()!;
      cells.push(c);
      for (const d of ["+x", "-x", "+z", "-z"] as const) {
        const n = cellNeighbor(c, d);
        const nk = cellKeyOf(n);
        const e = roofCells.get(nk);
        if (!e || seen.has(nk) || e.style !== start.style) continue;
        seen.add(nk);
        stack.push(n);
      }
    }
    if (!style || style.grammar.roof === "flat" || isMassingRenderer(style.render)) continue;
    regions.push(buildRegion(cells, start.style, style.grammar.roof, m, opts.isSolidAt, resolver));
  }
  return regions;
}

function buildRegion(
  cells: CellCoord[],
  styleId: string,
  profile: StyleGrammar["roof"],
  m: LatticeMetrics,
  isSolidAt: (c: CellCoord) => boolean,
  resolver: SpatialResolver
): RoofRegion {
  const s = m.strideXZ;
  const cy = cells[0].cy;
  const baseY = (cy + 1) * m.strideY;
  // A side is walled when the storey above, just outside the region, is a solid cell.
  const walled = (cx: number, cz: number) => isSolidAt({ cx, cy: cy + 1, cz });

  // Footprint: each cell's full voxel square, minus boundary planes that belong to a wall above.
  const foot = new Set<string>();
  const blocked = new Set<string>(); // footprint exits that are walls, not eaves
  for (const c of cells) {
    for (let x = c.cx * s; x <= c.cx * s + s; x++)
      for (let z = c.cz * s; z <= c.cz * s + s; z++) {
        const onW = x === c.cx * s, onE = x === c.cx * s + s, onN = z === c.cz * s, onS = z === c.cz * s + s;
        const touchesWall =
          (onW && walled(c.cx - 1, c.cz)) || (onE && walled(c.cx + 1, c.cz)) || (onN && walled(c.cx, c.cz - 1)) || (onS && walled(c.cx, c.cz + 1));
        if (touchesWall) blocked.add(colKey(x, z));
        else foot.add(colKey(x, z));
      }
  }
  // The roof plane itself must actually be roof (defensive: skip cells whose top is not a roof face).
  for (const c of cells) {
    const r = resolver.get(faceOf(c, "+y"));
    if (!r || r.kind !== "face" || r.form !== "roof") {
      for (let x = c.cx * s + 1; x < c.cx * s + s; x++) for (let z = c.cz * s + 1; z < c.cz * s + s; z++) foot.delete(colKey(x, z));
    }
  }

  const xs = cells.map((c) => c.cx), zs = cells.map((c) => c.cz);
  const spanX = Math.max(...xs) - Math.min(...xs) + 1;
  const spanZ = Math.max(...zs) - Math.min(...zs) + 1;
  const ridgeAxis: "x" | "z" = spanX >= spanZ ? "x" : "z";
  const cap = profile === "mansard" ? Math.max(1, Math.floor((m.strideY - 1) / 2)) : m.strideY - 1;

  /** Steps from (x,z) along (dx,dz) until leaving the footprint, and whether that exit is a wall. */
  const walk = (x: number, z: number, dx: number, dz: number) => {
    let n = 0;
    for (;;) {
      x += dx;
      z += dz;
      const k = colKey(x, z);
      if (foot.has(k)) {
        n++;
        continue;
      }
      return { n, wall: blocked.has(k) };
    }
  };
  /** Distance to an eave in that direction; a wall exit is never an eave. */
  const eaveDist = (w: { n: number; wall: boolean }) => (w.wall ? Infinity : w.n);

  const heights = new Map<string, number>();
  const gableEnds = new Set<string>();
  for (const k of foot) {
    const [x, z] = k.split(",").map(Number);
    const xw = [walk(x, z, 1, 0), walk(x, z, -1, 0)];
    const zw = [walk(x, z, 0, 1), walk(x, z, 0, -1)];
    const xr = xw.map(eaveDist);
    const zr = zw.map(eaveDist);
    let d: number;
    let onGableEnd = false;
    if (profile === "gable") {
      // Slope across the geometrically narrower run, so each wing of an L or U gets its own
      // ridge; a narrow roof along a wall becomes a lean-to rising toward the wall.
      const runX = xw[0].n + xw[1].n;
      const runZ = zw[0].n + zw[1].n;
      const acrossZ = runZ < runX || (runZ === runX && ridgeAxis === "x");
      const across = acrossZ ? zr : xr;
      const along = acrossZ ? xr : zr;
      d = Math.min(...across);
      onGableEnd = Math.min(...along) === 0;
    } else {
      d = Math.min(...xr, ...zr);
    }
    if (!Number.isFinite(d)) d = cap; // enclosed by walls on every relevant side
    heights.set(k, Math.min(d, cap));
    if (onGableEnd) gableEnds.add(k);
  }
  return { cells, styleId, profile, baseY, ridgeAxis, heights, gableEnds };
}

/** Full block that matches a stairs or slab block, for the solid core under a stair roof. */
export function fullBlockOf(id: string): string {
  const m = /^(.*?)(_stairs|_slab)$/.exec(id);
  if (!m) return id;
  const base = m[1];
  const special: Record<string, string> = {
    "minecraft:deepslate_tile": "minecraft:deepslate_tiles",
    "minecraft:deepslate_brick": "minecraft:deepslate_bricks",
    "minecraft:stone_brick": "minecraft:stone_bricks",
    "minecraft:mud_brick": "minecraft:mud_bricks",
    "minecraft:tuff_brick": "minecraft:tuff_bricks",
    "minecraft:resin_brick": "minecraft:resin_bricks",
    "minecraft:brick": "minecraft:bricks",
  };
  if (special[base]) return special[base];
  const woods = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry", "pale_oak", "bamboo", "crimson", "warped"];
  if (woods.some((w) => base === `minecraft:${w}`)) return `${base}_planks`;
  return base;
}

const STEP: Array<[number, number, string]> = [
  [1, 0, "east"],
  [-1, 0, "west"],
  [0, 1, "south"],
  [0, -1, "north"],
];

type RoofPick = (region: RoofRegion, role: "roof" | "wall_upper" | "base", x: number, y: number, z: number) => string;

/**
 * Writes roof volumes: roof material on the slopes, wall material on gable ends.
 * When the roof material is a stairs block, the top of each sloped column becomes a stair
 * facing up the slope and the core below becomes the matching full block. Grammar options:
 * `roofOverhang` adds one row of stairs past the wall on eave sides; `chimney` adds one
 * chimney per region on a gable end.
 */
export function voxelizeRoofs(regions: RoofRegion[], rules: RuleSet, out: VoxelGridBuilderLike, pick: RoofPick): void {
  for (const r of regions) {
    const style = rules.styles[r.styleId];
    if (!style) continue;
    const h = (x: number, z: number) => r.heights.get(colKey(x, z));
    for (const [k, height] of r.heights) {
      if (height <= 0) continue;
      const [x, z] = k.split(",").map(Number);
      const end = r.gableEnds.has(k);
      for (let y = r.baseY + 1; y <= r.baseY + height; y++) {
        if (end && y < r.baseY + height) {
          out.set(x, y, z, pick(r, "wall_upper", x, y, z));
          continue;
        }
        const block = pick(r, "roof", x, y, z);
        if (!block.endsWith("_stairs")) {
          out.set(x, y, z, block);
          continue;
        }
        if (y < r.baseY + height) {
          out.set(x, y, z, fullBlockOf(block));
          continue;
        }
        // Surface: face up the slope (toward the higher neighbour); ridge columns stay full.
        const up = STEP.find(([dx, dz]) => (h(x + dx, z + dz) ?? -1) > height);
        const down = STEP.find(([dx, dz]) => {
          const n = h(x + dx, z + dz);
          return n !== undefined && n < height;
        });
        if (up) out.set(x, y, z, block, { facing: up[2], half: "bottom", shape: "straight" });
        else if (down) out.set(x, y, z, block.replace("_stairs", "_slab"), { type: "bottom" });
        else out.set(x, y, z, fullBlockOf(block));
      }
    }
    if (style.grammar.roofOverhang) {
      for (const [k, height] of r.heights) {
        if (height !== 0 || r.gableEnds.has(k)) continue;
        const [x, z] = k.split(",").map(Number);
        for (const [dx, dz, facing] of STEP) {
          const nk = colKey(x - dx, z - dz);
          if (r.heights.has(nk)) continue; // inward neighbour must be roof: we step outward
          const ok = (h(x + dx, z + dz) ?? -1) > 0;
          if (!ok) continue;
          const block = pick(r, "roof", x - dx, r.baseY, z - dz);
          if (out.get(x - dx, r.baseY, z - dz)) continue;
          if (block.endsWith("_stairs")) out.set(x - dx, r.baseY, z - dz, block, { facing, half: "bottom", shape: "straight" });
          else out.set(x - dx, r.baseY, z - dz, block);
        }
      }
    }
    if (style.grammar.chimney && r.gableEnds.size) {
      // Gable-end column at about a third of the ridge height, nearest the region's first cell.
      const ends = [...r.gableEnds].map((k) => k.split(",").map(Number) as [number, number]);
      const maxH = Math.max(...ends.map(([x, z]) => h(x, z) ?? 0));
      const target = Math.max(1, Math.round(maxH / 3));
      ends.sort((a, b) => Math.abs((h(...a) ?? 0) - target) - Math.abs((h(...b) ?? 0) - target) || a[0] - b[0] || a[1] - b[1]);
      const [cx, cz] = ends[0];
      for (let y = r.baseY + 1; y <= r.baseY + maxH + 2; y++) out.set(cx, y, cz, pick(r, "base", cx, y, cz));
    }
  }
}
