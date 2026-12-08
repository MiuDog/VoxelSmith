/** Extension seams: pluggable generators, painters, solvers, layout generators and exporters. */
import type { MacroGridAnalysis } from "./analysis";
import type { MacroCell, SceneElement, StylePaintEntry, TownDocument } from "./document";
import type { MinecraftVersion } from "./primitives";
import type { ProceduralAtlasData } from "./render";
import type { ArchitectureBlueprint, VoxelGrid, VoxelGridBuilderLike } from "./voxel";

/** Extension Seam: Stage 1 Structure Generator (style-agnostic architectural massing & layout). */
export interface StructureGenerator {
  id: string;
  generate(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    getGroundY: (cx: number, cz: number) => number
  ): ArchitectureBlueprint;
}

/** Extension Seam: Stage 2 Style Painter (paints a semantic ArchitectureBlueprint into concrete blocks). */
export interface StylePainter {
  id: string;
  paint(
    blueprint: ArchitectureBlueprint,
    styleId: string,
    paletteId: string | undefined,
    builder: VoxelGridBuilderLike,
    seed: number,
    styleOverrides?: Record<string, StylePaintEntry>,
    mcVersion?: MinecraftVersion
  ): void;
}

/** Extension Seam: Pluggable Architecture Solver (Procedural, WFC, or AI-assisted). */
export interface ArchitectureSolver {
  id: string;
  solve(doc: TownDocument, analysis: MacroGridAnalysis): VoxelGrid;
}

/** Extension Seam: Prompt-to-Town or generative layout plugin. */
export interface MacroLayoutGenerator {
  id: string;
  generate(input: {
    prompt: string;
    styleId: string;
    seed: number;
  }): Promise<{ cells?: MacroCell[]; elements?: SceneElement[] }> | { cells?: MacroCell[]; elements?: SceneElement[] };
}

/** Extension Seam: Exporter Context & Plugin (supports future Axiom .bp packs). */
export interface ExporterContext {
  grid: VoxelGrid;
  townName: string;
  styleId: string;
  minecraftVersion: MinecraftVersion;
  thumbnailPng?: Uint8Array;
  atlasData?: ProceduralAtlasData;
}

export interface ExporterPlugin {
  id: string;
  label: string;
  subtitle: string;
  extension: string;
  mimeType: string;
  export(ctx: ExporterContext): Uint8Array;
}
