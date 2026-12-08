/**
 * Core pure-TypeScript data contracts for VoxelSmith.
 * Zero DOM / Three.js dependencies so all modules in src/engine/ run identically
 * in Web Workers, Node/Vitest, and browser main thread.
 */

export type CoreBrushType =
  | 'building'
  | 'cliff_house'
  | 'courtyard_pavilion'
  | 'atelier_loft'
  | 'porch'
  | 'timber_frame'
  | 'steel_truss'
  | 'scaffolding_rig'
  | 'crane_frame'
  | 'rib_vault_frame'
  | 'floating_island'
  | 'sky_lantern_balloon'
  | 'portal_ring'
  | 'cantilever_spire'
  | 'celestial_astrolabe'
  | 'bridge'
  | 'viaduct_arch'
  | 'stair'
  | 'wooden_walkway'
  | 'ancient_gate'
  | 'tower'
  | 'steampunk_windmill'
  | 'watch_beacon'
  | 'rampart_wall'
  | 'ruined_colonnade'
  | 'courtyard'
  | 'mosaic_fountain'
  | 'market_stall'
  | 'canopy'
  | 'gazebo'
  | 'overgrown_shrine'
  | 'gothic_flying_buttress'
  | 'gothic_rose_facade'
  | 'tudor_gabled_house'
  | 'baroque_cupola'
  | 'chinese_dougong_hall'
  | 'chinese_paifang_gate'
  | 'chinese_pagoda_tier'
  | 'japanese_torii_gate'
  | 'japanese_tenshu_roof'
  | 'japanese_zen_garden'
  | 'nordic_stave_spire'
  | 'moorish_dome_court';
export type ToolType = CoreBrushType | 'erase';
export type EditorMode = 'terrain' | 'structure' | 'style';
export type EditorOperation =
  | 'select'
  | 'box_select'
  | 'place'
  | 'move'
  | 'rotate'
  | 'erase_block'
  | 'erase_face'
  | 'paint_style'
  | 'generate_cluster';
export type StructureCategory =
  | 'residential'
  | 'skeleton_frame'
  | 'floating_fantasy'
  | 'infrastructure'
  | 'defense_tower'
  | 'civic_plaza';
export type CellRotation = 0 | 90 | 180 | 270;
export type FaceOverrideMode = 'auto' | 'erased';
export type RoofStyle =
  | 'auto'
  | 'gable'
  | 'hipped'
  | 'stepped_gable'
  | 'spire'
  | 'flat_parapet'
  | 'east_asian_upturned'
  | 'dome';
export type MinecraftVersion = '1.21.4' | '1.21.1' | '1.20.4' | '1.19.4' | '1.18.2';
export const SUPPORTED_MC_VERSIONS: MinecraftVersion[] = [
  '1.21.4',
  '1.21.1',
  '1.20.4',
  '1.19.4',
  '1.18.2',
];
export type TerrainBrushType = 'raise' | 'lower' | 'smooth' | 'flatten' | 'paint_surface';
export type TerrainSurfaceType = 'grass' | 'dirt' | 'stone' | 'sand' | 'snow' | 'gravel';
export type Facing = 'north' | 'south' | 'east' | 'west';
export type SemanticFace = Facing | 'top' | 'bottom';
export type StylePaintScope = 'surface' | 'volume';

export interface BlockFaceState {
  mode: FaceOverrideMode;
  styleOverride?: StylePaintEntry;
}

export type BlockFacesMap = Partial<Record<SemanticFace, BlockFaceState>>;

export interface StructureCatalogItem {
  id: CoreBrushType | string;
  label: string;
  description: string;
  category: 'core' | 'extension' | StructureCategory;
}

export interface PlacementConstraints {
  requiresGround?: boolean;
  requiresSupportBelow?: boolean;
  requiresSideSupport?: boolean;
  requiresAirBelow?: boolean;
  minY?: number;
  maxY?: number;
  maxStackHeight?: number;
  forbiddenAdjacentTypes?: string[];
  forbiddenAdjacentCategories?: StructureCategory[];
  requiredAdjacentCategories?: StructureCategory[];
  loadBearing?: boolean;
  summaryZh: string;
}

export interface StructureDefinition {
  id: string;
  label: string;
  labelEn: string;
  description: string;
  category: StructureCategory;
  tags: string[];
  constraints: PlacementConstraints;
  generatorMode: 'procedural' | 'nbt_template';
  nbtBase64?: string;
  dimensions: [number, number, number];
  supportedVersions?: MinecraftVersion[];
}

export interface StructurePackBundle {
  formatVersion: '1.0';
  packId: string;
  packName: string;
  author?: string;
  minecraftVersion: MinecraftVersion;
  createdAt: number;
  structures: StructureDefinition[];
}
export type CameraNavMode = 'orbit' | 'fly';
export type CameraProjection = 'perspective' | 'orthographic';
export type ViewportShading = 'lit' | 'wireframe';
export type CameraViewPreset = 'iso' | 'top' | 'front' | 'right' | 'back' | 'left';
export type SeasonMode = 'spring' | 'summer' | 'autumn' | 'winter';
export type BakeStage = 'none' | 'draft' | 'quick' | 'refined';

export interface LayerVisibility {
  terrain: boolean;
  structures: boolean;
  elements: boolean;
}

export interface ViewportCursorInfo {
  wx: number;
  wy: number;
  wz: number;
  cx?: number;
  cy?: number;
  cz?: number;
  face?: SemanticFace;
  constraintError?: string;
}

export interface HistoryEntry {
  id: number;
  label: string;
  timestamp: number;
}

export interface StylePaintEntry {
  styleId: string;
  paletteId?: string;
}

