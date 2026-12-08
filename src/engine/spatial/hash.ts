/** Deterministic 32-bit hash of a slot + seed, for stable rule-driven picks. */
import type { SlotCoord } from "./lattice";

export function hashSlot(s: SlotCoord, seed = 0): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (const v of [s.lx, s.ly, s.lz]) {
    h = Math.imul(h ^ (v | 0), 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
  }
  return h >>> 0;
}
