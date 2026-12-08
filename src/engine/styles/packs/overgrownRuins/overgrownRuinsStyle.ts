import { MacroGridAnalysis, StylePack, StylePaletteVariant, TownDocument, VoxelGridBuilderLike } from "@/engine/core/types";
import { medievalStylePack } from "@/engine/styles/packs/medieval/medievalStyle";

export const OVERGROWN_RUINS_PALETTES: StylePaletteVariant[] = [
  {
    id: "mossy-sanctuary",
    name: "青苔神殿遺跡",
    description: "長滿青苔的石磚、裂紋石柱、風化橡木與垂墜綠意。",
    plinth: "minecraft:mossy_cobblestone",
    plinthAlt: "minecraft:mossy_stone_bricks",
    pillar: "minecraft:mossy_stone_bricks",
    beam: "minecraft:oak_log",
    wallGround: "minecraft:mossy_stone_bricks",
    wallUpper: "minecraft:cracked_stone_bricks",
    wallAccent: "minecraft:stone_bricks",
    roofStair: "minecraft:mossy_stone_brick_stairs",
    roofSlab: "minecraft:mossy_stone_brick_slab",
    roofBlock: "minecraft:moss_block",
    roofTrimStair: "minecraft:cobblestone_stairs",
    porchPlank: "minecraft:oak_planks",
    porchSlab: "minecraft:oak_slab",
    fence: "minecraft:oak_fence",
    fenceGate: "minecraft:oak_fence_gate",
    trapdoor: "minecraft:oak_trapdoor",
    door: "minecraft:oak_door",
    stairBlock: "minecraft:mossy_stone_brick_stairs",
    windowPane: "minecraft:green_stained_glass_pane",
    awningA: "minecraft:moss_block",
    awningB: "minecraft:white_wool",
    hippedRoof: true,
  },
  {
    id: "terracotta-viaduct",
    name: "陶瓦古橋遺跡",
    description: "砂岩與陶土橘瓦頂搭配苔石基座，重現淹沒與懸崖古蹟。",
    plinth: "minecraft:mossy_cobblestone",
    plinthAlt: "minecraft:stone_bricks",
    pillar: "minecraft:stone_bricks",
    beam: "minecraft:spruce_log",
    wallGround: "minecraft:smooth_sandstone",
    wallUpper: "minecraft:terracotta",
    wallAccent: "minecraft:mossy_stone_bricks",
    roofStair: "minecraft:brick_stairs",
    roofSlab: "minecraft:brick_slab",
    roofBlock: "minecraft:terracotta",
    roofTrimStair: "minecraft:sandstone_stairs",
    porchPlank: "minecraft:spruce_planks",
    porchSlab: "minecraft:spruce_slab",
    fence: "minecraft:spruce_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:spruce_trapdoor",
    door: "minecraft:spruce_door",
    stairBlock: "minecraft:stone_brick_stairs",
    windowPane: "minecraft:cyan_stained_glass_pane",
    awningA: "minecraft:orange_wool",
    awningB: "minecraft:white_wool",
  },
];

export const overgrownRuinsStylePack: StylePack = {
  id: "overgrown_ruins",
  displayName: "苔蘚遺跡",
  tagline: "被森林與青苔吞沒的高架拱橋、神廟與馬賽克噴泉",
  description:
    "參考 Pinterest 廢墟高架橋、馬賽克噴泉與叢林神殿，以苔石、裂紋石磚與自然苔蘚營造時光感。",
  placeholderBlock: "minecraft:mossy_stone_bricks",
  defaultGridConfig: { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
  palettes: OVERGROWN_RUINS_PALETTES,
  synthesizeMacroCells(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    palette: StylePaletteVariant,
    builder: VoxelGridBuilderLike
  ): void {
    medievalStylePack.synthesizeMacroCells(doc, analysis, palette, builder);
  },
};
