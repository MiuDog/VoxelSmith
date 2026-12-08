/**
 * Maps legacy (pre-spatial) structure types onto the three core archetypes (building, porch, canopy) and the hidden stair. Types with no
 * honest equivalent (floating or purely decorative pieces) are left out and dropped,
 * with a warning, when an old project is converted.
 */
export const LEGACY_TYPE_MAP: Record<string, string> = {
  // enclosed volumes
  building: "building",
  cliff_house: "building",
  courtyard_pavilion: "building",
  atelier_loft: "building",
  tudor_gabled_house: "building",
  chinese_dougong_hall: "building",
  moorish_dome_court: "building",
  rampart_wall: "building",
  tower: "building",
  watch_beacon: "building",
  steampunk_windmill: "building",
  nordic_stave_spire: "building",
  chinese_pagoda_tier: "building",
  cantilever_spire: "building",
  baroque_cupola: "building",
  japanese_tenshu_roof: "building",
  // decks
  porch: "porch",
  bridge: "porch",
  viaduct_arch: "porch",
  wooden_walkway: "porch",
  stair: "stair",
  courtyard: "porch",
  mosaic_fountain: "porch",
  japanese_zen_garden: "porch",
  overgrown_shrine: "porch",
  // open frames
  canopy: "canopy",
  market_stall: "canopy",
  gazebo: "canopy",
  ruined_colonnade: "canopy",
  timber_frame: "canopy",
  steel_truss: "canopy",
  scaffolding_rig: "canopy",
  rib_vault_frame: "canopy",
  gothic_flying_buttress: "canopy",
  ancient_gate: "canopy",
  chinese_paifang_gate: "canopy",
  japanese_torii_gate: "canopy",
};
