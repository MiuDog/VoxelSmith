/** Cell lattice v2: authored model, slot addressing, resolver and rule framework. */
export * from "./lattice";
export * from "./types";
export { SpatialModel } from "./spatialModel";
export { SpatialResolver } from "./resolver";
export * from "./classify";
export { worldSockets, horizontalFaceForm, verticalFaceForm } from "./rules/sockets";
export * from "./rules/architecturalRules";
export { spatialFromLegacyCells } from "./legacyAdapter";
export { EXAMPLE_RULE_SET } from "./rules/exampleRuleSet";
export { DRAFT_CATALOG } from "./rules/draftCatalog";
export { voxelizeSpatial, voxelizeSlot, checkStyleCompleteness, RENDERED_FORMS, NEUTRAL_RENDERER, MATERIAL_ROLES, pickMaterial } from "./voxelize";
export { solveRoofs, voxelizeRoofs } from "./roofs";
export type { RoofRegion } from "./roofs";
export {
  SPATIAL_RULESET,
  SPATIAL_RULESET_ID,
  SPATIAL_DEFAULT_STYLE,
  SPATIAL_BRUSHES,
  isSpatialDocument,
  spatialModelFromDocument,
  voxelizeSpatialDocument,
  validateSpatialPlacement,
  convertLegacyDocument,
  documentStyleId,
  metricsForDocument,
} from "./townAdapter";
export type { LegacyDocumentConversion } from "./townAdapter";
export { LEGACY_TYPE_MAP } from "./legacyTypeMap";
