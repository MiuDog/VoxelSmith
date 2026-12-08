/**
 * Bridges TownDocument and the spatial model.
 *
 * Storage stays `TownDocument.cells` (keyed "cx,cy,cz"): each MacroCell already holds only
 * center parameters (type, facing/rotation, variantSeed, styleOverride). A document whose
 * `ruleSetId` names the spatial rule set is solved by the spatial resolver; its `type`
 * values are archetype ids and its `faces` are ignored (faces are always derived).
 */
import type { MacroCell, TownDocument, VoxelGridBuilderLike } from "@/engine/core/types";
import { DEFAULT_METRICS, LatticeMetrics, centerOf } from "@/engine/spatial/lattice";
import { DRAFT_CATALOG } from "@/engine/spatial/rules/draftCatalog";
import { LEGACY_TYPE_MAP } from "@/engine/spatial/legacyTypeMap";
import { SpatialModel } from "@/engine/spatial/spatialModel";
import { SpatialResolver } from "@/engine/spatial/resolver";
import { validateSpatial } from "@/engine/spatial/rules/architecturalRules";
import { voxelizeSpatial } from "@/engine/spatial/voxelize";
import type { QuarterTurn, RuleSet, RuleViolation } from "@/engine/spatial/types";

export const SPATIAL_RULESET: RuleSet = DRAFT_CATALOG;
export const SPATIAL_RULESET_ID = DRAFT_CATALOG.id;
export const SPATIAL_DEFAULT_STYLE = "neutral";

/** Brushes the editor offers for spatial documents, in display order. */
export const SPATIAL_BRUSHES: Array<{ id: string; label: string }> = Object.values(DRAFT_CATALOG.archetypes)
  .filter((a) => !a.hidden)
  .map((a) => ({ id: a.id, label: a.label }));

/**
 * Styles a spatial document can use, for the project-level style setting. Store the id in
 * `TownDocument.styleId`; "none" (and any unknown id) reads as the massing model.
 */
export const SPATIAL_STYLES: Array<{ id: string; label: string }> = Object.values(DRAFT_CATALOG.styles).map((s) => ({
  id: s.id,
  label: s.label,
}));

/** Archetype id for a stored type, following retired ids to their replacement. */
export function archetypeIdOf(type: string, rules: RuleSet = SPATIAL_RULESET): string | undefined {
  if (rules.archetypes[type]) return type;
  const alias = rules.aliases?.[type];
  return alias && rules.archetypes[alias] ? alias : undefined;
}

export function isSpatialDocument(doc: Pick<TownDocument, "ruleSetId">): boolean {
  return doc.ruleSetId === SPATIAL_RULESET_ID;
}

const FACING_TO_TURN: Record<string, QuarterTurn> = { south: 0, east: 1, north: 2, west: 3 };

function rotationOf(cell: MacroCell): QuarterTurn {
  if (cell.facing) return FACING_TO_TURN[cell.facing] ?? 0;
  if (cell.rotation) return ((cell.rotation / 90) & 3) as QuarterTurn;
  return 0;
}

export function documentStyleId(doc: TownDocument, rules: RuleSet = SPATIAL_RULESET): string {
  return rules.styles[doc.styleId] ? doc.styleId : SPATIAL_DEFAULT_STYLE;
}

export function metricsForDocument(doc: TownDocument): LatticeMetrics {
  const g = doc.gridConfig;
  if (!g) return DEFAULT_METRICS;
  const overlap = g.overlap ?? 1;
  return { strideXZ: Math.max(1, (g.cellSizeXZ || 7) - overlap), strideY: Math.max(1, (g.storyHeight || 7) - overlap) };
}