export interface StyleBrushSettings {
  styleId: string;
  paletteId?: string;
  scope: StylePaintScope;
}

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
  season: SeasonMode;
  createdAt: number;
  updatedAt: number;
}

export interface BlockState {
  id: string; // e.g., 'minecraft:spruce_stairs'
  props?: Record<string, string>;
}

export interface VoxelGrid {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
  palette: BlockState[]; // index 0 is always minecraft:air
  data: Uint16Array; // flat index: (y * sizeZ + z) * sizeX + x
  foundationCells: Array<[number, number]>; // [x, z] coordinates at ground level
  cellOrigin?: Int16Array; // optional macro-cell / element tag per voxel
}

export type PorchRole = 'ground_porch' | 'upper_balcony' | 'skybridge';

export interface StairNode {
  cx: number;
  cy: number; // floor level the stair rests on (0 = ground climbing to 1)
  cz: number;
  facing: Facing; // direction the stair ascends toward (toward upper building/porch)
  targetWorldPos: [number, number, number];
}

export interface MacroGridAnalysis {
  buildings: MacroCell[];
  porches: MacroCell[];
  canopies: MacroCell[];
  stairs: MacroCell[];
  towers: MacroCell[];
  bridges: MacroCell[];
  courtyards: MacroCell[];
  marketStalls: MacroCell[];
  buildingLookup: Map<string, MacroCell>;
  porchLookup: Map<string, MacroCell>;
  allLookup: Map<string, MacroCell>;
  buildingComponents: MacroCell[][];
  porchRoles: Map<string, PorchRole>;
  validStairNodes: StairNode[];
}

export interface StylePaletteVariant {
  id: string;
  name: string;
  description: string;
  plinth: string;
  plinthAlt: string;
  pillar: string;
  beam: string;
  wallGround: string;
  wallUpper: string;
  wallAccent: string;
  roofStair: string;
  roofSlab: string;
  roofBlock: string;
  roofTrimStair?: string;
  porchPlank: string;
  porchSlab: string;
  fence: string;
  fenceGate: string;
  trapdoor: string;
  door: string;
  stairBlock: string;
  windowPane: string;
  awningA: string;
  awningB: string;
  steppedGable?: boolean;
  hippedRoof?: boolean;
}

export interface StylePack {
  id: string;
  displayName: string;
  tagline: string;
  description: string;
  placeholderBlock: string;
  defaultGridConfig: GridConfig;
  palettes: StylePaletteVariant[];
  synthesizeMacroCells(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    palette: StylePaletteVariant,
    builder: VoxelGridBuilderLike
  ): void;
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

/** Extension Seam: Stage 1 Structure Generator (style-agnostic architectural massing & layout). */
export interface StructureGenerator {
  id: string;
  generate(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    getGroundY: (cx: number, cz: number) => number
  ): ArchitectureBlueprint;
}

/** Extension Seam: Stage 2 Style Painter (paints a semantic ArchitectureBlueprint into concrete blocks). */
export interface StylePainter {
  id: string;
  paint(
    blueprint: ArchitectureBlueprint,
    styleId: string,
    paletteId: string | undefined,
    builder: VoxelGridBuilderLike,
    seed: number,
    styleOverrides?: Record<string, StylePaintEntry>,
    mcVersion?: MinecraftVersion
  ): void;
}

/** Extension Seam: Pluggable Architecture Solver (Procedural, WFC, or AI-assisted). */
export interface ArchitectureSolver {
  id: string;
  solve(doc: TownDocument, analysis: MacroGridAnalysis): VoxelGrid;
}

/** Extension Seam: Prompt-to-Town or generative layout plugin. */
export interface MacroLayoutGenerator {
  id: string;
  generate(input: {
    prompt: string;
    styleId: string;
    seed: number;
  }): Promise<{ cells?: MacroCell[]; elements?: SceneElement[] }> | { cells?: MacroCell[]; elements?: SceneElement[] };
}

/** Extension Seam: Exporter Context & Plugin (supports future Axiom .bp packs). */
export interface ExporterContext {
  grid: VoxelGrid;
  townName: string;
  styleId: string;
  minecraftVersion: MinecraftVersion;
  thumbnailPng?: Uint8Array;
  atlasData?: ProceduralAtlasData;
}

export interface ExporterPlugin {
  id: string;
  label: string;
  subtitle: string;
  extension: string;
  mimeType: string;
  export(ctx: ExporterContext): Uint8Array;
}

export interface ProceduralAtlasData {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  tileMap: Record<string, [number, number, number, number]>; // u0, v0, u1, v1
}

export interface QuadRecord {
  cx: number;
  cy: number;
  cz: number;
  nx: number;
  ny: number;
  nz: number;
  uvRect: [number, number, number, number]; // texel rect [x0, y0, w, h] inside presentationLight
}

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  bakeUvs: Float32Array;
  mcAo: Float32Array;
  faceShade: Float32Array;
  emission: Float32Array;
  voxelCenters: Float32Array;
  popWeights: Float32Array;
  indices: Uint32Array;
  quadCount: number;
  vertexCount: number;
  triangleCount: number;
  lightmapWidth: number;
  lightmapHeight: number;
  quadRecords: QuadRecord[];
}

export interface BakeResult {
  stage: Exclude<BakeStage, 'none'>;
  presentationLight: Uint8ClampedArray;
  lightmapWidth: number;
  lightmapHeight: number;
  groundLight: Uint8ClampedArray;
  groundWidth: number;
  groundHeight: number;
  groundBounds: [number, number, number, number]; // [minX, minZ, maxX, maxZ]
}
