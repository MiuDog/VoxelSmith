/**
 * Cell lattice addressing.
 *
 * Every macro cell is a cube. The space is split into four kinds of *slots*:
 *
 *   center  – the cell interior (one per cell)
 *   face    – the plane shared by 2 neighbouring cells (6 per cell)
 *   edge    – the line shared by 4 cells (12 per cell)
 *   corner  – the point shared by 8 cells (8 per cell)
 *
 * Slots are addressed with *doubled coordinates* (lx, ly, lz):
 *   center of cell (cx, cy, cz)  ->  (2cx+1, 2cy+1, 2cz+1)
 * A coordinate is odd when it runs "through" a cell and even when it lies on a
 * cell boundary, so the number of even components tells the slot kind:
 *   0 even -> center, 1 even -> face, 2 even -> edge, 3 even -> corner.
 *
 * With the engine's default grid (cell size 7, overlap 1, stride 6) this is an
 * exact partition of voxel space: every voxel belongs to exactly one slot
 * (see `slotVoxelBox`). Boundary voxels are owned by the shared face/edge/corner
 * slot, never by either neighbouring cell, so two cells can no longer fight
 * over the same voxel.
 */

export type SlotKind = "center" | "face" | "edge" | "corner";

/** Axis index: 0 = x, 1 = y, 2 = z. */
export type Axis = 0 | 1 | 2;

/** The six directions, as unit vectors. Order is stable and used as an index. */
export type Dir = "+x" | "-x" | "+y" | "-y" | "+z" | "-z";

export const DIRS: readonly Dir[] = ["+x", "-x", "+y", "-y", "+z", "-z"];
export const HORIZONTAL_DIRS: readonly Dir[] = ["+x", "-x", "+z", "-z"];

export const DIR_VEC: Record<Dir, readonly [number, number, number]> = {
  "+x": [1, 0, 0],
  "-x": [-1, 0, 0],
  "+y": [0, 1, 0],
  "-y": [0, -1, 0],
  "+z": [0, 0, 1],
  "-z": [0, 0, -1],
};

export const OPPOSITE: Record<Dir, Dir> = {
  "+x": "-x",
  "-x": "+x",
  "+y": "-y",
  "-y": "+y",
  "+z": "-z",
  "-z": "+z",
};

/** Mapping to the legacy SemanticFace names (+z = south, -z = north, matching Minecraft). */
export const DIR_TO_LEGACY_FACE = {
  "+x": "east",
  "-x": "west",
  "+y": "top",
  "-y": "bottom",
  "+z": "south",
  "-z": "north",
} as const;

export interface CellCoord {
  cx: number;
  cy: number;
  cz: number;
}

/** A slot address in doubled coordinates. */
export interface SlotCoord {
  lx: number;
  ly: number;
  lz: number;
}

const isEven = (n: number) => (n & 1) === 0;

export function slotKind(s: SlotCoord): SlotKind {
  const evens = (isEven(s.lx) ? 1 : 0) + (isEven(s.ly) ? 1 : 0) + (isEven(s.lz) ? 1 : 0);
  return evens === 0 ? "center" : evens === 1 ? "face" : evens === 2 ? "edge" : "corner";
}

/** Face normal axis (the only even component) or edge direction axis (the only odd component). */
export function slotAxis(s: SlotCoord): Axis | null {
  const k = slotKind(s);
  const c = [s.lx, s.ly, s.lz];
  if (k === "face") return c.findIndex(isEven) as Axis;
  if (k === "edge") return c.findIndex((v) => !isEven(v)) as Axis;
  return null;
}

export function centerOf(c: CellCoord): SlotCoord {
  return { lx: 2 * c.cx + 1, ly: 2 * c.cy + 1, lz: 2 * c.cz + 1 };
}

export function cellOfCenter(s: SlotCoord): CellCoord {
  return { cx: (s.lx - 1) >> 1, cy: (s.ly - 1) >> 1, cz: (s.lz - 1) >> 1 };
}

export function cellNeighbor(c: CellCoord, d: Dir): CellCoord {
  const [x, y, z] = DIR_VEC[d];
  return { cx: c.cx + x, cy: c.cy + y, cz: c.cz + z };
}

export function faceOf(c: CellCoord, d: Dir): SlotCoord {
  const [x, y, z] = DIR_VEC[d];
  const s = centerOf(c);
  return { lx: s.lx + x, ly: s.ly + y, lz: s.lz + z };
}

// ---------------------------------------------------------------------------
// Packed keys. Doubled coordinates must fit in ±(2^16 - 1); that is ±32767 cells.
// Arithmetic packing keeps keys as plain numbers (fast Map keys, no strings).
// ---------------------------------------------------------------------------
const K = 1 << 17;
const H = 1 << 16;

export type SlotKey = number;

export function slotKey(s: SlotCoord): SlotKey {
  return ((s.lx + H) * K + (s.ly + H)) * K + (s.lz + H);
}

export function slotFromKey(k: SlotKey): SlotCoord {
  const lz = (k % K) - H;
  const rest = Math.floor(k / K);
  const ly = (rest % K) - H;
  const lx = Math.floor(rest / K) - H;
  return { lx, ly, lz };
}

