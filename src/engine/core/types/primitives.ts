/** Primitive enums and value types shared by every engine module. */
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

export type Facing = 'north' | 'south' | 'east' | 'west';

export type SemanticFace = Facing | 'top' | 'bottom';

export type StylePaintScope = 'surface' | 'volume';

export type SeasonMode = 'spring' | 'summer' | 'autumn' | 'winter';

export interface BlockState {
  id: string; // e.g., 'minecraft:spruce_stairs'
  props?: Record<string, string>;
}
