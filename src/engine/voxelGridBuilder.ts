import { formatBlockStateKey, getBlockDef } from "./blocks/blockRegistry";
import { BlockState, Facing, VoxelGrid, VoxelGridBuilderLike } from "@/engine/core/types";

function posKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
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

/**
 * Sparse mutable voxel builder with automatic BlockState connectivity
 * (fences, walls, panes, and corner stairs) upon finalization.
 */
export class VoxelGridBuilder implements VoxelGridBuilderLike {
  private voxels = new Map<string, { x: number; y: number; z: number; state: BlockState }>();

  set(x: number, y: number, z: number, id: string, props?: Record<string, string>): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (iy < 0) return;
    if (id === "minecraft:air") {
      this.voxels.delete(posKey(ix, iy, iz));
      return;
    }
    this.voxels.set(posKey(ix, iy, iz), {
      x: ix,
      y: iy,
      z: iz,
      state: props ? { id, props: { ...props } } : { id },
    });
  }

  fill(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    id: string,
    props?: Record<string, string>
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
          this.set(x, y, z, id, props);
        }
      }
    }
  }

  get(x: number, y: number, z: number): BlockState | undefined {
    return this.voxels.get(posKey(Math.round(x), Math.round(y), Math.round(z)))?.state;
  }

  has(x: number, y: number, z: number): boolean {
    return this.voxels.has(posKey(Math.round(x), Math.round(y), Math.round(z)));
  }

  remove(x: number, y: number, z: number): void {
    this.voxels.delete(posKey(Math.round(x), Math.round(y), Math.round(z)));
  }

  private isConnectableNeighbor(
    x: number,
    y: number,
    z: number,
    sourceShape: string
  ): boolean {
    const neighbor = this.get(x, y, z);
    if (!neighbor) return false;
    const def = getBlockDef(neighbor.id);
    if (def.isOpaque) return true;
    if (sourceShape === "fence" && (def.shape === "fence" || def.shape === "fence_gate")) {
      return true;
    }
    if (sourceShape === "wall" && (def.shape === "wall" || def.shape === "fence_gate")) {
      return true;
    }
    if (sourceShape === "pane" && def.shape === "pane") {
      return true;
    }
    return false;
  }

  private autoConnectBlockStates(): void {
    for (const entry of this.voxels.values()) {
      const def = getBlockDef(entry.state.id);
      if (def.shape === "fence" || def.shape === "pane" || def.shape === "wall") {
        const north = this.isConnectableNeighbor(entry.x, entry.y, entry.z - 1, def.shape);
        const south = this.isConnectableNeighbor(entry.x, entry.y, entry.z + 1, def.shape);
        const east = this.isConnectableNeighbor(entry.x + 1, entry.y, entry.z, def.shape);
        const west = this.isConnectableNeighbor(entry.x - 1, entry.y, entry.z, def.shape);
        if (def.shape === "wall") {
          entry.state.props = {
            ...entry.state.props,
            north: north ? "low" : "none",
            south: south ? "low" : "none",
            east: east ? "low" : "none",
            west: west ? "low" : "none",
            up: "true",
          };
        } else {
          entry.state.props = {
            ...entry.state.props,
            north: north ? "true" : "false",
            south: south ? "true" : "false",
            east: east ? "true" : "false",
            west: west ? "true" : "false",
          };
        }
      } else if (def.shape === "stairs") {
        const facing = (entry.state.props?.facing as Facing | undefined) ?? "north";
        const half = entry.state.props?.half ?? "bottom";
        const [fx, fz] = facingDelta(facing);
        const [bx, bz] = facingDelta(oppositeFacing(facing));

        const front = this.get(entry.x + fx, entry.y, entry.z + fz);
        const back = this.get(entry.x + bx, entry.y, entry.z + bz);

        let shape = "straight";
        if (front && getBlockDef(front.id).shape === "stairs" && (front.props?.half ?? "bottom") === half) {
          const ff = (front.props?.facing as Facing | undefined) ?? "north";
          if (ff === rotateFacingLeft(facing)) shape = "outer_left";
          else if (ff === rotateFacingRight(facing)) shape = "outer_right";
        } else if (back && getBlockDef(back.id).shape === "stairs" && (back.props?.half ?? "bottom") === half) {
          const bf = (back.props?.facing as Facing | undefined) ?? "north";
          if (bf === rotateFacingLeft(facing)) shape = "inner_left";
          else if (bf === rotateFacingRight(facing)) shape = "inner_right";
        }
        entry.state.props = {
          ...entry.state.props,
          facing,
          half,
          shape,
        };
      }
    }
  }

  /**
   * Normalizes into a dense VoxelGrid preserving world coordinates so the renderer
   * stays aligned with the macro-grid in editor space, while also providing tight bounds.
   */
  finalize(preserveWorldOrigin = true): VoxelGrid {
    if (this.voxels.size === 0) {
      return {
        min: [0, 0, 0],
        max: [0, 0, 0],
        size: [1, 1, 1],
        palette: [{ id: "minecraft:air" }],
        data: new Uint16Array(1),
        foundationCells: [],
      };
    }

    this.autoConnectBlockStates();

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (const entry of this.voxels.values()) {
      if (entry.x < minX) minX = entry.x;
      if (entry.y < minY) minY = entry.y;
      if (entry.z < minZ) minZ = entry.z;
      if (entry.x > maxX) maxX = entry.x;
      if (entry.y > maxY) maxY = entry.y;
      if (entry.z > maxZ) maxZ = entry.z;
    }

    // Keep y=0 grounded when preserveWorldOrigin is false or true
    const ox = preserveWorldOrigin ? minX : minX;
    const oy = 0;
    const oz = preserveWorldOrigin ? minZ : minZ;

    const sizeX = maxX - ox + 1;
    const sizeY = maxY - oy + 1;
    const sizeZ = maxZ - oz + 1;

    const palette: BlockState[] = [{ id: "minecraft:air" }];
    const paletteMap = new Map<string, number>();
    paletteMap.set("minecraft:air", 0);

    const data = new Uint16Array(sizeX * sizeY * sizeZ);
    const foundationSet = new Set<string>();
    const foundationCells: Array<[number, number]> = [];

    for (const entry of this.voxels.values()) {
      const key = formatBlockStateKey(entry.state);
      let idx = paletteMap.get(key);
      if (idx === undefined) {
        idx = palette.length;
        palette.push(entry.state);
        paletteMap.set(key, idx);
      }

      const lx = entry.x - ox;
      const ly = entry.y - oy;
      const lz = entry.z - oz;
      const flat = (ly * sizeZ + lz) * sizeX + lx;
      data[flat] = idx;

      if (entry.y <= 1) {
        const fk = `${entry.x},${entry.z}`;
        if (!foundationSet.has(fk)) {
          foundationSet.add(fk);
          foundationCells.push([entry.x, entry.z]);
        }
      }
    }

    return {
      min: [ox, oy, oz],
      max: [maxX, maxY, maxZ],
      size: [sizeX, sizeY, sizeZ],
      palette,
      data,
      foundationCells,
    };
  }
}

export function getVoxelAt(grid: VoxelGrid, lx: number, ly: number, lz: number): BlockState {
  const [sx, sy, sz] = grid.size;
  if (lx < 0 || ly < 0 || lz < 0 || lx >= sx || ly >= sy || lz >= sz) {
    return grid.palette[0];
  }
  const idx = grid.data[(ly * sz + lz) * sx + lx];
  return grid.palette[idx] ?? grid.palette[0];
}
