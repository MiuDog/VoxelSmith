import { resolveBlockForVersion } from "@/engine/blocks/blockRegistry";
import { getPaletteForStyle } from "@/engine/styles/styleRegistry";
import {
  ArchitectureBlueprint,
  MinecraftVersion,
  SemanticRole,
  StylePaintEntry,
  StylePainter,
  StylePaletteVariant,
  VoxelGridBuilderLike,
} from "@/engine/types";

export const NEUTRAL_WHITEBOX_PALETTE: StylePaletteVariant = {
  id: "whitebox",
  name: "White-Box",
  description: "Neutral gray-and-white architectural massing model.",
  plinth: "minecraft:gray_concrete",
  plinthAlt: "minecraft:stone",
  pillar: "minecraft:smooth_stone",
  beam: "minecraft:light_gray_concrete",
  wallGround: "minecraft:light_gray_concrete",
  wallUpper: "minecraft:white_concrete",
  wallAccent: "minecraft:calcite",
  roofStair: "minecraft:stone_stairs",
  roofSlab: "minecraft:smooth_stone_slab",
  roofBlock: "minecraft:smooth_stone",
  roofTrimStair: "minecraft:stone_brick_stairs",
  porchPlank: "minecraft:smooth_stone",
  porchSlab: "minecraft:smooth_stone_slab",
  fence: "minecraft:birch_fence",
  fenceGate: "minecraft:birch_fence_gate",
  trapdoor: "minecraft:birch_trapdoor",
  door: "minecraft:birch_door",
  stairBlock: "minecraft:stone_stairs",
  windowPane: "minecraft:glass_pane",
  awningA: "minecraft:white_wool",
  awningB: "minecraft:light_gray_wool",
};

function mapSemanticRoleToBlock(
  role: SemanticRole,
  palette: StylePaletteVariant,
  styleId: string
): string | null {
  const isWhitebox = styleId === "none";
  const isDesert = styleId === "desert";

  switch (role) {
    case "foundation":
      return palette.plinth;
    case "foundation_alt":
      return palette.plinthAlt;
    case "pillar":
      return palette.pillar;
    case "beam":
      return palette.beam;
    case "wall_ground":
      return palette.wallGround;
    case "wall_upper":
      return palette.wallUpper;
    case "wall_accent":
      return palette.wallAccent;
    case "floor":
      return palette.porchPlank;
    case "floor_slab":
      return palette.porchSlab;
    case "roof_slope":
      return palette.roofStair;
    case "roof_slab":
      return palette.roofSlab;
    case "roof_block":
      return palette.roofBlock;
    case "roof_trim":
      return palette.roofTrimStair ?? palette.roofStair;
    case "roof_chimney":
      return palette.plinth;
    case "roof_chimney_cap":
      return isWhitebox
        ? "minecraft:smooth_stone_slab"
        : isDesert
        ? "minecraft:sandstone_wall"
        : "minecraft:stone_brick_wall";
    case "fence":
      return palette.fence;
    case "fence_gate":
      return palette.fenceGate;
    case "wall_parapet":
      return isDesert ? "minecraft:sandstone_wall" : palette.fence;
    case "door":
      return palette.door;
    case "window":
      return palette.windowPane;
    case "shutter":
      return palette.trapdoor;
    case "stair":
      return palette.stairBlock;
    case "awning_a":
      return palette.awningA;
    case "awning_b":
      return palette.awningB;
    case "light":
      return "minecraft:lantern";
    case "prop_barrel":
      return isWhitebox ? "minecraft:smooth_stone" : "minecraft:barrel";
    case "prop_pot":
      return isWhitebox ? "minecraft:flower_pot" : "minecraft:decorated_pot";
    case "prop_flower":
      if (isWhitebox) return null;
      return isDesert ? "minecraft:decorated_pot" : "minecraft:potted_poppy";
    case "foliage":
      if (isWhitebox) return null;
      return isDesert ? null : "minecraft:oak_leaves";
  }
}

export const defaultStylePainter: StylePainter = {
  id: "voxelsmith-style-painter-v1",
  paint(
    blueprint: ArchitectureBlueprint,
    styleId: string,
    paletteId: string | undefined,
    builder: VoxelGridBuilderLike,
    _seed: number,
    styleOverrides?: Record<string, StylePaintEntry>,
    mcVersion: MinecraftVersion = "1.21.4"
  ): void {
    const paletteCache = new Map<string, StylePaletteVariant>();
    const resolvePalette = (sid: string, pid?: string): StylePaletteVariant => {
      if (sid === "none") return NEUTRAL_WHITEBOX_PALETTE;
      const cacheKey = `${sid}:${pid ?? ""}`;
      let pal = paletteCache.get(cacheKey);
      if (!pal) {
        pal = getPaletteForStyle(sid, pid);
        paletteCache.set(cacheKey, pal);
      }
      return pal;
    };

    for (const v of blueprint.voxels) {
      let effectiveStyleId = styleId;
      let effectivePaletteId = paletteId;

      if (styleOverrides && v.cellKey) {
        const faceOverride = v.face
          ? styleOverrides[`face:${v.cellKey}:${v.face}`]
          : undefined;
        const cellOverride = styleOverrides[`cell:${v.cellKey}`];
        const chosen = faceOverride ?? cellOverride;
        if (chosen) {
          effectiveStyleId = chosen.styleId;
          effectivePaletteId = chosen.paletteId;
        }
      }

      const palette = resolvePalette(effectiveStyleId, effectivePaletteId);
      const rawBlockId = mapSemanticRoleToBlock(v.role, palette, effectiveStyleId);
      if (!rawBlockId) continue;
      const blockId = resolveBlockForVersion(rawBlockId, mcVersion);
      builder.set(v.x, v.y, v.z, blockId, v.props);
    }
  },
};

let activeStylePainter: StylePainter = defaultStylePainter;

export function setStylePainter(painter: StylePainter): void {
  activeStylePainter = painter;
}

export function getStylePainter(): StylePainter {
  return activeStylePainter;
}