export function cellKeyOf(c: CellCoord): SlotKey {
  return slotKey(centerOf(c));
}

export function cellFromKey(k: SlotKey): CellCoord {
  return cellOfCenter(slotFromKey(k));
}

/** Legacy "cx,cy,cz" string key used by TownDocument.cells. */
export function legacyCellKey(c: CellCoord): string {
  return `${c.cx},${c.cy},${c.cz}`;
}

// ---------------------------------------------------------------------------
// Incidence: which cells touch a slot, and which slots bound a cell.
// ---------------------------------------------------------------------------

/**
 * Cells incident to a slot: 1 for a center, 2 for a face, 4 for an edge, 8 for a corner.
 * Each odd component is fixed; each even component splits into the two cells on either side.
 */
export function incidentCells(s: SlotCoord): CellCoord[] {
  const opts = [s.lx, s.ly, s.lz].map((v) => (isEven(v) ? [v - 1, v + 1] : [v]));
  const out: CellCoord[] = [];
  for (const x of opts[0]) for (const y of opts[1]) for (const z of opts[2]) out.push(cellOfCenter({ lx: x, ly: y, lz: z }));
  return out;
}

/** All 26 boundary slots of a cell plus its center (27 slots, the 3×3×3 doubled block). */
export function cellSlots(c: CellCoord): SlotCoord[] {
  const s = centerOf(c);
  const out: SlotCoord[] = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++) out.push({ lx: s.lx + dx, ly: s.ly + dy, lz: s.lz + dz });
  return out;
}

export function cellSlotsOfKind(c: CellCoord, kind: SlotKind): SlotCoord[] {
  return cellSlots(c).filter((s) => slotKind(s) === kind);
}

/**
 * The faces that meet at an edge (4) or a corner (12). Faces touching an edge are the
 * edge ± one step in each of its two even axes.
 */
export function facesAround(s: SlotCoord): SlotCoord[] {
  const k = slotKind(s);
  if (k !== "edge" && k !== "corner") return [];
  const out: SlotCoord[] = [];
  const seen = new Set<SlotKey>();
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++) {
        const t = { lx: s.lx + dx, ly: s.ly + dy, lz: s.lz + dz };
        if (slotKind(t) !== "face") continue;
        const key = slotKey(t);
        if (!seen.has(key)) {
          seen.add(key);
          out.push(t);
        }
      }
  return out;
}

/** For a face slot: the two cells it separates, as [negative side, positive side] along its normal. */
export function faceCells(s: SlotCoord): [CellCoord, CellCoord] {
  const axis = slotAxis(s);
  if (slotKind(s) !== "face" || axis === null) throw new Error("faceCells: not a face slot");
  const a = { ...s };
  const b = { ...s };
  if (axis === 0) {
    a.lx -= 1;
    b.lx += 1;
  } else if (axis === 1) {
    a.ly -= 1;
    b.ly += 1;
  } else {
    a.lz -= 1;
    b.lz += 1;
  }
  return [cellOfCenter(a), cellOfCenter(b)];
}

/** The positive direction along an axis. */
export function axisDir(axis: Axis): Dir {
  return axis === 0 ? "+x" : axis === 1 ? "+y" : "+z";
}

// ---------------------------------------------------------------------------
// Voxel mapping
// ---------------------------------------------------------------------------

export interface LatticeMetrics {
  /** Horizontal distance between neighbouring cell origins in voxels (default 6). */
  strideXZ: number;
  /** Vertical distance between neighbouring storeys in voxels (default 6). */
  strideY: number;
}

export const DEFAULT_METRICS: LatticeMetrics = { strideXZ: 6, strideY: 6 };

function axisRange(l: number, stride: number): [number, number] {
  if (isEven(l)) {
    const v = (l / 2) * stride;
    return [v, v];
  }
  const c = (l - 1) / 2;
  return [c * stride + 1, c * stride + stride - 1];
}

/** Inclusive voxel AABB owned by a slot. Slots partition voxel space exactly. */
export function slotVoxelBox(
  s: SlotCoord,
  m: LatticeMetrics = DEFAULT_METRICS
): { min: [number, number, number]; max: [number, number, number] } {
  const [x0, x1] = axisRange(s.lx, m.strideXZ);
  const [y0, y1] = axisRange(s.ly, m.strideY);
  const [z0, z1] = axisRange(s.lz, m.strideXZ);
  return { min: [x0, y0, z0], max: [x1, y1, z1] };
}

function axisSlot(v: number, stride: number): number {
  const c = Math.floor(v / stride);
  const r = v - c * stride;
  return r === 0 ? 2 * c : 2 * c + 1;
}

/** Inverse of `slotVoxelBox`: the slot that owns a voxel. */
export function slotOfVoxel(x: number, y: number, z: number, m: LatticeMetrics = DEFAULT_METRICS): SlotCoord {
  return { lx: axisSlot(x, m.strideXZ), ly: axisSlot(y, m.strideY), lz: axisSlot(z, m.strideXZ) };
}
