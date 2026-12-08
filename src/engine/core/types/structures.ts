/** Structure catalog / pack definitions and placement constraints. */
import type { CoreBrushType, MinecraftVersion, StructureCategory } from "./primitives";

export interface StructureCatalogItem {
  id: CoreBrushType | string;
  label: string;
  description: string;
  category: 'core' | 'extension' | StructureCategory;
}

export interface PlacementConstraints {
  requiresGround?: boolean;
  requiresSupportBelow?: boolean;
  requiresSideSupport?: boolean;
  requiresAirBelow?: boolean;
  minY?: number;
  maxY?: number;
  maxStackHeight?: number;
  forbiddenAdjacentTypes?: string[];
  forbiddenAdjacentCategories?: StructureCategory[];
  requiredAdjacentCategories?: StructureCategory[];
  loadBearing?: boolean;
  summaryZh: string;
}

export interface StructureDefinition {
  id: string;
  label: string;
  labelEn: string;
  description: string;
  category: StructureCategory;
  tags: string[];
  constraints: PlacementConstraints;
  generatorMode: 'procedural' | 'nbt_template';
  nbtBase64?: string;
  dimensions: [number, number, number];
  supportedVersions?: MinecraftVersion[];
}

export interface StructurePackBundle {
  formatVersion: '1.0';
  packId: string;
  packName: string;
  author?: string;
  minecraftVersion: MinecraftVersion;
  createdAt: number;
  structures: StructureDefinition[];
}
