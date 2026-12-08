/** Writer contract used by structure generators to emit semantic voxels, plus rotation helper. */
import { CellRotation, SemanticFace, SemanticRole } from "@/engine/core/types";

export interface BlueprintWriter {
  set(
    x: number,
    y: number,
    z: number,
    role: SemanticRole,
    props?: Record<string, string>,
    variant?: number,
    cellId?: string,
    face?: SemanticFace
  ): void;
}

export function rotateLocalXZ(
  lx: number,
  lz: number,
  size: number,
  rotation: CellRotation = 0
): [number, number] {
  const max = size - 1;
  switch (rotation) {
    case 90:
      return [max - lz, lx];
    case 180:
      return [max - lx, max - lz];
    case 270:
      return [lz, max - lx];
    case 0:
    default:
      return [lx, lz];
  }
}
