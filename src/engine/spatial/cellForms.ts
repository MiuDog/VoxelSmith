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
import { CellCoord, Dir, HORIZONTAL_DIRS, OPPOSITE, cellNeighbor } from "@/engine/spatial/lattice";
import type { CellForm, Socket, StructureFamily } from "@/engine/spatial/types";

export interface CellFormQuery {
  occupied(c: CellCoord): boolean;
  sockets(c: CellCoord): Record<Dir, Socket>;
}

/** Longest deck run searched for a bridge, in cells. */
export const MAX_BRIDGE_RUN = 16;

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

/** Walks a straight run of decks from `c` in direction `d`; true if it ends at a room. */
function runEndsAtRoom(q: CellFormQuery, c: CellCoord, d: Dir): boolean {
  let n = cellNeighbor(c, d);
  for (let i = 0; i < MAX_BRIDGE_RUN; i++) {
    if (isVolume(q, n)) return true;
    if (!isDeck(q, n)) return false;
    n = cellNeighbor(n, d);
  }
  return false;
}

export function isBridge(q: CellFormQuery, c: CellCoord): boolean {
  return (["+x", "+z"] as const).some((d) => runEndsAtRoom(q, c, d) && runEndsAtRoom(q, c, OPPOSITE[d]));
}

export function cellFormOf(q: CellFormQuery, c: CellCoord): { family: StructureFamily; form: CellForm } {
  const family = familyOf(q.sockets(c));
  const walls = wallSides(q, c);
  const supported = supportedBelow(q, c);
  let form: CellForm;
  switch (family) {
    case "volume":
      form = supported ? "room" : walls.length ? "jetty" : "stilted_room";
      break;
    case "deck":
      if (c.cy === 0) form = walls.length ? "porch" : "platform";
      else if (onMass(q, c)) form = "terrace";
      else if (supported) form = "stilted_deck"; // stands on another deck or a stair
      else if (isBridge(q, c)) form = "bridge";
      else form = walls.length ? "balcony" : "stilted_deck";
      break;
    case "cover":
      if (walls.length === 0) form = "stall";
      else if (walls.length >= 2 && walls.some((d) => walls.includes(OPPOSITE[d]))) form = "covered_walk";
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

/** Deck cells whose bridge status can change when `c` is edited (straight runs through it). */
export function deckRunsThrough(q: CellFormQuery, c: CellCoord): CellCoord[] {
  const out: CellCoord[] = [];
  for (const d of HORIZONTAL_DIRS) {
    let n = cellNeighbor(c, d);
    for (let i = 0; i < MAX_BRIDGE_RUN && isDeck(q, n); i++) {
      out.push(n);
      n = cellNeighbor(n, d);
    }
  }
  return out;
}
