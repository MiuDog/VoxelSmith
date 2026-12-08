import {
  MacroGridAnalysis,
  StylePack,
  StylePaletteVariant,
  TownDocument,
  VoxelGridBuilderLike,
} from "@/engine/types";
import { medievalStylePack } from "@/engine/styles/medieval/medievalStyle";

export const RUSTIC_PALETTES: StylePaletteVariant[] = [
  {
    id: "autumn-cottage",
    name: "Autumn Cottage",
    description: "Warm oak planks, cobblestone trim, terracotta brick roofs & cozy shutters.",
    plinth: "minecraft:cobblestone",
    plinthAlt: "minecraft:mossy_stone_bricks",
    pillar: "minecraft:oak_log",
    beam: "minecraft:spruce_log",
    wallGround: "minecraft:cobblestone",
    wallUpper: "minecraft:oak_planks",
    wallAccent: "minecraft:stripped_oak_log",
    roofStair: "minecraft:brick_stairs",
    roofSlab: "minecraft:brick_slab",
    roofBlock: "minecraft:bricks",
    roofTrimStair: "minecraft:spruce_stairs",
    porchPlank: "minecraft:oak_planks",
    porchSlab: "minecraft:oak_slab",
    fence: "minecraft:oak_fence",
    fenceGate: "minecraft:oak_fence_gate",
    trapdoor: "minecraft:oak_trapdoor",
    door: "minecraft:oak_door",
    stairBlock: "minecraft:spruce_stairs",
    windowPane: "minecraft:glass_pane",
    awningA: "minecraft:orange_wool",
    awningB: "minecraft:white_wool",
  },
  {
    id: "slate-hearth",
    name: "Slate Hearth",
    description: "Steep deepslate tile roofs, stripped spruce timbering, and warm calcite plaster.",
    plinth: "minecraft:stone_bricks",
    plinthAlt: "minecraft:cobblestone",
    pillar: "minecraft:stripped_spruce_log",
    beam: "minecraft:spruce_log",
    wallGround: "minecraft:stone_bricks",
    wallUpper: "minecraft:calcite",
    wallAccent: "minecraft:white_concrete",
    roofStair: "minecraft:deepslate_tile_stairs",
    roofSlab: "minecraft:deepslate_tile_slab",
    roofBlock: "minecraft:deepslate_tiles",
    roofTrimStair: "minecraft:dark_oak_stairs",
    porchPlank: "minecraft:spruce_planks",
    porchSlab: "minecraft:spruce_slab",
    fence: "minecraft:spruce_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:spruce_trapdoor",
    door: "minecraft:spruce_door",
    stairBlock: "minecraft:spruce_stairs",
    windowPane: "minecraft:glass_pane",
    awningA: "minecraft:red_wool",
    awningB: "minecraft:white_wool",
  },
];

export const rusticStylePack: StylePack = {
  id: "rustic",
  displayName: "Rustic Cottage",
  tagline: "Cozy forest cottages, brick & slate roofs, flower boxes & seasonal warmth",
  description:
    "Warm timber plank cottages with cobblestone bases, flower-filled windowsills, brick or deepslate roofs, and timber porches.",
  placeholderBlock: "minecraft:oak_planks",
  defaultGridConfig: { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
  palettes: RUSTIC_PALETTES,
  synthesizeMacroCells(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    palette: StylePaletteVariant,
    builder: VoxelGridBuilderLike
  ): void {
    medievalStylePack.synthesizeMacroCells(doc, analysis, palette, builder);
  },
};
