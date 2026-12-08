import * as THREE from "three";

/** Pure helpers for drag-a-rectangle placement and erasing on one layer. */

export interface CellCoord {
  cx: number;
  cy: number;
  cz: number;
}

export const MAX_RECT_SIDE = 32;

function span(from: number, to: number, max: number): [number, number] {
  const dir = to >= from ? 1 : -1;
  const len = Math.min(Math.abs(to - from) + 1, max);
  const end = from + dir * (len - 1);
  return [Math.min(from, end), Math.max(from, end)];
}

/** Width (x) and depth (z) of the rectangle from `anchor` to (cx, cz), capped per side. */
export function rectDims(
  anchor: CellCoord,
  cx: number,
  cz: number,
  max = MAX_RECT_SIDE
): { w: number; d: number } {
  const [x0, x1] = span(anchor.cx, cx, max);
  const [z0, z1] = span(anchor.cz, cz, max);
  return { w: x1 - x0 + 1, d: z1 - z0 + 1 };
}

/** Every cell of the rectangle on the anchor's layer, capped at `max` cells per side. */
export function cellsInRect(
  anchor: CellCoord,
  cx: number,
  cz: number,
  max = MAX_RECT_SIDE
): CellCoord[] {
  const [x0, x1] = span(anchor.cx, cx, max);
  const [z0, z1] = span(anchor.cz, cz, max);
  const out: CellCoord[] = [];
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) out.push({ cx: x, cy: anchor.cy, cz: z });
  }
  return out;
}

/** The grid column the ray hits on the horizontal plane y = planeY, or null if it never does. */
export function cellOnLayer(
  ray: THREE.Ray,
  planeY: number,
  strideXZ: number
): { cx: number; cz: number } | null {
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
  const hit = new THREE.Vector3();
  if (!ray.intersectPlane(plane, hit)) return null;
  return { cx: Math.floor(hit.x / strideXZ), cz: Math.floor(hit.z / strideXZ) };
}
