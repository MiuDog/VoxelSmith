/** Style packs and palette variants. */
import type { MacroGridAnalysis } from "./analysis";
import type { GridConfig, TownDocument } from "./document";
import type { VoxelGridBuilderLike } from "./voxel";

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
