/**
 * Socket logic: rotation of archetype sides and the pair tables that turn two facing
 * sockets into a face form. These tables are the whole "structure-to-structure"
 * knowledge of the system: N archetypes × 4 sockets, never N×N.
 */
import type { Dir } from "@/engine/spatial/lattice";
import type { Archetype, FaceForm, QuarterTurn, Socket } from "@/engine/spatial/types";

/** Ring of horizontal directions; local [front, right, back, left] at rotation 0. */
const RING: Dir[] = ["+z", "+x", "-z", "-x"];
const LOCAL_SIDES = ["front", "right", "back", "left"] as const;

export function worldSockets(a: Archetype, rotation: QuarterTurn = 0): Record<Dir, Socket> {
  const s = a.sockets;
  const out = { "+y": s.up, "-y": s.down } as Record<Dir, Socket>;
  LOCAL_SIDES.forEach((side, i) => {
    out[RING[(i + rotation) % 4]] = s[side] ?? s.side;
  });
  return out;
}

/** Strongest socket owns (and styles) a shared face. */
export const SOCKET_PRIORITY: Record<Socket, number> = { solid: 3, deck: 2, frame: 1, none: 0 };

/**
 * Horizontal face between sockets `a` and `b` (either may be the "none" of an air cell).
 * `sameArchetype` lets two cells of the same solid archetype merge into one room.
 */
export function horizontalFaceForm(a: Socket, b: Socket, sameArchetype: boolean): FaceForm {
  const [hi, lo] = SOCKET_PRIORITY[a] >= SOCKET_PRIORITY[b] ? [a, b] : [b, a];
  switch (hi) {
    case "solid":
      if (lo === "solid") return sameArchetype ? "passage" : "partition";
      if (lo === "deck") return "door";
      return "wall"; // frame or none; window rhythm may turn it into "window"
    case "deck":
      return lo === "none" ? "railing" : "open";
    case "frame":
      return lo === "none" ? "none" : "open";
    default:
      return "none";
  }
}

/**
 * Horizontal face between a lower cell presenting `below` upward and an upper cell
 * presenting `above` downward. `upperOnGround` is true when the upper cell is at cy = 0.
 */
export function verticalFaceForm(below: Socket, above: Socket, upperOnGround: boolean): FaceForm {
  if (above === "deck") return "floor"; // a deck's walking surface is its own bottom face
  if (below === "solid") return above === "none" ? "roof" : "floor";
  if (above === "solid") {
    if (below === "none") return upperOnGround ? "foundation" : "soffit";
    return "floor";
  }
  return "none";
}
