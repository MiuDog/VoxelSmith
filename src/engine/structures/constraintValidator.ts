import { cellKey } from "@/engine/core/grid";
import { MacroCell, StructureCategory, TownDocument } from "@/engine/core/types";
import { getStructureDefinition } from "./structureRegistry";
import { isSpatialDocument, validateSpatialPlacement } from "@/engine/spatial/townAdapter";

export interface ValidationResult {
  valid: boolean;
  reasons: string[];
}

const CARDINAL_OFFSETS: Array<[number, number]> = [
  [0, -1],
  [0, 1],
  [1, 0],
  [-1, 0],
];

const CATEGORY_LABELS: Record<StructureCategory, string> = {
  residential: "民居與主體",
  skeleton_frame: "純骨架框架",
  floating_fantasy: "懸空與奇幻",
  infrastructure: "橋樑與道路",
  defense_tower: "塔樓與機械",
  civic_plaza: "廣場與庭園",
};

export function validatePlacement(
  doc: TownDocument,
  cx: number,
  cy: number,
  cz: number,
  structureId: string,
  options?: {
    ignoreConstraints?: boolean;
    excludeKeys?: Set<string>;
  }
): ValidationResult {
  if (options?.ignoreConstraints) {
    return { valid: true, reasons: [] };
  }

  if (isSpatialDocument(doc)) {
    const docForCheck = options?.excludeKeys?.size
      ? { ...doc, cells: Object.fromEntries(Object.entries(doc.cells).filter(([k]) => !options.excludeKeys!.has(k))) }
      : doc;
    return validateSpatialPlacement(docForCheck, cx, cy, cz, structureId);
  }

  const def = getStructureDefinition(structureId, doc.customStructures);
  if (!def) {
    return { valid: true, reasons: [] };
  }

  const c = def.constraints;
  const reasons: string[] = [];
  const exclude = options?.excludeKeys;

  const getCell = (x: number, y: number, z: number): MacroCell | undefined => {
    const k = cellKey(x, y, z);
    if (exclude?.has(k)) return undefined;
    return doc.cells[k];
  };

  if (c.requiresGround && cy !== 0) {
    reasons.push(`「${def.label}」僅限放置於地面層 (Y = 0)`);
  }

  if (c.minY !== undefined && cy < c.minY) {
    reasons.push(`「${def.label}」最低需放置於 Y ≥ ${c.minY}`);
  }

  if (c.maxY !== undefined && cy > c.maxY) {
    reasons.push(`「${def.label}」最高僅可放置於 Y ≤ ${c.maxY}`);
  }

  const belowCell = cy > 0 ? getCell(cx, cy - 1, cz) : undefined;

  if (c.requiresAirBelow) {
    if (cy === 0) {
      reasons.push(`「${def.label}」為懸空結構，不可貼地放置 (需 Y ≥ 1)`);
    } else if (belowCell) {
      reasons.push(`「${def.label}」下方必須為空氣（不可疊放在結構上方）`);
    }
  }

  if (c.requiresSupportBelow && cy > 0 && belowCell) {
    const belowDef = getStructureDefinition(belowCell.type, doc.customStructures);
    if (belowDef && belowDef.constraints.loadBearing === false) {
      reasons.push(`下方的「${belowDef.label}」不具承重能力，無法支撐「${def.label}」`);
    }
  }

  if (c.maxStackHeight !== undefined && cy > 0) {
    let stack = 1;
    let checkY = cy - 1;
    while (checkY >= 0) {
      const b = getCell(cx, checkY, cz);
      if (!b || b.type !== structureId) break;
      stack++;
      checkY--;
    }
    if (stack > c.maxStackHeight) {
      reasons.push(`「${def.label}」連續堆疊上限為 ${c.maxStackHeight} 層`);
    }
  }

  const neighbors: MacroCell[] = [];
  for (const [dx, dz] of CARDINAL_OFFSETS) {
    const n = getCell(cx + dx, cy, cz + dz);
    if (n) neighbors.push(n);
  }

  if (c.requiresSideSupport && neighbors.length === 0) {
    reasons.push(`「${def.label}」需要至少一個側面相鄰結構作為支撐`);
  }

  if (c.forbiddenAdjacentTypes && c.forbiddenAdjacentTypes.length > 0) {
    for (const n of neighbors) {
      if (c.forbiddenAdjacentTypes.includes(n.type)) {
        const nDef = getStructureDefinition(n.type, doc.customStructures);
        reasons.push(`「${def.label}」禁止緊鄰「${nDef?.label ?? n.type}」`);
        break;
      }
    }
  }

  if (c.forbiddenAdjacentCategories && c.forbiddenAdjacentCategories.length > 0) {
    for (const n of neighbors) {
      const nDef = getStructureDefinition(n.type, doc.customStructures);
      if (nDef && c.forbiddenAdjacentCategories.includes(nDef.category)) {
        reasons.push(
          `「${def.label}」禁止緊鄰「${CATEGORY_LABELS[nDef.category]}」類結構`
        );
        break;
      }
    }
  }

  if (c.requiredAdjacentCategories && c.requiredAdjacentCategories.length > 0) {
    const hasMatch = neighbors.some((n) => {
      const nDef = getStructureDefinition(n.type, doc.customStructures);
      return nDef ? c.requiredAdjacentCategories!.includes(nDef.category) : false;
    });
    if (!hasMatch) {
      const labels = c.requiredAdjacentCategories.map((cat) => CATEGORY_LABELS[cat]).join(" / ");
      reasons.push(`「${def.label}」必須緊鄰「${labels}」類結構`);
    }
  }

  return {
    valid: reasons.length === 0,
    reasons,
  };
}
