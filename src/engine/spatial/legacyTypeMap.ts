/**
 * Maps legacy (pre-spatial) structure types onto the draft archetypes. Types with no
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
  tower: "tower",
  watch_beacon: "tower",
  steampunk_windmill: "tower",
  nordic_stave_spire: "tower",
  chinese_pagoda_tier: "tower",
  cantilever_spire: "tower",
  baroque_cupola: "tower",
  japanese_tenshu_roof: "tower",
  // decks
  porch: "porch",
  bridge: "walkway",
  viaduct_arch: "walkway",
  wooden_walkway: "walkway",
  stair: "stair",
  courtyard: "courtyard",
  mosaic_fountain: "courtyard",
  japanese_zen_garden: "courtyard",
  overgrown_shrine: "courtyard",
  // open frames
  canopy: "canopy",
  market_stall: "canopy",
  gazebo: "canopy",
  ruined_colonnade: "colonnade",
  timber_frame: "colonnade",
  steel_truss: "colonnade",
  scaffolding_rig: "colonnade",
  rib_vault_frame: "colonnade",
  gothic_flying_buttress: "colonnade",
  ancient_gate: "colonnade",
  chinese_paifang_gate: "colonnade",
  japanese_torii_gate: "colonnade",
};
