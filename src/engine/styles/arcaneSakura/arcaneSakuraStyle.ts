import {
  MacroGridAnalysis,
  StylePack,
  StylePaletteVariant,
  TownDocument,
  VoxelGridBuilderLike,
} from "@/engine/types";
import { medievalStylePack } from "@/engine/styles/medieval/medievalStyle";

export const ARCANE_SAKURA_PALETTES: StylePaletteVariant[] = [
  {
    id: "obsidian-sakura",
    name: "暗木幽櫻",
    description: "深色木構與黑曜石調基座襯托發光粉櫻與紫紅能量光。",
    plinth: "minecraft:deepslate_bricks",
    plinthAlt: "minecraft:deepslate_tiles",
    pillar: "minecraft:dark_oak_log",
    beam: "minecraft:dark_oak_wood",
    wallGround: "minecraft:deepslate_bricks",
    wallUpper: "minecraft:dark_oak_planks",
    wallAccent: "minecraft:amethyst_block",
    roofStair: "minecraft:deepslate_tile_stairs",
    roofSlab: "minecraft:deepslate_tile_slab",
    roofBlock: "minecraft:deepslate_tiles",
    roofTrimStair: "minecraft:crimson_stairs",
    porchPlank: "minecraft:dark_oak_planks",
    porchSlab: "minecraft:dark_oak_slab",
    fence: "minecraft:dark_oak_fence",
    fenceGate: "minecraft:dark_oak_fence_gate",
    trapdoor: "minecraft:dark_oak_trapdoor",
    door: "minecraft:dark_oak_door",
    stairBlock: "minecraft:deepslate_tile_stairs",
    windowPane: "minecraft:pink_stained_glass_pane",
    awningA: "minecraft:pink_wool",
    awningB: "minecraft:magenta_wool",
    hippedRoof: true,
  },
  {
    id: "jelly-neon",
    name: "霓虹水母夜境",
    description: "青藍海燈與紫紅魔導光束，適合懸空浮島與傳送門。",
    plinth: "minecraft:deepslate_tiles",
    plinthAlt: "minecraft:polished_deepslate",
    pillar: "minecraft:dark_oak_log",
    beam: "minecraft:warped_stem",
    wallGround: "minecraft:polished_deepslate",
    wallUpper: "minecraft:warped_planks",
    wallAccent: "minecraft:sea_lantern",
    roofStair: "minecraft:warped_stairs",
    roofSlab: "minecraft:warped_slab",
    roofBlock: "minecraft:warped_planks",
    roofTrimStair: "minecraft:deepslate_brick_stairs",
    porchPlank: "minecraft:warped_planks",
    porchSlab: "minecraft:warped_slab",
    fence: "minecraft:warped_fence",
    fenceGate: "minecraft:warped_fence_gate",
    trapdoor: "minecraft:warped_trapdoor",
    door: "minecraft:warped_door",
    stairBlock: "minecraft:warped_stairs",
    windowPane: "minecraft:cyan_stained_glass_pane",
    awningA: "minecraft:cyan_wool",
    awningB: "minecraft:purple_wool",
  },
];

export const arcaneSakuraStylePack: StylePack = {
  id: "arcane_sakura",
  displayName: "幽冥櫻庭",
  tagline: "暗黑木構涼亭、發光粉紅櫻花與霓虹浮燈配色",
  description:
    "靈感來自 Pinterest 東方暗黑涼亭、發光櫻花樹與水母霓虹氣球，以深色石木襯托高飽和發光體。",
  placeholderBlock: "minecraft:deepslate_bricks",
  defaultGridConfig: { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
  palettes: ARCANE_SAKURA_PALETTES,
  synthesizeMacroCells(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    palette: StylePaletteVariant,
    builder: VoxelGridBuilderLike
  ): void {
    medievalStylePack.synthesizeMacroCells(doc, analysis, palette, builder);
  },
};
