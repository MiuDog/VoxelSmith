/**
 * Pure classification of edges, corners and junctions from neighbour occupancy.
 * No rule-set knowledge here: callers pass an occupancy predicate.
 */
import { Axis, CellCoord, Dir, HORIZONTAL_DIRS, SlotCoord, slotAxis, slotKind } from "./lattice";
import type { CornerForm, EdgeClass, EdgeForm, JunctionClass, JunctionForm } from "./types";

export type Occupied = (c: CellCoord) => boolean;

const cellAt = (lx: number, ly: number, lz: number): CellCoord => ({
  cx: (lx - 1) >> 1,
  cy: (ly - 1) >> 1,
  cz: (lz - 1) >> 1,
});

/**
 * Edge occupancy mask (4 bits).
 *  vertical edge (axis y):    bit = sx + 2·sz          (s = 0 for the negative side, 1 positive)
 *  horizontal edge (x or z):  bit = sh + 2·sy          (h = the other horizontal axis)
 * So for horizontal edges bits 0–1 are the lower storey and bits 2–3 the upper one.
 */
export function edgeMask(e: SlotCoord, occ: Occupied): number {
  const axis = slotAxis(e) as Axis;
  let mask = 0;
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 2; b++) {
      const da = a ? 1 : -1;
      const db = b ? 1 : -1;
      let c: CellCoord;
      if (axis === 1) c = cellAt(e.lx + da, e.ly, e.lz + db);
      else if (axis === 0) c = cellAt(e.lx, e.ly + db, e.lz + da);
      else c = cellAt(e.lx + da, e.ly + db, e.lz);
      if (occ(c)) mask |= 1 << (a + 2 * b);
    }
  return mask;
}

export function edgeClassOf(mask: number): EdgeClass {
  const n = ((mask >> 0) & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);
  if (n === 0) return "empty";
  if (n === 1) return "convex";
  if (n === 3) return "concave";
  if (n === 4) return "interior";
  return mask === 0b1001 || mask === 0b0110 ? "diagonal" : "flat";
}

/** Structural form of an edge given its solid-occupancy mask. */
export function edgeFormOf(e: SlotCoord, mask: number): EdgeForm {
  const cls = edgeClassOf(mask);
  if (cls === "empty" || cls === "interior") return "none";
  if (cls === "diagonal") return "double_corner";
  if (slotAxis(e) === 1) {
    return cls === "convex" ? "corner_post" : cls === "concave" ? "inner_corner" : "pilaster";
  }
  const lower = mask & 0b0011;
  const upper = mask & 0b1100;
  if (cls === "convex") return lower ? "eave" : e.ly === 0 ? "plinth" : "overhang";
  if (cls === "flat") {
    if (lower && !upper) return "roof_seam";
    if (upper && !lower) return "floor_seam"; // two floors/foundations meeting flat
    return "floor_band"; // one side, both storeys: the wall runs across the storey line
  }
  // concave: three of four
  return upper === 0b1100 ? "floor_seam" : "setback";
}

/** Corner occupancy mask: bit = dx + 2·dy + 4·dz over the 8 surrounding cells. */
export function cornerMask(k: SlotCoord, occ: Occupied): number {
  let mask = 0;
  for (let dz = 0; dz < 2; dz++)
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++)
        if (occ(cellAt(k.lx + (dx ? 1 : -1), k.ly + (dy ? 1 : -1), k.lz + (dz ? 1 : -1)))) mask |= 1 << (dx + 2 * dy + 4 * dz);
  return mask;
}

/** A corner joins the vertical edge below it and the one above it. */
export function cornerFormOf(k: SlotCoord, occ: Occupied): CornerForm {
  if (slotKind(k) !== "corner") throw new Error("cornerFormOf: not a corner");
  const below = edgeClassOf(edgeMask({ lx: k.lx, ly: k.ly - 1, lz: k.lz }, occ));
  const above = edgeClassOf(edgeMask({ lx: k.lx, ly: k.ly + 1, lz: k.lz }, occ));
  if (below === "convex" && above === "convex") return "post_joint";
  if (below === "convex") return "post_cap";
  if (above === "convex") return k.ly === 0 ? "post_base" : "post_hang";
  if (below === "concave" || above === "concave") return "inner_joint";
  return "none";
}

export function junctionClassOf(bounded: readonly Dir[]): JunctionClass {
  const h = bounded.filter((d) => HORIZONTAL_DIRS.includes(d));
  if (h.length === 0) return "free";
  if (h.length === 1) return "facing";
  if (h.length === 3) return "pocket";
  if (h.length === 4) return "enclosed";
  const opposite = (h.includes("+x") && h.includes("-x")) || (h.includes("+z") && h.includes("-z"));
  return opposite ? "alley" : "corner";
}

export function junctionFormOf(cls: JunctionClass, covered: boolean): JunctionForm {
  switch (cls) {
    case "enclosed":
      return covered ? "atrium" : "courtyard";
    case "pocket":
      return "cove";
    case "alley":
      return covered ? "arcade" : "alley";
    case "corner":
      return "corner_nook";
    default:
      return "none";
  }
}
