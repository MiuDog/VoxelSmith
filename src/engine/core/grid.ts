/** Macro-cell keys and cardinal facing helpers shared across the engine. */
import { Facing } from "@/engine/core/types";

export function cellKey(cx: number, cy: number, cz: number): string {
  return `${cx},${cy},${cz}`;
}

export function parseCellKey(key: string): [number, number, number] {
  const [cx, cy, cz] = key.split(",").map(Number);
  return [cx, cy, cz];
}

export function oppositeFacing(f: Facing): Facing {
  switch (f) {
    case "north":
      return "south";
    case "south":
      return "north";
    case "east":
      return "west";
    case "west":
      return "east";
  }
}

export function rotateFacingLeft(f: Facing): Facing {
  switch (f) {
    case "north":
      return "west";
    case "west":
      return "south";
    case "south":
      return "east";
    case "east":
      return "north";
  }
}

export function rotateFacingRight(f: Facing): Facing {
  switch (f) {
    case "north":
      return "east";
    case "east":
      return "south";
    case "south":
      return "west";
    case "west":
      return "north";
  }
}

export function facingDelta(f: Facing): [number, number] {
  switch (f) {
    case "north":
      return [0, -1];
    case "south":
      return [0, 1];
    case "east":
      return [1, 0];
    case "west":
    default:
      return [-1, 0];
  }
}
