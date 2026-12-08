import type { CustomPackStorage, StructurePackBundle } from "@/engine";

const CUSTOM_PACKS_STORAGE_KEY = "voxelsmith:custom-structure-packs:v1";

/** localStorage-backed persistence for user-imported structure packs. */
export const localStorageCustomPackStorage: CustomPackStorage = {
  load(): StructurePackBundle[] {
    if (typeof localStorage === "undefined") return [];
    try {
      const raw = localStorage.getItem(CUSTOM_PACKS_STORAGE_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw) as StructurePackBundle[];
      return Array.isArray(list) ? list : [];
    } catch {
      // ignore corrupted localStorage
      return [];
    }
  },
  save(packs: StructurePackBundle[]): void {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(CUSTOM_PACKS_STORAGE_KEY, JSON.stringify(packs));
    } catch {
      // ignore storage quota errors
    }
  },
};
