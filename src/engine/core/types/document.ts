/** The persisted TownDocument model: macro cells, scene elements, terrain, overrides. */
import type { BlockState, CellRotation, CoreBrushType, FaceOverrideMode, Facing, MinecraftVersion, RoofStyle, SeasonMode, SemanticFace } from "./primitives";
import type { StructureDefinition } from "./structures";

export interface StylePaintEntry {
  styleId: string;
  paletteId?: string;
}

export interface BlockFaceState {
  mode: FaceOverrideMode;
  styleOverride?: StylePaintEntry;
}

export type BlockFacesMap = Partial<Record<SemanticFace, BlockFaceState>>;

export interface HistoryEntry {
  id: number;
  label: string;
  timestamp: number;
}

export interface LayerVisibility {
  terrain: boolean;
  structures: boolean;
  elements: boolean;
}

export type TerrainBrushType = 'raise' | 'lower' | 'smooth' | 'flatten' | 'paint_surface';

export type TerrainSurfaceType = 'grass' | 'dirt' | 'stone' | 'sand' | 'snow' | 'gravel';

export interface TerrainConfig {
  enabled: boolean;
  sizeX: number;
  sizeZ: number;
  originX: number;
  originZ: number;
  baseHeight: number;
  seed: number;
  amplitude: number;
  frequency: number;
  octaves: number;
  waterLevel: number;
  defaultSurface: TerrainSurfaceType;
  heights: number[]; // flat lz * sizeX + lx
  surfaces: TerrainSurfaceType[]; // flat lz * sizeX + lx
}

export interface TerrainBrushSettings {
  tool: TerrainBrushType;
  radius: number;
  strength: number;
  surface: TerrainSurfaceType;
  flattenHeight?: number;
}

export interface MacroCell {
  cx: number;
  cy: number; // 0 = ground floor, 1 = second floor, ...
  cz: number;
  type: CoreBrushType | string; // center structure type; string allows future custom brush types
  facing?: Facing;
  rotation?: CellRotation;
  variantSeed: number;
  faces?: BlockFacesMap;
  styleOverride?: StylePaintEntry;
  meta?: Record<string, unknown>;
}

/**
 * Non-fixed-grid / arbitrary-shape primitives coexisting with macro-cells.
 * Enables future custom dimensions, round towers, polygons, curved walls, and freeform voxel stamps.
 */
export type ShapeGeometry =
  | {
      kind: 'box';
      origin: [number, number, number];
      size: [number, number, number];
    }
  | {
      kind: 'cylinder';
      center: [number, number, number];
      radiusX: number;
      radiusZ: number;
      height: number;
    }
  | {
      kind: 'polygon';
      baseY: number;
      height: number;
      vertices: Array<[number, number]>;
    }
  | {
      kind: 'spline';
      points: Array<[number, number, number]>;
      width: number;
      height: number;
    }
  | {
      kind: 'voxel_stamp';
      origin: [number, number, number];
      size: [number, number, number];
      palette: BlockState[];
      data: number[];
    };

export interface SceneElement {
  id: string;
  role: string;
  styleId?: string;
  geometry: ShapeGeometry;
  seed: number;
  params?: Record<string, unknown>;
}

export interface GridConfig {
  cellSizeXZ: number; // Default: 7 blocks
  storyHeight: number; // Default: 7 blocks
  overlap?: number; // Default: 1 block (stride = 6)
}

export interface TownDocument {
  id: string;
  name: string;
  minecraftVersion?: MinecraftVersion;
  styleId: string; // 'none' = neutral white-box structure
  paletteId?: string;
  roofStyle?: RoofStyle;
  styleOverrides?: Record<string, StylePaintEntry>;
  seed: number;
  gridConfig: GridConfig;
  cells: Record<string, MacroCell>;
  elements: SceneElement[];
  customStructures?: Record<string, StructureDefinition>;
  terrain?: TerrainConfig;
  structureGeneratorId?: string;
  /**
   * Rule set that solves `cells`. When it names the spatial rule set ("draft-2026-12"),
   * cell types are spatial archetype ids, faces are derived (never stored) and the
   * spatial resolver generates the town. Absent = legacy pipeline.
   */
  ruleSetId?: string;
  season: SeasonMode;
  createdAt: number;
  updatedAt: number;
}
