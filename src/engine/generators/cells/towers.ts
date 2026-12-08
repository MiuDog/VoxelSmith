/** Tower cells: fortified turret with spire & banner. */
import { isFaceErased, resolvePairwiseFace } from "@/engine/core/faceResolver";
import { cellKey } from "@/engine/core/grid";
import { MacroCell } from "@/engine/core/types";
import { StructureGenContext } from "./context";
import { DIRS } from "@/engine/generators/semanticBlueprintBuilder";
import { buildSemanticDoor } from "@/engine/generators/semanticParts";
import { getEffectiveStyleId, getStyleArchitectureProfile } from "@/engine/styles/styleAdaptation";

export function generateTowerCells(ctx: StructureGenContext): void {
  const { doc, analysis, bp, cellSizeXZ, storyHeight, strideXZ, strideY, allLookup, getColumnBaseY } = ctx;
  // 6. Tower cells (Short #1, #4, #20: fortified turret with spire & banner)
  const towerLookup = new Map<string, MacroCell>();
  for (const t of analysis.towers) {
    towerLookup.set(cellKey(t.cx, t.cy, t.cz), t);
  }
  for (const tower of analysis.towers) {
    const tid = cellKey(tower.cx, tower.cy, tower.cz);
    const baseY = getColumnBaseY(tower.cx, tower.cz);
    const x0 = tower.cx * strideXZ;
    const x1 = x0 + cellSizeXZ - 1;
    const z0 = tower.cz * strideXZ;
    const z1 = z0 + cellSizeXZ - 1;
    const y0 = baseY + tower.cy * strideY;
    const y1 = y0 + storyHeight - 1;
    const hasAbove = towerLookup.has(cellKey(tower.cx, tower.cy + 1, tower.cz));
    const below = allLookup.get(cellKey(tower.cx, tower.cy - 1, tower.cz));

    if (!isFaceErased(tower, below, "bottom")) {
      bp.fill(x0, y0, z0, x1, y0, z1, tower.cy === 0 ? "foundation" : "floor", undefined, undefined, tid, "bottom");
    }
    if (tower.cy > 0 && !below) {
      for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
        for (let sy = 0; sy < y0; sy++) {
          bp.set(px, sy, pz, sy === 0 ? "foundation" : "pillar", undefined, undefined, tid, "bottom");
        }
      }
    }

    for (const { facing, dx, dz } of DIRS) {
      const neighbor = allLookup.get(cellKey(tower.cx + dx, tower.cy, tower.cz + dz));
      if (isFaceErased(tower, neighbor, facing)) continue;
      const kind = resolvePairwiseFace(tower.type, neighbor?.type ?? "air", facing, tower.cy);
      if (kind === "none" || kind === "open_passage") continue;

      const isZ = dz !== 0;
      const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
      const u0 = (isZ ? x0 : z0) + 1;
      const u1 = (isZ ? x1 : z1) - 1;
      const mid = Math.floor((u0 + u1) / 2);

      for (let y = y0 + 1; y <= y1; y++) {
        for (let u = u0; u <= u1; u++) {
          bp.set(isZ ? u : fixed, y, isZ ? fixed : u, y === y1 ? "beam" : "wall_ground", undefined, undefined, tid, facing);
        }
      }

      const midX = isZ ? mid : fixed;
      const midZ = isZ ? fixed : mid;
      if (kind === "doorway") {
        buildSemanticDoor(bp, midX, y0 + 1, midZ, facing, false, tid);
      } else {
        bp.set(midX, y0 + 2, midZ, "window", undefined, undefined, tid, facing);
        bp.set(midX, y0 + 3, midZ, "window", undefined, undefined, tid, facing);
      }
    }

    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      for (let y = y0; y <= y1; y++) {
        bp.set(px, y, pz, y === y0 && tower.cy === 0 ? "foundation" : "pillar", undefined, undefined, tid);
      }
    }

    // Top of tower: style-adaptive crown (pagoda eaves, cupola dome, crenellated flat, or steep spire)
    if (!hasAbove && !isFaceErased(tower, undefined, "top")) {
      const roofY = y1 + 1;
      const cxMid = x0 + Math.floor(cellSizeXZ / 2);
      const czMid = z0 + Math.floor(cellSizeXZ / 2);
      const towerProfile = getStyleArchitectureProfile(getEffectiveStyleId(doc, tid));

      if (towerProfile.towerCrown === "pagoda_eaves") {
        for (let z = z0 - 1; z <= z1 + 1; z++) {
          for (let x = x0 - 1; x <= x1 + 1; x++) {
            const isCorner =
              (x === x0 - 1 || x === x1 + 1) && (z === z0 - 1 || z === z1 + 1);
            bp.set(
              x,
              isCorner ? roofY + 1 : roofY,
              z,
              "roof_slab",
              { type: "bottom" },
              undefined,
              tid,
              "top"
            );
          }
        }
        bp.fill(x0 + 1, roofY + 1, z0 + 1, x1 - 1, roofY + 2, z1 - 1, "roof_block", undefined, undefined, tid, "top");
        bp.fill(cxMid - 1, roofY + 3, czMid - 1, cxMid + 1, roofY + 3, czMid + 1, "roof_block", undefined, undefined, tid, "top");
        bp.set(cxMid, roofY + 4, czMid, "roof_trim", undefined, undefined, tid, "top");
        bp.set(cxMid, roofY + 5, czMid, "fence", undefined, undefined, tid, "top");
      } else if (towerProfile.towerCrown === "cupola_dome") {
        bp.fill(x0, roofY, z0, x1, roofY, z1, "beam", undefined, undefined, tid, "top");
        bp.fill(x0 + 1, roofY + 1, z0 + 1, x1 - 1, roofY + 2, z1 - 1, "roof_block", undefined, undefined, tid, "top");
        bp.fill(cxMid - 1, roofY + 3, czMid - 1, cxMid + 1, roofY + 3, czMid + 1, "roof_block", undefined, undefined, tid, "top");
        bp.set(cxMid, roofY + 4, czMid, "light", { hanging: "false" }, undefined, tid, "top");
        bp.set(cxMid, roofY + 5, czMid, "roof_trim", undefined, undefined, tid, "top");
      } else if (towerProfile.towerCrown === "crenellated_flat") {
        bp.fill(x0 - 1, roofY, z0 - 1, x1 + 1, roofY, z1 + 1, "roof_block", undefined, undefined, tid, "top");
        for (let z = z0 - 1; z <= z1 + 1; z++) {
          for (let x = x0 - 1; x <= x1 + 1; x++) {
            const onEdge = x === x0 - 1 || x === x1 + 1 || z === z0 - 1 || z === z1 + 1;
            if (onEdge && (x + z) % 2 === 0) {
              bp.set(x, roofY + 1, z, "foundation", undefined, undefined, tid, "top");
            }
          }
        }
        bp.set(cxMid, roofY + 1, czMid, "light", { hanging: "false" }, undefined, tid, "top");
      } else {
        bp.fill(x0 - 1, roofY, z0 - 1, x1 + 1, roofY, z1 + 1, "roof_block", undefined, undefined, tid, "top");
        for (let z = z0 - 1; z <= z1 + 1; z++) {
          for (let x = x0 - 1; x <= x1 + 1; x++) {
            const onEdge = x === x0 - 1 || x === x1 + 1 || z === z0 - 1 || z === z1 + 1;
            if (onEdge && (x + z) % 2 === 0) {
              bp.set(x, roofY + 1, z, "foundation", undefined, undefined, tid, "top");
            }
          }
        }
        // Spire pyramid
        for (let step = 0; step <= 2; step++) {
          const sy = roofY + 1 + step * 2;
          const r = 2 - step;
          for (let z = czMid - r; z <= czMid + r; z++) {
            for (let x = cxMid - r; x <= cxMid + r; x++) {
              const onE = x === cxMid - r || x === cxMid + r || z === czMid - r || z === czMid + r;
              if (onE) {
                bp.set(x, sy, z, "roof_block", undefined, undefined, tid, "top");
                bp.set(x, sy + 1, z, "roof_block", undefined, undefined, tid, "top");
              }
            }
          }
        }
        // Banner pole
        for (let fy = roofY + 7; fy <= roofY + 9; fy++) {
          bp.set(cxMid, fy, czMid, "fence", undefined, undefined, tid, "top");
        }
        bp.set(cxMid + 1, roofY + 9, czMid, "awning_a", undefined, undefined, tid, "top");
        bp.set(cxMid + 1, roofY + 8, czMid, "awning_a", undefined, undefined, tid, "top");
      }
    }
  }
}
