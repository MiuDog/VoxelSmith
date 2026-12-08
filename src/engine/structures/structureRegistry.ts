import { unzipSync, zipSync } from "fflate";
import builtinPackJson from "@/data/structurePacks/builtinStructures.json";
import worldHeritagePackJson from "@/data/structurePacks/worldHeritageStructures.json";
import { base64ToBytes, bytesToBase64, parseStructureNbt } from "@/engine/exporters/nbtReader";
import { exportStructureNbt } from "@/engine/exporters/structureNbtExporter";
import {
  MinecraftVersion,
  StructureCategory,
  StructureDefinition,
  StructurePackBundle,
  VoxelGrid,
} from "@/engine/types";

export interface StructureCategoryMeta {
  id: StructureCategory;
  label: string;
  labelEn: string;
  accentColor: string;
}

export const STRUCTURE_CATEGORIES: StructureCategoryMeta[] = [
  { id: "residential", label: "民居與主體", labelEn: "Residential", accentColor: "#4c8c53" },
  { id: "skeleton_frame", label: "純骨架框架", labelEn: "Skeleton & Frame", accentColor: "#d97706" },
  { id: "floating_fantasy", label: "懸空與奇幻", labelEn: "Floating & Fantasy", accentColor: "#8b5cf6" },
  { id: "infrastructure", label: "橋樑與道路", labelEn: "Infrastructure", accentColor: "#0ea5e9" },
  { id: "defense_tower", label: "塔樓與機械", labelEn: "Tower & Steampunk", accentColor: "#e11d48" },
  { id: "civic_plaza", label: "廣場與庭園", labelEn: "Civic & Plaza", accentColor: "#14b8a6" },
];

const CUSTOM_PACKS_STORAGE_KEY = "voxelsmith:custom-structure-packs:v1";

const builtinBundle = builtinPackJson as unknown as StructurePackBundle;
const worldHeritageBundle = worldHeritagePackJson as unknown as StructurePackBundle;
const BUILTIN_PACKS: StructurePackBundle[] = [builtinBundle, worldHeritageBundle];
const BUILTIN_MAP = new Map<string, StructureDefinition>();
for (const pack of BUILTIN_PACKS) {
  for (const def of pack.structures) {
    BUILTIN_MAP.set(def.id, def);
  }
}

const customPacks = new Map<string, StructurePackBundle>();
const customStructuresMap = new Map<string, StructureDefinition>();

function loadPersistedCustomPacks(): void {
  if (typeof localStorage === "undefined") return;
  try {
    const raw = localStorage.getItem(CUSTOM_PACKS_STORAGE_KEY);
    if (!raw) return;
    const list = JSON.parse(raw) as StructurePackBundle[];
    if (!Array.isArray(list)) return;
    for (const bundle of list) {
      if (bundle && Array.isArray(bundle.structures)) {
        customPacks.set(bundle.packId, bundle);
        for (const s of bundle.structures) {
          customStructuresMap.set(s.id, s);
        }
      }
    }
  } catch {
    // ignore corrupted localStorage
  }
}

function persistCustomPacks(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      CUSTOM_PACKS_STORAGE_KEY,
      JSON.stringify(Array.from(customPacks.values()))
    );
  } catch {
    // ignore storage quota errors
  }
}

loadPersistedCustomPacks();

export function getBuiltinStructurePack(): StructurePackBundle {
  return builtinBundle;
}

export function getBuiltinStructurePacks(): StructurePackBundle[] {
  return BUILTIN_PACKS;
}

export function getCustomStructurePacks(): StructurePackBundle[] {
  return Array.from(customPacks.values());
}

export function registerCustomStructurePack(bundle: StructurePackBundle): void {
  customPacks.set(bundle.packId, bundle);
  for (const s of bundle.structures) {
    customStructuresMap.set(s.id, s);
  }
  persistCustomPacks();
}

export function getStructureDefinition(
  id: string,
  docCustomStructures?: Record<string, StructureDefinition>
): StructureDefinition | undefined {
  return docCustomStructures?.[id] ?? customStructuresMap.get(id) ?? BUILTIN_MAP.get(id);
}

export function listStructures(
  category?: StructureCategory,
  docCustomStructures?: Record<string, StructureDefinition>
): StructureDefinition[] {
  const merged = new Map<string, StructureDefinition>(BUILTIN_MAP);
  for (const [k, v] of customStructuresMap.entries()) {
    merged.set(k, v);
  }
  if (docCustomStructures) {
    for (const [k, v] of Object.entries(docCustomStructures)) {
      merged.set(k, v);
    }
  }
  const all = Array.from(merged.values());
  return category ? all.filter((s) => s.category === category) : all;
}

export function listStructuresByCategory(
  docCustomStructures?: Record<string, StructureDefinition>
): Record<StructureCategory, StructureDefinition[]> {
  const grouped: Record<StructureCategory, StructureDefinition[]> = {
    residential: [],
    skeleton_frame: [],
    floating_fantasy: [],
    infrastructure: [],
    defense_tower: [],
    civic_plaza: [],
  };
  for (const def of listStructures(undefined, docCustomStructures)) {
    grouped[def.category].push(def);
  }
  return grouped;
}

