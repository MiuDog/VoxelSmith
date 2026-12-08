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
