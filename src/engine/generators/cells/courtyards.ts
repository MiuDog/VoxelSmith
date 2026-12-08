/** Courtyard cells: paved plaza with low parapet walls & central planter. */
import { isFaceErased } from "@/engine/core/faceResolver";
import { cellKey } from "@/engine/core/grid";
import { StructureGenContext } from "./context";
import { DIRS } from "@/engine/generators/semanticBlueprintBuilder";

export function generateCourtyardCells(ctx: StructureGenContext): void {
  const { analysis, bp, cellSizeXZ, strideXZ, strideY, allLookup, getColumnBaseY } = ctx;
  // 8. Courtyard cells (Short #2, #5: paved plaza with low parapet walls & central planter)
  for (const cyCell of analysis.courtyards) {
    const ck = cellKey(cyCell.cx, cyCell.cy, cyCell.cz);
    const baseY = getColumnBaseY(cyCell.cx, cyCell.cz);
    const x0 = cyCell.cx * strideXZ;
    const x1 = x0 + cellSizeXZ - 1;
    const z0 = cyCell.cz * strideXZ;
    const z1 = z0 + cellSizeXZ - 1;
    const y0 = baseY + cyCell.cy * strideY;

    if (!isFaceErased(cyCell, undefined, "bottom")) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          bp.set(x, y0, z, (x + z) % 2 === 0 ? "foundation" : "foundation_alt", undefined, undefined, ck, "bottom");
        }
      }
    }

    for (const { facing, dx, dz } of DIRS) {
      const n = allLookup.get(cellKey(cyCell.cx + dx, cyCell.cy, cyCell.cz + dz));
      if (n || isFaceErased(cyCell, n, facing)) continue;
      const isZ = dz !== 0;
      const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
      const u0 = isZ ? x0 : z0;
      const u1 = isZ ? x1 : z1;
      const mid = Math.floor((u0 + u1) / 2);
      for (let u = u0; u <= u1; u++) {
        if (Math.abs(u - mid) <= 1) continue;
        bp.set(isZ ? u : fixed, y0 + 1, isZ ? fixed : u, "wall_parapet", undefined, undefined, ck, facing);
      }
    }
    bp.set(x0 + 3, y0 + 1, z0 + 3, "prop_flower", undefined, undefined, ck, "bottom");
    bp.set(x0 + 1, y0 + 1, z0 + 1, "light", { hanging: "false" }, undefined, ck, "bottom");
  }
}
