/** Derived macro-grid analysis (adjacency, porch roles, stair nodes). */
import type { MacroCell } from "./document";
import type { Facing } from "./primitives";

export type PorchRole = 'ground_porch' | 'upper_balcony' | 'skybridge';

export interface StairNode {
  cx: number;
  cy: number; // floor level the stair rests on (0 = ground climbing to 1)
  cz: number;
  facing: Facing; // direction the stair ascends toward (toward upper building/porch)
  targetWorldPos: [number, number, number];
}

export interface MacroGridAnalysis {
  buildings: MacroCell[];
  porches: MacroCell[];
  canopies: MacroCell[];
  stairs: MacroCell[];
  towers: MacroCell[];
  bridges: MacroCell[];
  courtyards: MacroCell[];
  marketStalls: MacroCell[];
  buildingLookup: Map<string, MacroCell>;
  porchLookup: Map<string, MacroCell>;
  allLookup: Map<string, MacroCell>;
  buildingComponents: MacroCell[][];
  porchRoles: Map<string, PorchRole>;
  validStairNodes: StairNode[];
}
