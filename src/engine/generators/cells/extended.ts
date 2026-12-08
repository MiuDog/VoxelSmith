/** Extended, skeleton, floating & World Heritage structures. */
import { cellKey } from "@/engine/core/grid";
import { StructureGenContext } from "./context";
import { EXTENDED_STRUCTURE_TYPES, synthesizeExtendedStructure } from "@/engine/generators/extendedStructures";
import { WORLD_HERITAGE_STRUCTURE_TYPES, synthesizeWorldHeritageStructure } from "@/engine/generators/worldHeritageStructures";

export function generateExtendedCells(ctx: StructureGenContext): void {
  const { doc, bp, cellSizeXZ, storyHeight, strideXZ, strideY, getColumnBaseY } = ctx;
  // 10. Extended Pinterest-inspired, Skeleton, Floating & World Heritage Structures
  for (const cell of Object.values(doc.cells)) {
    const isExtended = EXTENDED_STRUCTURE_TYPES.has(cell.type);
    const isHeritage = WORLD_HERITAGE_STRUCTURE_TYPES.has(cell.type);
    if (!isExtended && !isHeritage) continue;
    const ck = cellKey(cell.cx, cell.cy, cell.cz);
    const baseY = getColumnBaseY(cell.cx, cell.cz);
    const x0 = cell.cx * strideXZ;
    const z0 = cell.cz * strideXZ;
    const y0 = baseY + cell.cy * strideY;
    if (isExtended) {
      synthesizeExtendedStructure(bp, cell, x0, y0, z0, cellSizeXZ, storyHeight, ck);
    } else {
      synthesizeWorldHeritageStructure(bp, cell, x0, y0, z0, cellSizeXZ, storyHeight, ck);
    }
  }
}
