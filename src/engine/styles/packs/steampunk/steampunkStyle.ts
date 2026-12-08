import { MacroGridAnalysis, StylePack, StylePaletteVariant, TownDocument, VoxelGridBuilderLike } from "@/engine/core/types";
import { medievalStylePack } from "@/engine/styles/packs/medieval/medievalStyle";

export const STEAMPUNK_PALETTES: StylePaletteVariant[] = [
  {
    id: "oxidized-copper",
    name: "氧化銅與深色橡木",
    description: "氧化銅綠屋頂、深色原木齒輪骨架、米白帆布與深板岩底座。",
    plinth: "minecraft:deepslate_bricks",
    plinthAlt: "minecraft:cobblestone",
    pillar: "minecraft:dark_oak_log",
    beam: "minecraft:stripped_dark_oak_wood",
    wallGround: "minecraft:stone_bricks",
    wallUpper: "minecraft:oak_planks",
    wallAccent: "minecraft:smooth_stone",
    roofStair: "minecraft:oxidized_cut_copper_stairs",
    roofSlab: "minecraft:oxidized_cut_copper_slab",
    roofBlock: "minecraft:oxidized_copper",
    roofTrimStair: "minecraft:dark_oak_stairs",
    porchPlank: "minecraft:spruce_planks",
    porchSlab: "minecraft:spruce_slab",
    fence: "minecraft:dark_oak_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:dark_oak_trapdoor",
    door: "minecraft:dark_oak_door",
    stairBlock: "minecraft:dark_oak_stairs",
    windowPane: "minecraft:yellow_stained_glass_pane",
    awningA: "minecraft:white_wool",
    awningB: "minecraft:orange_wool",
    steppedGable: false,
  },
  {
    id: "brass-foundry",
    name: "黃銅鑄造廠",
    description: "未氧化銅磚與紅磚煙囪、溫暖雲杉木梁、工業格柵窗。",
    plinth: "minecraft:deepslate_tiles",
    plinthAlt: "minecraft:bricks",
    pillar: "minecraft:spruce_log",
    beam: "minecraft:dark_oak_log",
    wallGround: "minecraft:bricks",
    wallUpper: "minecraft:spruce_planks",
    wallAccent: "minecraft:copper_block",
    roofStair: "minecraft:cut_copper_stairs",
    roofSlab: "minecraft:cut_copper_slab",
    roofBlock: "minecraft:cut_copper",
    roofTrimStair: "minecraft:deepslate_brick_stairs",
    porchPlank: "minecraft:oak_planks",
    porchSlab: "minecraft:oak_slab",
    fence: "minecraft:spruce_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:spruce_trapdoor",
    door: "minecraft:spruce_door",
    stairBlock: "minecraft:spruce_stairs",
    windowPane: "minecraft:orange_stained_glass_pane",
    awningA: "minecraft:white_wool",
    awningB: "minecraft:red_wool",
  },
];

export const steampunkStylePack: StylePack = {
  id: "steampunk",
  displayName: "蒸氣龐克",
  tagline: "氧化銅綠屋頂、外露木質齒輪骨架與米白帆布風車",
  description:
    "靈感來自 Pinterest 蒸氣龐克風車塔與空島機械，結合氧化銅綠、深色橡木骨架與暖光玻璃。",
  placeholderBlock: "minecraft:oxidized_copper",
  defaultGridConfig: { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
  palettes: STEAMPUNK_PALETTES,
  synthesizeMacroCells(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    palette: StylePaletteVariant,
    builder: VoxelGridBuilderLike
  ): void {
    medievalStylePack.synthesizeMacroCells(doc, analysis, palette, builder);
  },
};
