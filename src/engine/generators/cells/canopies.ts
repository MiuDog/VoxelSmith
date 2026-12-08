/** Canopy cells. */
import { isFaceErased } from "@/engine/core/faceResolver";
import { cellKey } from "@/engine/core/grid";
import { Facing } from "@/engine/core/types";
import { StructureGenContext } from "./context";
import { DIRS } from "@/engine/generators/semanticBlueprintBuilder";

export function generateCanopyCells(ctx: StructureGenContext): void {
  const { analysis, bp, cellSizeXZ, strideXZ, strideY, allLookup, getColumnBaseY } = ctx;
  // 4. Canopy cells
  for (const canopy of analysis.canopies) {
    const ck = cellKey(canopy.cx, canopy.cy, canopy.cz);
    const baseY = getColumnBaseY(canopy.cx, canopy.cz);
    const x0 = canopy.cx * strideXZ;
    const x1 = x0 + cellSizeXZ - 1;
    const z0 = canopy.cz * strideXZ;
    const z1 = z0 + cellSizeXZ - 1;
    const y0 = baseY + canopy.cy * strideY;
    const roofY = y0 + strideY - 1;

    let attachFacing: Facing = "north";
    for (const { facing, dx, dz } of DIRS) {
      if (allLookup.has(cellKey(canopy.cx + dx, canopy.cy, canopy.cz + dz))) {
        attachFacing = facing;
        break;
      }
    }

    const supportBase = canopy.cy === 0 ? 0 : y0;
    for (const [px, pz] of [
      [x0, z0],
      [x1, z0],
      [x0, z1],
      [x1, z1],
    ]) {
      for (let y = supportBase; y < roofY; y++) {
        bp.set(px, y, pz, y <= baseY && canopy.cy === 0 ? "foundation" : "fence", undefined, undefined, ck, "bottom");
      }
    }

    if (!isFaceErased(canopy, undefined, "top")) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const distFromWall =
            attachFacing === "north"
              ? z - z0
              : attachFacing === "south"
              ? z1 - z
              : attachFacing === "west"
              ? x - x0
              : x1 - x;
          const dropY = distFromWall >= 4 ? -1 : 0;
          const stripe = (attachFacing === "north" || attachFacing === "south" ? x : z) % 2 === 0;
          bp.set(x, roofY + dropY, z, stripe ? "awning_a" : "awning_b", undefined, undefined, ck, "top");
        }
      }
    }

    bp.set(x0 + 3, roofY - 2, z0 + 3, "light", { hanging: "true" }, undefined, ck, "top");
    if (canopy.cy === 0) {
      bp.set(x0 + 2, baseY, z0 + 2, "prop_barrel", undefined, undefined, ck, "bottom");
    }
  }
}
