/** Exterior stair cells. */
import { cellKey } from "@/engine/core/grid";
import { Facing } from "@/engine/core/types";
import { StructureGenContext } from "./context";
import { DIRS } from "@/engine/generators/semanticBlueprintBuilder";
import { buildSemanticStaircase } from "@/engine/generators/semanticParts";

export function generateStairCells(ctx: StructureGenContext): void {
  const { analysis, bp, cellSizeXZ, strideXZ, strideY, allLookup, getColumnBaseY } = ctx;
  // 5. Exterior Stair cells
  for (const stair of analysis.stairs) {
    const baseY = getColumnBaseY(stair.cx, stair.cz);
    let facing: Facing = stair.facing ?? "north";
    if (!stair.facing) {
      for (const { facing: f, dx, dz } of DIRS) {
        if (allLookup.has(cellKey(stair.cx + dx, stair.cy + 1, stair.cz + dz))) {
          facing = f;
          break;
        }
      }
    }
    buildSemanticStaircase(
      bp,
      stair.cx,
      stair.cy,
      stair.cz,
      baseY,
      cellSizeXZ,
      strideXZ,
      strideY,
      facing
    );
  }
}
