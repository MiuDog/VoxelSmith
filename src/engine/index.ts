/**
 * Public API of the VoxelSmith engine.
 *
 * Code outside src/engine/ imports from "@/engine" only (enforced by ESLint).
 * Everything here is pure TypeScript with no DOM access, so it runs unchanged
 * in Web Workers, Node/Vitest and the browser main thread.
 */

// Data contracts
export * from "./core/types";

// Grid helpers
export { cellKey, parseCellKey } from "./core/grid";
export { getGridStrides } from "./core/faceResolver";

// Document editing
export { createEmptyTownDocument, TownCommandBus } from "./document/macroGrid";

// Solve → mesh → bake pipeline
export { solveTown, setArchitectureSolver, getArchitectureSolver } from "./pipeline/solveTown";
export { registerElementSynthesizer } from "./pipeline/elementSynthesizers";
export { meshVoxelGrid } from "./meshing/voxelMesher";
export { bakeVoxelLighting } from "./lighting/voxelRaytraceBaker";

// Blocks & textures
export { getBlocksForVersion } from "./blocks/blockRegistry";
export { buildProceduralAtlas, defaultAtlasProvider } from "./blocks/proceduralAtlas";
export type { AtlasProvider } from "./blocks/proceduralAtlas";

// Styles
export { getStylePack, listStylePacks, registerStylePack } from "./styles/styleRegistry";
export { getStyleArchitectureProfile } from "./styles/styleAdaptation";
export { setStylePainter } from "./styles/stylePainter";

// Structures
export {
  exportStructureAsPackBundle,
  exportStructurePackZip,
  getStructureDefinition,
  importStructurePackFile,
  setCustomPackStorage,
} from "./structures/structureRegistry";
export type { CustomPackStorage } from "./structures/structureRegistry";
export { validatePlacement } from "./structures/constraintValidator";
export { registerStructureGenerator, setStructureGenerator } from "./generators/structureGenerator";

// Layout generation & presets
export {
  CLUSTER_PRESETS,
  DEFAULT_CLUSTER_OPTIONS,
  generateBuildingCluster,
} from "./cluster/clusterGenerator";
export type { ClusterGeneratorOptions, ClusterPresetId } from "./cluster/clusterGenerator";
export { EXAMPLE_PRESETS, getExamplePreset } from "./presets/exampleTowns";

// File formats
export { listExporters, registerExporter, runExporter } from "./formats/exporters/exporterRegistry";
export { importFileToTownDocument } from "./formats/importers/fileImporter";
export {
  CURRENT_PROJECT_FORMAT_VERSION,
  MAX_PROJECT_JSON_BYTES,
  PROJECT_FILE_EXTENSION,
  PROJECT_FILE_FORMAT,
  PROJECT_FILE_MIME,
  ProjectFileError,
  createProjectEnvelope,
  isProjectFileName,
  normalizeTownDocumentV1,
  parseProjectFile,
  projectFileBaseName,
  projectFileName,
  serializeProjectFile,
} from "./formats/project/projectFile";
export type {
  ParsedProjectFile,
  ProjectFileEnvelope,
  ProjectFileErrorCode,
  SerializeProjectOptions,
} from "./formats/project/projectFile";

/** Spatial model v2 (cell slots, resolver, rules, white-box voxelizer). Not yet wired into solveTown. */
export * as spatial from "./spatial";
export { SPATIAL_BRUSHES, SPATIAL_STYLES, SPATIAL_RULESET_ID, isSpatialDocument, convertLegacyDocument } from "./spatial/townAdapter";
