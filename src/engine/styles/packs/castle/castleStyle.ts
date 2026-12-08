import { MacroGridAnalysis, StylePack, StylePaletteVariant, TownDocument, VoxelGridBuilderLike } from "@/engine/core/types";
import { medievalStylePack } from "@/engine/styles/packs/medieval/medievalStyle";

export const CASTLE_PALETTES: StylePaletteVariant[] = [
  {
    id: "mossy-fortress",
    name: "Mossy Fortress",
    description: "Mossy stone brick battlements, deepslate spires, dark oak gates & crimson banners.",
    plinth: "minecraft:mossy_stone_bricks",
    plinthAlt: "minecraft:cracked_stone_bricks",
    pillar: "minecraft:stone_bricks",
    beam: "minecraft:deepslate_bricks",
    wallGround: "minecraft:mossy_stone_bricks",
    wallUpper: "minecraft:stone_bricks",
    wallAccent: "minecraft:cracked_stone_bricks",
    roofStair: "minecraft:deepslate_tile_stairs",
    roofSlab: "minecraft:deepslate_tile_slab",
    roofBlock: "minecraft:deepslate_tiles",
    roofTrimStair: "minecraft:stone_brick_stairs",
    porchPlank: "minecraft:dark_oak_planks",
    porchSlab: "minecraft:dark_oak_slab",
    fence: "minecraft:dark_oak_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:dark_oak_trapdoor",
    door: "minecraft:dark_oak_door",
    stairBlock: "minecraft:stone_brick_stairs",
    windowPane: "minecraft:brown_stained_glass_pane",
    awningA: "minecraft:red_wool",
    awningB: "minecraft:white_wool",
    steppedGable: true,
  },
  {
    id: "tuff-citadel",
    name: "Tuff Citadel",
    description: "1.21.1+ Tuff Brick keeps with deepslate roofs and royal blue banners.",
    plinth: "minecraft:tuff_bricks",
    plinthAlt: "minecraft:deepslate_bricks",
    pillar: "minecraft:deepslate_bricks",
    beam: "minecraft:tuff_bricks",
    wallGround: "minecraft:tuff_bricks",
    wallUpper: "minecraft:stone_bricks",
    wallAccent: "minecraft:andesite",
    roofStair: "minecraft:deepslate_brick_stairs",
    roofSlab: "minecraft:deepslate_brick_slab",
    roofBlock: "minecraft:deepslate_bricks",
    roofTrimStair: "minecraft:tuff_brick_stairs",
    porchPlank: "minecraft:spruce_planks",
    porchSlab: "minecraft:spruce_slab",
    fence: "minecraft:spruce_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:spruce_trapdoor",
    door: "minecraft:dark_oak_door",
    stairBlock: "minecraft:tuff_brick_stairs",
    windowPane: "minecraft:glass_pane",
    awningA: "minecraft:blue_wool",
    awningB: "minecraft:white_wool",
    steppedGable: true,
  },
];

export const castleStylePack: StylePack = {
  id: "castle",
  displayName: "Castle Keep",
  tagline: "Mossy stone towers, crenellated battlements, spires & fortress banners",
  description:
    "Heavy fortified masonry with mossy & cracked stone bricks, steep deepslate spires, stepped parapets, and heraldic banners.",
  placeholderBlock: "minecraft:mossy_stone_bricks",
  defaultGridConfig: { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
  palettes: CASTLE_PALETTES,
  synthesizeMacroCells(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    palette: StylePaletteVariant,
    builder: VoxelGridBuilderLike
  ): void {
    medievalStylePack.synthesizeMacroCells(doc, analysis, palette, builder);
  },
};
