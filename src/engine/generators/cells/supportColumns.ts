/** Style-adaptive support columns for elevated structures requiring support below. */
import { cellKey } from "@/engine/core/grid";
import { StructureGenContext } from "./context";
import { getStructureDefinition } from "@/engine/structures/structureRegistry";
import { getEffectiveStyleId, getStyleArchitectureProfile } from "@/engine/styles/styleAdaptation";

export function generateSupportColumns(ctx: StructureGenContext): void {
  const { doc, bp, cellSizeXZ, strideXZ, strideY, allLookup, getColumnBaseY } = ctx;
  // 11. Automatic Style-Adaptive Support Columns for elevated structures requiring support below
  for (const cell of Object.values(doc.cells)) {
    if (cell.cy <= 0) continue;
    const def = getStructureDefinition(cell.type, doc.customStructures);
    if (!def?.constraints.requiresSupportBelow) continue;
    const belowKey = cellKey(cell.cx, cell.cy - 1, cell.cz);
    if (allLookup.has(belowKey)) continue;

    // Trace downward through empty air until hitting ground (y=0) or a solid cell
    let groundLevelY = 0;
    for (let checkCy = cell.cy - 1; checkCy >= 0; checkCy--) {
      if (allLookup.has(cellKey(cell.cx, checkCy, cell.cz))) {
        groundLevelY = checkCy + 1;
        break;
      }
    }

    const ck = cellKey(cell.cx, cell.cy, cell.cz);
    const baseY = getColumnBaseY(cell.cx, cell.cz);
    const x0 = cell.cx * strideXZ;
    const x1 = x0 + cellSizeXZ - 1;
    const z0 = cell.cz * strideXZ;
    const z1 = z0 + cellSizeXZ - 1;
    const yBottom = baseY + groundLevelY * strideY;
    const yTop = baseY + cell.cy * strideY - 1;
    if (yTop < yBottom) continue;

    const supportProfile = getStyleArchitectureProfile(getEffectiveStyleId(doc, ck));
    const midX = x0 + Math.floor(cellSizeXZ / 2);
    const midZ = z0 + Math.floor(cellSizeXZ / 2);
    const corners: Array<[number, number]> = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]];

    if (supportProfile.supportStyle === "east_asian_stilts") {
      // Stone plinth footings + red/timber corner pillars + mid-height tie beams + top bracket & lantern
      for (const [px, pz] of corners) {
        bp.set(px, yBottom, pz, "foundation", undefined, undefined, ck, "bottom");
        for (let y = yBottom + 1; y <= yTop; y++) {
          bp.set(px, y, pz, "pillar", undefined, undefined, ck, "bottom");
        }
      }
      const midY = Math.floor((yBottom + yTop) / 2);
      for (let i = x0 + 1; i < x1; i++) {
        bp.set(i, yTop, z0, "beam", undefined, undefined, ck, "north");
        bp.set(i, yTop, z1, "beam", undefined, undefined, ck, "south");
        if (yTop - yBottom >= 4) {
          bp.set(i, midY, z0, "fence", undefined, undefined, ck, "north");
          bp.set(i, midY, z1, "fence", undefined, undefined, ck, "south");
        }
      }
      for (let i = z0 + 1; i < z1; i++) {
        bp.set(x0, yTop, i, "beam", undefined, undefined, ck, "west");
        bp.set(x1, yTop, i, "beam", undefined, undefined, ck, "east");
      }
      bp.set(midX, yTop, midZ, "light", { hanging: "true" }, undefined, ck, "bottom");
    } else if (supportProfile.supportStyle === "stone_arch_piers") {
      // Heavy stone piers + arched stone lintels
      for (const [px, pz] of corners) {
        for (let y = yBottom; y <= yTop; y++) {
          bp.set(px, y, pz, y <= yBottom + 1 ? "foundation" : "pillar", undefined, undefined, ck, "bottom");
        }
      }
      for (let i = x0 + 1; i < x1; i++) {
        bp.set(i, yTop, z0, "foundation_alt", undefined, undefined, ck, "north");
        bp.set(i, yTop, z1, "foundation_alt", undefined, undefined, ck, "south");
      }
      for (let i = z0 + 1; i < z1; i++) {
        bp.set(x0, yTop, i, "foundation_alt", undefined, undefined, ck, "west");
        bp.set(x1, yTop, i, "foundation_alt", undefined, undefined, ck, "east");
      }
      bp.set(x0 + 1, yTop - 1, z0, "foundation_alt", undefined, undefined, ck, "north");
      bp.set(x1 - 1, yTop - 1, z0, "foundation_alt", undefined, undefined, ck, "north");
      bp.set(x0 + 1, yTop - 1, z1, "foundation_alt", undefined, undefined, ck, "south");
      bp.set(x1 - 1, yTop - 1, z1, "foundation_alt", undefined, undefined, ck, "south");
    } else if (supportProfile.supportStyle === "colonnade_arches") {
      // Sandstone/calcite colonnade pillars + stepped capitals + lantern
      for (const [px, pz] of corners) {
        for (let y = yBottom; y <= yTop; y++) {
          bp.set(px, y, pz, "pillar", undefined, undefined, ck, "bottom");
        }
      }
      for (let i = x0 + 1; i < x1; i++) {
        bp.set(i, yTop, z0, "beam", undefined, undefined, ck, "north");
        bp.set(i, yTop, z1, "beam", undefined, undefined, ck, "south");
      }
      bp.set(midX, yTop, midZ, "light", { hanging: "true" }, undefined, ck, "bottom");
    } else if (supportProfile.supportStyle === "truss_struts") {
      // Industrial/Nordic corner posts + diagonal X-brace struts
      for (const [px, pz] of corners) {
        bp.set(px, yBottom, pz, "foundation", undefined, undefined, ck, "bottom");
        for (let y = yBottom + 1; y <= yTop; y++) {
          bp.set(px, y, pz, "pillar", undefined, undefined, ck, "bottom");
        }
      }
      for (let step = 1; step <= Math.min(3, yTop - yBottom); step++) {
        bp.set(x0 + step, yTop - step + 1, z0, "fence", undefined, undefined, ck, "north");
        bp.set(x1 - step, yTop - step + 1, z1, "fence", undefined, undefined, ck, "south");
      }
    } else {
      // Default 'timber_stilts': stone footings + timber stilts + corner knee-braces + lantern
      for (const [px, pz] of corners) {
        bp.set(px, yBottom, pz, "foundation", undefined, undefined, ck, "bottom");
        for (let y = yBottom + 1; y <= yTop; y++) {
          bp.set(px, y, pz, "pillar", undefined, undefined, ck, "bottom");
        }
      }
      for (const [bx, bz] of [[x0 + 1, z0], [x1 - 1, z0], [x0 + 1, z1], [x1 - 1, z1]]) {
        bp.set(bx, yTop, bz, "fence", undefined, undefined, ck, "bottom");
      }
      bp.set(midX, yTop, midZ, "light", { hanging: "true" }, undefined, ck, "bottom");
    }
  }
}
