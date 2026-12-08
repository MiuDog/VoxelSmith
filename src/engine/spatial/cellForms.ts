/**
 * Cell forms: what one brush becomes next to its neighbours (VoxelDreamer's core idea).
 *
 * The family comes from the archetype's sockets, so a new archetype needs no new code:
 *   solid walls → volume, solid top over open sides → cover, deck floor → deck,
 *   deck floor with only front/back open → stair.
 * The form then depends on what is below (ground / a structure / nothing) and beside
 * (walls of enclosed volumes). "Nothing below" is where families differ most: a room
 * hangs off its neighbour or stands on posts, a deck becomes a balcony, a bridge or a
 * deck on posts.
 */
import { CellCoord, DIRS, Dir, HORIZONTAL_DIRS, OPPOSITE, cellNeighbor } from "@/engine/spatial/lattice";
import type { CellForm, Socket, StructureFamily } from "@/engine/spatial/types";

export interface CellFormQuery {
  occupied(c: CellCoord): boolean;
  sockets(c: CellCoord): Record<Dir, Socket>;
}

export function familyOf(s: Record<Dir, Socket>): StructureFamily {
  const sides = HORIZONTAL_DIRS.map((d) => s[d]);
  if (sides.includes("solid")) return "volume";
  if (s["+y"] === "solid") return "cover";
  if (s["-y"] === "deck") {
    const decks = HORIZONTAL_DIRS.filter((d) => s[d] === "deck");
    const straight = decks.length === 2 && OPPOSITE[decks[0]] === decks[1];
    return straight && sides.filter((x) => x === "none").length === 2 ? "stair" : "deck";
  }
  return "cover";
}

const isVolume = (q: CellFormQuery, c: CellCoord) => q.occupied(c) && familyOf(q.sockets(c)) === "volume";
const isDeck = (q: CellFormQuery, c: CellCoord) => q.occupied(c) && familyOf(q.sockets(c)) === "deck";

/** Something carries this cell from straight below (the ground or any structure). */
export function supportedBelow(q: CellFormQuery, c: CellCoord): boolean {
  return c.cy === 0 || q.occupied(cellNeighbor(c, "-y"));
}

/** The cell below presents a roof-like top: a room or a cover. */
export function onMass(q: CellFormQuery, c: CellCoord): boolean {
  if (c.cy === 0) return false;
  const b = cellNeighbor(c, "-y");
  if (!q.occupied(b)) return false;
  const f = familyOf(q.sockets(b));
  return f === "volume" || f === "cover";
}

export function wallSides(q: CellFormQuery, c: CellCoord): Dir[] {
  return HORIZONTAL_DIRS.filter((d) => isVolume(q, cellNeighbor(c, d)));
}

/** Most deck cells searched when looking for the rooms a deck run connects. */
export const MAX_BRIDGE_RUN = 64;
/** Most room cells flooded when telling two houses apart. */
const MAX_HOUSE_FLOOD = 4096;

/**
 * A deck is a bridge when its connected run of decks (same storey, horizontal) touches
 * rooms of two different houses. The run may turn corners, and what is below does not
 * matter. Rooms are the same house when they connect through rooms (6-neighbour).
 */
export function isBridge(q: CellFormQuery, c: CellCoord): boolean {
  if (c.cy === 0) return false;
  const key = (p: CellCoord) => `${p.cx},${p.cy},${p.cz}`;
  const seen = new Set([key(c)]);
  const stack = [c];
  const rooms: CellCoord[] = [];
  while (stack.length && seen.size <= MAX_BRIDGE_RUN) {
    const p = stack.pop()!;
    for (const d of HORIZONTAL_DIRS) {
      const n = cellNeighbor(p, d);
      const k = key(n);
      if (seen.has(k)) continue;
      if (isVolume(q, n)) rooms.push(n);
      else if (isDeck(q, n)) {
        seen.add(k);
        stack.push(n);
      }
    }
  }
  if (rooms.length < 2) return false;
  // Flood the first room's house; a touched room outside it belongs to another house.
  const house = new Set([key(rooms[0])]);
  const todo = [rooms[0]];
  while (todo.length && house.size < MAX_HOUSE_FLOOD) {
    const p = todo.pop()!;
    for (const d of DIRS) {
      const n = cellNeighbor(p, d);
      const k = key(n);
      if (house.has(k) || !isVolume(q, n)) continue;
      house.add(k);
      todo.push(n);
    }
  }
  return rooms.some((r) => !house.has(key(r)));
}

/**
 * The two sides of a deck at the outer corner of a run that wraps a building: perpendicular
 * neighbours are decks against a wall and the diagonal between them is a room. Such a deck
 * continues the run (corner porch / corner balcony) instead of standing alone.
 */
export function cornerRunSides(q: CellFormQuery, c: CellCoord): Dir[] {
  for (const a of ["+x", "-x"] as const)
    for (const b of ["+z", "-z"] as const) {
      const na = cellNeighbor(c, a);
      const nb = cellNeighbor(c, b);
      if (!isDeck(q, na) || !isDeck(q, nb)) continue;
      if (!isVolume(q, cellNeighbor(na, b))) continue;
      if (wallSides(q, na).length && wallSides(q, nb).length) return [a, b];
    }
  return [];
}

/** Sides a cell leans on: its walls, or for a corner deck the two runs it joins. */
export function leanSides(q: CellFormQuery, c: CellCoord): Dir[] {
  const walls = wallSides(q, c);
  return walls.length || familyOf(q.sockets(c)) !== "deck" ? walls : cornerRunSides(q, c);
}

const perpendicular = (walls: Dir[]) => walls.length === 2 && OPPOSITE[walls[0]] !== walls[1];

export function cellFormOf(q: CellFormQuery, c: CellCoord): { family: StructureFamily; form: CellForm } {
  const family = familyOf(q.sockets(c));
  const walls = wallSides(q, c);
  const supported = supportedBelow(q, c);
  let form: CellForm;
  switch (family) {
    case "volume":
      form = supported ? "room" : walls.length ? "jetty" : "stilted_room";
      break;
    case "deck": {
      const leans = walls.length > 0 || cornerRunSides(q, c).length > 0;
      if (c.cy === 0) form = leans ? "porch" : "platform";
      else if (isBridge(q, c)) form = "bridge"; // whatever is below
      else if (onMass(q, c)) form = "terrace";
      else if (supported) form = leans ? "gallery" : "stilted_deck"; // on another deck or a stair
      else form = leans ? "balcony" : "stilted_deck";
      break;
    }
    case "cover":
      if (walls.length === 0) form = "stall";
      else if (walls.length >= 2 && walls.some((d) => walls.includes(OPPOSITE[d]))) form = "covered_walk";
      else if (perpendicular(walls)) form = "corner_awning";
      else form = "awning";
      break;
    default:
      form = "stair";
  }
  return { family, form };
}

/** Empty storeys below `c` before the ground or a structure. */
export function dropBelow(q: CellFormQuery, c: CellCoord): number {
  let n = 0;
  let p = cellNeighbor(c, "-y");
  while (p.cy >= 0 && !q.occupied(p) && n < 64) {
    n++;
    p = cellNeighbor(p, "-y");
  }
  return n;
}
