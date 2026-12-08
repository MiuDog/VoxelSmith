import { TownDocument } from "@/engine/core/types";

export interface TownRepository {
  saveTown(doc: TownDocument): Promise<void>;
  loadTown(id: string): Promise<TownDocument | null>;
  listTowns(): Promise<TownDocument[]>;
  deleteTown(id: string): Promise<void>;
  saveRecoverySnapshot(doc: TownDocument): void;
  loadRecoverySnapshot(): TownDocument | null;
}

/** Extension Seam: Auth adapter (defaults to local-only no-auth). */
export interface AuthAdapter {
  getCurrentUser(): { id: string; label: string } | null;
}

export const NoAuthAdapter: AuthAdapter = {
  getCurrentUser: () => null,
};

/** Extension Seam: Quota adapter (defaults to unlimited local builds). */
export interface QuotaAdapter {
  canPlaceCell(): boolean;
  canExport(): boolean;
}

export const UnlimitedQuotaAdapter: QuotaAdapter = {
  canPlaceCell: () => true,
  canExport: () => true,
};

const DB_NAME = "voxelsmith-towns-v1";
const STORE_NAME = "towns";
const RECOVERY_KEY = "voxelsmith:active-recovery:v1";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export class IndexedDbTownRepository implements TownRepository {
  async saveTown(doc: TownDocument): Promise<void> {
    this.saveRecoverySnapshot(doc);
    const db = await openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(doc);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async loadTown(id: string): Promise<TownDocument | null> {
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(id);
        req.onsuccess = () => resolve((req.result as TownDocument) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async listTowns(): Promise<TownDocument[]> {
    const db = await openDb();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => {
          const list = (req.result as TownDocument[]) ?? [];
          list.sort((a, b) => b.updatedAt - a.updatedAt);
          resolve(list);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async deleteTown(id: string): Promise<void> {
    const db = await openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  saveRecoverySnapshot(doc: TownDocument): void {
    if (typeof sessionStorage === "undefined") return;
    try {
      sessionStorage.setItem(RECOVERY_KEY, JSON.stringify(doc));
    } catch {
      // ignore storage quota errors
    }
  }

  loadRecoverySnapshot(): TownDocument | null {
    if (typeof sessionStorage === "undefined") return null;
    try {
      const raw = sessionStorage.getItem(RECOVERY_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as TownDocument;
    } catch {
      return null;
    }
  }
}

export const defaultTownRepository: TownRepository = new IndexedDbTownRepository();
