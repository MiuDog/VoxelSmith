/**
 * Buildings: groups of cells that read as one house, so a style can vary per house.
 *
 * A building is a connected group of rooms (volume family, 6-neighbour). Decks, covers and
 * stairs join the building they touch (first room found in DIRS order); a group of them
 * touching no room is its own building. Each building gets a seed from its lowest cell
 * key, and a sub-palette from that seed; buildings that touch avoid sharing a palette when
 * the style has enough palettes.
 */
import { CellCoord, DIRS, SlotKey, cellKeyOf, cellNeighbor } from "@/engine/spatial/lattice";
import { familyOf, type CellFormQuery } from "@/engine/spatial/cellForms";

export interface BuildingInfo {
  /** Lowest cell key in the building: stable id. */
  id: SlotKey;
  seed: number;
}

export interface BuildingMap {
  of(c: CellCoord): BuildingInfo | undefined;
  /** Palette index of a cell's building for a style with `count` palettes. */
  palette(c: CellCoord, count: number, salt?: string): number;
}

function mix(n: number): number {
  // Cell keys exceed 32 bits: fold the high part in before mixing.
  let h = (Math.floor(n / 2 ** 32) * 0x9e3779b1) ^ (n >>> 0);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function buildBuildings(cells: Iterable<CellCoord>, q: CellFormQuery): BuildingMap {
  const all = new Map<SlotKey, CellCoord>();
  for (const c of cells) all.set(cellKeyOf(c), c);
  const isVolume = (c: CellCoord) => q.occupied(c) && familyOf(q.sockets(c)) === "volume";

  const owner = new Map<SlotKey, SlotKey>(); // cell → building id
  const flood = (start: CellCoord, accept: (c: CellCoord) => boolean) => {
    const members: SlotKey[] = [];
    const stack = [start];
    const sk = cellKeyOf(start);
    const seen = new Set([sk]);
    while (stack.length) {
      const c = stack.pop()!;
      members.push(cellKeyOf(c));
      for (const d of DIRS) {
        const n = cellNeighbor(c, d);
        const k = cellKeyOf(n);
        if (seen.has(k) || owner.has(k) || !all.has(k) || !accept(n)) continue;
        seen.add(k);
        stack.push(n);
      }
    }
    const id = Math.min(...members);
    for (const m of members) owner.set(m, id);
  };

  // 1. Rooms.
  for (const [k, c] of all) if (!owner.has(k) && isVolume(c)) flood(c, isVolume);
  // 2. Each connected group of decks / covers joins the lowest-id building it touches
  //    (so a whole bridge or porch run matches one house); a group touching none is its own.
  for (const [k, c] of all) {
    if (owner.has(k) || isVolume(c)) continue;
    const members: CellCoord[] = [];
    const stack = [c];
    const seen = new Set([k]);
    let host: SlotKey | undefined;
    while (stack.length) {
      const m = stack.pop()!;
      members.push(m);
      for (const d of DIRS) {
        const n = cellNeighbor(m, d);
        const nk = cellKeyOf(n);
        if (!all.has(nk) || seen.has(nk)) continue;
        if (isVolume(n)) {
          const o = owner.get(nk);
          if (o !== undefined && (host === undefined || o < host)) host = o;
          continue;
        }
        seen.add(nk);
        stack.push(n);
      }
    }
    const id = host ?? Math.min(...members.map(cellKeyOf));
    for (const m of members) owner.set(cellKeyOf(m), id);
  }

  // Building adjacency (any member cells within one cell of each other, 6-neighbour or one gap).
  const touching = new Map<SlotKey, Set<SlotKey>>();
  for (const [k, c] of all) {
    const a = owner.get(k)!;
    for (const d of DIRS) {
      for (const n of [cellNeighbor(c, d), cellNeighbor(cellNeighbor(c, d), d)]) {
        const b = owner.get(cellKeyOf(n));
        if (b === undefined || b === a) continue;
        if (!touching.has(a)) touching.set(a, new Set());
        touching.get(a)!.add(b);
      }
    }
  }

  const ids = [...new Set(owner.values())].sort((x, y) => x - y);
  const cache = new Map<string, Map<SlotKey, number>>();
  const assign = (count: number, salt: string) => {
    const key = `${count}|${salt}`;
    let m = cache.get(key);
    if (m) return m;
    m = new Map();
    const s = hashString(salt);
    for (const id of ids) {
      const taken = new Set([...(touching.get(id) ?? [])].map((n) => m!.get(n)).filter((v): v is number => v !== undefined));
      let p = mix(mix(id) ^ s) % count;
      for (let i = 0; i < count && taken.has(p); i++) p = (p + 1) % count;
      m.set(id, p);
    }
    cache.set(key, m);
    return m;
  };

  return {
    of(c) {
      const id = owner.get(cellKeyOf(c));
      return id === undefined ? undefined : { id, seed: mix(id) };
    },
    palette(c, count, salt = "") {
      if (count <= 1) return 0;
      const id = owner.get(cellKeyOf(c));
      return id === undefined ? 0 : assign(count, salt).get(id) ?? 0;
    },
  };
}

