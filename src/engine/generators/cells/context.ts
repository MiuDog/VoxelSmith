/** Shared state handed to every per-cell-type generation pass. */
import { SeededRng } from "@/engine/core/rng";
import { MacroCell, MacroGridAnalysis, TownDocument } from "@/engine/core/types";
import { SemanticBlueprintBuilder } from "@/engine/generators/semanticBlueprintBuilder";

export interface StructureGenContext {
  doc: TownDocument;
  analysis: MacroGridAnalysis;
  bp: SemanticBlueprintBuilder;
  rng: SeededRng;
  cellSizeXZ: number;
  storyHeight: number;
  strideXZ: number;
  strideY: number;
  buildingLookup: Map<string, MacroCell>;
  porchLookup: Map<string, MacroCell>;
  allLookup: Map<string, MacroCell>;
  porchRoles: MacroGridAnalysis["porchRoles"];
  cellBaseY: Record<string, number>;
  getColumnBaseY: (cx: number, cz: number) => number;
}
