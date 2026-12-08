/** Bridge cells: spanning walkways with arched trusses & covered roofs. */
import { isFaceErased } from "@/engine/core/faceResolver";
import { cellKey } from "@/engine/core/grid";
import { StructureGenContext } from "./context";
import { DIRS } from "@/engine/generators/semanticBlueprintBuilder";
import { getEffectiveStyleId, getStyleArchitectureProfile } from "@/engine/styles/styleAdaptation";

export function generateBridgeCells(ctx: StructureGenContext): void {
  const { doc, analysis, bp, cellSizeXZ, strideXZ, strideY, allLookup, getColumnBaseY } = ctx;
  // 7. Bridge cells (Short #4, #7, #8: multi-design spanning walkways with arched trusses & covered roofs)
  for (const bridge of analysis.bridges) {
    const bk = cellKey(bridge.cx, bridge.cy, bridge.cz);
    const baseY = getColumnBaseY(bridge.cx, bridge.cz);
    const x0 = bridge.cx * strideXZ;
    const x1 = x0 + cellSizeXZ - 1;
    const z0 = bridge.cz * strideXZ;
    const z1 = z0 + cellSizeXZ - 1;
    const y0 = baseY + bridge.cy * strideY;

    const hasN = allLookup.has(cellKey(bridge.cx, bridge.cy, bridge.cz - 1));
    const hasS = allLookup.has(cellKey(bridge.cx, bridge.cy, bridge.cz + 1));
    const hasE = allLookup.has(cellKey(bridge.cx + 1, bridge.cy, bridge.cz));
    const hasW = allLookup.has(cellKey(bridge.cx - 1, bridge.cy, bridge.cz));

    const spanZ = (hasN || hasS) && !(hasE || hasW);
    const spanX = (hasE || hasW) && !(hasN || hasS);
    const bx0 = spanZ ? x0 + 1 : x0;
    const bx1 = spanZ ? x1 - 1 : x1;
    const bz0 = spanX ? z0 + 1 : z0;
    const bz1 = spanX ? z1 - 1 : z1;

    if (!isFaceErased(bridge, undefined, "bottom")) {
      bp.fill(bx0, y0, bz0, bx1, y0, bz1, "floor", undefined, undefined, bk, "bottom");
      for (let z = bz0; z <= bz1; z++) {
        for (let x = bx0; x <= bx1; x++) {
          if (x === bx0 || x === bx1 || z === bz0 || z === bz1) {
            bp.set(x, y0 - 1, z, "floor_slab", { type: "top" }, undefined, bk, "bottom");
          }
        }
      }
    }

    for (const { facing, dx, dz } of DIRS) {
      const n = allLookup.get(cellKey(bridge.cx + dx, bridge.cy, bridge.cz + dz));
      if (n || isFaceErased(bridge, n, facing)) continue;
      const isZ = dz !== 0;
      const fixed = facing === "north" ? bz0 : facing === "south" ? bz1 : facing === "west" ? bx0 : bx1;
      for (let u = isZ ? bx0 : bz0; u <= (isZ ? bx1 : bz1); u++) {
        bp.set(isZ ? u : fixed, y0 + 1, isZ ? fixed : u, "fence", undefined, undefined, bk, facing);
      }
    }

    // Covered bridge roof when spanning between two neighbors
    const neighborCount = [hasN, hasS, hasE, hasW].filter(Boolean).length;
    if (neighborCount >= 2 && !isFaceErased(bridge, undefined, "top")) {
      const roofY = y0 + 4;
      for (const [px, pz] of [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1]]) {
        for (let py = y0 + 1; py < roofY; py++) {
          bp.set(px, py, pz, "pillar", undefined, undefined, bk, "top");
        }
      }
      bp.fill(bx0, roofY, bz0, bx1, roofY, bz1, "roof_slab", { type: "bottom" }, undefined, bk, "top");
      const bridgeProfile = getStyleArchitectureProfile(getEffectiveStyleId(doc, bk));
      if (bridgeProfile.towerCrown === "pagoda_eaves") {
        for (const [cx, cz] of [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1]]) {
          bp.set(cx, roofY + 1, cz, "roof_slab", { type: "bottom" }, undefined, bk, "top");
        }
      } else if (bridgeProfile.towerCrown === "cupola_dome") {
        bp.fill(bx0 + 2, roofY + 1, bz0 + 2, bx1 - 2, roofY + 1, bz1 - 2, "roof_block", undefined, undefined, bk, "top");
      }
      bp.set(bx0 + 2, roofY - 1, bz0 + 2, "light", { hanging: "true" }, undefined, bk, "top");
    } else {
      bp.set(bx0, y0 + 2, bz0, "light", { hanging: "false" }, undefined, bk, "top");
      bp.set(bx1, y0 + 2, bz1, "light", { hanging: "false" }, undefined, bk, "top");
    }
  }
}
