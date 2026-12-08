/** Market stall cells: striped awning booth with counter & barrels. */
import { isFaceErased } from "@/engine/core/faceResolver";
import { cellKey } from "@/engine/core/grid";
import { StructureGenContext } from "./context";

export function generateMarketStallCells(ctx: StructureGenContext): void {
  const { analysis, bp, cellSizeXZ, strideXZ, strideY, getColumnBaseY } = ctx;
  // 9. Market Stall cells (Short #17: striped market awning booth with counter & barrels)
  for (const stall of analysis.marketStalls) {
    const sk = cellKey(stall.cx, stall.cy, stall.cz);
    const baseY = getColumnBaseY(stall.cx, stall.cz);
    const x0 = stall.cx * strideXZ;
    const x1 = x0 + cellSizeXZ - 1;
    const z0 = stall.cz * strideXZ;
    const z1 = z0 + cellSizeXZ - 1;
    const y0 = baseY + stall.cy * strideY;
    const roofY = y0 + 4;

    if (!isFaceErased(stall, undefined, "bottom")) {
      bp.fill(x0, y0, z0, x1, y0, z1, "floor", undefined, undefined, sk, "bottom");
    }
    for (const [px, pz] of [[x0 + 1, z0 + 1], [x1 - 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]]) {
      for (let py = y0 + 1; py < roofY; py++) {
        bp.set(px, py, pz, "fence", undefined, undefined, sk, "bottom");
      }
    }
    // Wooden counter
    for (let x = x0 + 2; x <= x1 - 2; x++) {
      bp.set(x, y0 + 1, z1 - 1, "floor_slab", { type: "top" }, undefined, sk, "south");
    }
    bp.set(x0 + 2, y0 + 1, z0 + 2, "prop_barrel", undefined, undefined, sk, "bottom");
    bp.set(x1 - 2, y0 + 1, z0 + 2, "prop_pot", undefined, undefined, sk, "bottom");
    bp.set(x0 + 3, roofY - 1, z0 + 3, "light", { hanging: "true" }, undefined, sk, "top");

    if (!isFaceErased(stall, undefined, "top")) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const stripe = x % 2 === 0;
          const drop = z === z0 || z === z1 ? -1 : 0;
          bp.set(x, roofY + drop, z, stripe ? "awning_a" : "awning_b", undefined, undefined, sk, "top");
        }
      }
    }
  }
}
