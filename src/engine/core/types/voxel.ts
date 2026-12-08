/** Voxel grids and the semantic blueprint produced by structure generators. */
import type { BlockState, SemanticFace } from "./primitives";

export interface VoxelGrid {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
  palette: BlockState[]; // index 0 is always minecraft:air
  data: Uint16Array; // flat index: (y * sizeZ + z) * sizeX + x
  foundationCells: Array<[number, number]>; // [x, z] coordinates at ground level
  cellOrigin?: Int16Array; // optional macro-cell / element tag per voxel
}

export interface VoxelGridBuilderLike {
  set(x: number, y: number, z: number, id: string, props?: Record<string, string>): void;
  fill(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    id: string,
    props?: Record<string, string>
  ): void;
  get(x: number, y: number, z: number): BlockState | undefined;
  has(x: number, y: number, z: number): boolean;
  remove(x: number, y: number, z: number): void;
}

export type SemanticRole =
  | 'foundation'
  | 'foundation_alt'
  | 'pillar'
  | 'beam'
  | 'wall_ground'
  | 'wall_upper'
  | 'wall_accent'
  | 'floor'
  | 'floor_slab'
  | 'roof_slope'
  | 'roof_slab'
  | 'roof_block'
  | 'roof_trim'
  | 'roof_chimney'
  | 'roof_chimney_cap'
  | 'fence'
  | 'fence_gate'
  | 'wall_parapet'
  | 'door'
  | 'window'
  | 'shutter'
  | 'stair'
  | 'awning_a'
  | 'awning_b'
  | 'light'
  | 'prop_barrel'
  | 'prop_pot'
  | 'prop_flower'
  | 'foliage';

export interface SemanticVoxel {
  x: number;
  y: number;
  z: number;
  role: SemanticRole;
  props?: Record<string, string>;
  variant?: number;
  cellKey?: string;
  face?: SemanticFace;
}

export interface ArchitectureBlueprint {
  voxels: SemanticVoxel[];
  cellBaseY: Record<string, number>;
}