export function spatialModelFromDocument(doc: TownDocument, rules: RuleSet = SPATIAL_RULESET): SpatialModel {
  const model = new SpatialModel({ metrics: metricsForDocument(doc), ruleSetId: rules.id, defaultStyle: documentStyleId(doc, rules) });
  for (const cell of Object.values(doc.cells)) {
    const structure = archetypeIdOf(cell.type, rules);
    if (!structure) continue;
    // Style is a project setting (doc.styleId); per-cell style overrides are ignored.
    model.setCell({ cx: cell.cx, cy: cell.cy, cz: cell.cz }, { structure, rotation: rotationOf(cell), variant: cell.variantSeed });
  }
  model.takeDirty();
  return model;
}

/** Resolve + voxelize a spatial document's cells into the builder. */
export function voxelizeSpatialDocument(doc: TownDocument, out: VoxelGridBuilderLike, rules: RuleSet = SPATIAL_RULESET): SpatialResolver {
  const model = spatialModelFromDocument(doc, rules);
  const resolver = new SpatialResolver(model, rules);
  resolver.resolveAll();
  voxelizeSpatial(resolver, rules, out, { defaultStyle: model.defaultStyle, metrics: model.metrics });
  return resolver;
}

/** Architectural rule check for placing `type` at a cell, reporting only problems it causes there. */
export function validateSpatialPlacement(
  doc: TownDocument,
  cx: number,
  cy: number,
  cz: number,
  type: string,
  rules: RuleSet = SPATIAL_RULESET
): { valid: boolean; reasons: string[] } {
  const structure = archetypeIdOf(type, rules);
  if (!structure) return { valid: false, reasons: [`「${type}」不是目前規則集的結構類型`] };
  if (cy < 0) return { valid: false, reasons: ["不能放在地面以下"] };
  const model = spatialModelFromDocument(doc, rules);
  model.setCell({ cx, cy, cz }, { structure });
  const here = centerOf({ cx, cy, cz });
  const reasons = validateSpatial(model, rules)
    .filter((v: RuleViolation) => v.severity === "error" && v.rule !== "grounded")
    .filter((v) => v.slot.lx === here.lx && v.slot.ly === here.ly && v.slot.lz === here.lz)
    .map((v) => v.message);
  return { valid: reasons.length === 0, reasons };
}

export interface LegacyDocumentConversion {
  document: TownDocument;
  warnings: string[];
}

/** Upgrades a legacy document to the spatial rule set (used by project file v1 → v2). */
export function convertLegacyDocument(doc: TownDocument): LegacyDocumentConversion {
  if (isSpatialDocument(doc)) return { document: doc, warnings: [] };
  const cells: TownDocument["cells"] = {};
  const dropped = new Map<string, number>();
  let erased = 0;
  for (const [key, cell] of Object.entries(doc.cells ?? {})) {
    const type = LEGACY_TYPE_MAP[cell.type];
    if (!type) {
      dropped.set(cell.type, (dropped.get(cell.type) ?? 0) + 1);
      continue;
    }
    erased += Object.values(cell.faces ?? {}).filter((f) => f?.mode === "erased").length;
    const { faces: _faces, styleOverride, ...rest } = cell;
    void _faces;
    cells[key] = {
      ...rest,
      type,
      ...(styleOverride && SPATIAL_RULESET.styles[styleOverride.styleId] ? { styleOverride } : {}),
    };
  }
  const warnings: string[] = [];
  if (dropped.size) {
    const list = [...dropped].map(([t, n]) => `${t} ×${n}`).join("、");
    warnings.push(`新版沒有對應的結構類型，已移除：${list}`);
  }
  if (erased) warnings.push(`新版不再儲存手動抹除的面，已忽略 ${erased} 個。`);
  if (doc.styleId && doc.styleId !== "none" && !SPATIAL_RULESET.styles[doc.styleId]) {
    warnings.push(`風格「${doc.styleId}」尚未在新版提供，改用白模。`);
  }
  return {
    // styleId "none" is the editor's white box; the spatial resolver maps it to "neutral".
    document: { ...doc, cells, ruleSetId: SPATIAL_RULESET_ID, styleId: SPATIAL_RULESET.styles[doc.styleId] ? doc.styleId : "none" },
    warnings,
  };
}
