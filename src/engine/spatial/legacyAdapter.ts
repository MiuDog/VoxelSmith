/**
 * Converts legacy `TownDocument.cells` (MacroCell records keyed "cx,cy,cz") into the
 * spatial model. Used by the project-file v1 → v2 migration.
 */
import type { MacroCell } from "@/engine/core/types";
import { SpatialModel } from "./spatialModel";
import type { QuarterTurn } from "./types";

const FACING_TO_TURN: Record<string, QuarterTurn> = { south: 0, east: 1, north: 2, west: 3 };

export interface LegacyConversion {
  model: SpatialModel;
  /** Legacy cell types that had no mapping and were dropped. */
  unmapped: string[];
  /** Erased faces in the old file. Only cell-center parameters are kept, so these are dropped. */
  droppedErasedFaces: number;
}

export function spatialFromLegacyCells(
  cells: Record<string, MacroCell>,
  opts: { ruleSetId: string; defaultStyle: string; typeMap: Record<string, string> }
): LegacyConversion {
  const model = new SpatialModel({ ruleSetId: opts.ruleSetId, defaultStyle: opts.defaultStyle });
  const unmapped = new Set<string>();
  let droppedErasedFaces = 0;
  for (const cell of Object.values(cells)) {
    const structure = opts.typeMap[cell.type];
    if (!structure) {
      unmapped.add(cell.type);
      continue;
    }
    const c = { cx: cell.cx, cy: cell.cy, cz: cell.cz };
    const rotation = cell.facing ? FACING_TO_TURN[cell.facing] : cell.rotation ? (((cell.rotation / 90) & 3) as QuarterTurn) : 0;
    model.setCell(c, {
      structure,
      rotation,
      variant: cell.variantSeed,
      ...(cell.styleOverride ? { style: cell.styleOverride.styleId } : {}),
    });
    for (const state of Object.values(cell.faces ?? {})) if (state?.mode === "erased") droppedErasedFaces++;
  }
  model.takeDirty();
  return { model, unmapped: [...unmapped].sort(), droppedErasedFaces };
}