export function exportStructureAsPackBundle(
  def: Pick<
    StructureDefinition,
    "id" | "label" | "labelEn" | "description" | "category" | "tags" | "constraints"
  >,
  grid: VoxelGrid,
  mcVersion: MinecraftVersion = "1.21.4",
  packName?: string
): StructurePackBundle {
  const nbtBytes = exportStructureNbt({
    grid,
    townName: def.id,
    styleId: "custom",
    minecraftVersion: mcVersion,
  });

  const structureDef: StructureDefinition = {
    id: def.id,
    label: def.label,
    labelEn: def.labelEn,
    description: def.description,
    category: def.category,
    tags: [...def.tags, "NBT"],
    constraints: { ...def.constraints },
    generatorMode: "nbt_template",
    nbtBase64: bytesToBase64(nbtBytes),
    dimensions: [grid.size[0], grid.size[1], grid.size[2]],
    supportedVersions: [mcVersion],
  };

  return {
    formatVersion: "1.0",
    packId: `pack-${def.id}-${Date.now()}`,
    packName: packName ?? `${def.label} 結構包`,
    author: "VoxelSmith User",
    minecraftVersion: mcVersion,
    createdAt: Date.now(),
    structures: [structureDef],
  };
}

export function exportStructurePackZip(bundle: StructurePackBundle): Uint8Array {
  const manifestStructures = bundle.structures.map((s) => ({
    ...s,
    nbtFile: s.nbtBase64 ? `structures/${s.id}.nbt` : undefined,
  }));

  const manifestJson = JSON.stringify(
    {
      ...bundle,
      structures: manifestStructures,
    },
    null,
    2
  );

  const files: Record<string, Uint8Array> = {
    "manifest.json": new TextEncoder().encode(manifestJson),
  };

  for (const s of bundle.structures) {
    if (s.nbtBase64) {
      files[`structures/${s.id}.nbt`] = base64ToBytes(s.nbtBase64);
    }
  }

  return zipSync(files);
}

export function importStructurePackFile(
  filename: string,
  bytes: Uint8Array,
  mcVersion: MinecraftVersion = "1.21.4"
): StructurePackBundle {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".json")) {
    const text = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(text) as StructurePackBundle;
    if (!parsed || !Array.isArray(parsed.structures) || parsed.structures.length === 0) {
      throw new Error("結構包 JSON 格式無效或缺少 structures 清單");
    }
    const normalized: StructurePackBundle = {
      formatVersion: "1.0",
      packId: parsed.packId || `custom-${Date.now()}`,
      packName: parsed.packName || filename.replace(/\.json$/i, ""),
      author: parsed.author,
      minecraftVersion: parsed.minecraftVersion ?? mcVersion,
      createdAt: parsed.createdAt ?? Date.now(),
      structures: parsed.structures.map((s) => ({
        ...s,
        generatorMode: s.nbtBase64 ? "nbt_template" : s.generatorMode ?? "procedural",
        dimensions: s.dimensions ?? [7, 7, 7],
      })),
    };
    registerCustomStructurePack(normalized);
    return normalized;
  }

  if (lower.endsWith(".zip")) {
    const entries = unzipSync(bytes);
    const manifestEntry = entries["manifest.json"] ?? entries["pack.json"];
    if (!manifestEntry) {
      throw new Error("ZIP 結構包內找不到 manifest.json");
    }
    const parsed = JSON.parse(new TextDecoder().decode(manifestEntry)) as Omit<
      StructurePackBundle,
      "structures"
    > & {
      structures: Array<StructureDefinition & { nbtFile?: string }>;
    };
    const structures: StructureDefinition[] = parsed.structures.map((s) => {
      let nbtBase64 = s.nbtBase64;
      const nbtPath = s.nbtFile ?? `structures/${s.id}.nbt`;
      if (!nbtBase64 && entries[nbtPath]) {
        nbtBase64 = bytesToBase64(entries[nbtPath]);
      }
      return {
        ...s,
        nbtBase64,
        generatorMode: nbtBase64 ? "nbt_template" : s.generatorMode ?? "procedural",
        dimensions: s.dimensions ?? [7, 7, 7],
      };
    });
    const normalized: StructurePackBundle = {
      formatVersion: "1.0",
      packId: parsed.packId || `zip-${Date.now()}`,
      packName: parsed.packName || filename.replace(/\.zip$/i, ""),
      author: parsed.author,
      minecraftVersion: parsed.minecraftVersion ?? mcVersion,
      createdAt: parsed.createdAt ?? Date.now(),
      structures,
    };
    registerCustomStructurePack(normalized);
    return normalized;
  }

  if (lower.endsWith(".nbt")) {
    const parsed = parseStructureNbt(bytes);
    const baseName = filename.replace(/\.nbt$/i, "").replace(/[^a-zA-Z0-9_-]+/g, "_").toLowerCase();
    const id = `nbt_${baseName}_${Math.abs(Date.now() % 10000)}`;
    const def: StructureDefinition = {
      id,
      label: filename.replace(/\.nbt$/i, ""),
      labelEn: filename.replace(/\.nbt$/i, ""),
      description: `匯入自 ${filename} (${parsed.size.join("×")})`,
      category: "residential",
      tags: ["自訂", "NBT"],
      constraints: {
        loadBearing: true,
        summaryZh: "自訂 NBT 結構（無額外限制）",
      },
      generatorMode: "nbt_template",
      nbtBase64: bytesToBase64(bytes),
      dimensions: parsed.size,
      supportedVersions: [mcVersion],
    };
    const bundle: StructurePackBundle = {
      formatVersion: "1.0",
      packId: `pack-${id}`,
      packName: def.label,
      minecraftVersion: mcVersion,
      createdAt: Date.now(),
      structures: [def],
    };
    registerCustomStructurePack(bundle);
    return bundle;
  }

  throw new Error("僅支援 .json、.zip 或 .nbt 結構檔案");
}
