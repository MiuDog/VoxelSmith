/** Collects semantic voxels emitted by structure generators. */
import { ArchitectureBlueprint, Facing, SemanticFace, SemanticRole, SemanticVoxel } from "@/engine/core/types";

export const DIRS: Array<{ facing: Facing; dx: number; dz: number }> = [
  { facing: "north", dx: 0, dz: -1 },
  { facing: "south", dx: 0, dz: 1 },
  { facing: "east", dx: 1, dz: 0 },
  { facing: "west", dx: -1, dz: 0 },
];

export class SemanticBlueprintBuilder {
  private voxels = new Map<string, SemanticVoxel>();

  set(
    x: number,
    y: number,
    z: number,
    role: SemanticRole,
    props?: Record<string, string>,
    variant?: number,
    cellId?: string,
    face?: SemanticFace
  ): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (iy < 0) return;
    this.voxels.set(`${ix},${iy},${iz}`, {
      x: ix,
      y: iy,
      z: iz,
      role,
      props: props ? { ...props } : undefined,
      variant,
      cellKey: cellId,
      face,
    });
  }

  fill(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    role: SemanticRole,
    props?: Record<string, string>,
    variant?: number,
    cellId?: string,
    face?: SemanticFace
  ): void {
    const minX = Math.min(Math.round(x0), Math.round(x1));
    const maxX = Math.max(Math.round(x0), Math.round(x1));
    const minY = Math.max(0, Math.min(Math.round(y0), Math.round(y1)));
    const maxY = Math.max(Math.round(y0), Math.round(y1));
    const minZ = Math.min(Math.round(z0), Math.round(z1));
    const maxZ = Math.max(Math.round(z0), Math.round(z1));

    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          this.set(x, y, z, role, props, variant, cellId, face);
        }
      }
    }
  }

  has(x: number, y: number, z: number): boolean {
    return this.voxels.has(`${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
  }

  remove(x: number, y: number, z: number): void {
    this.voxels.delete(`${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
  }

  toBlueprint(cellBaseY: Record<string, number>): ArchitectureBlueprint {
    return {
      voxels: Array.from(this.voxels.values()),
      cellBaseY,
    };
  }
}
