/**
 * Tracks which local `.voxelsmith` file the open project is linked to, and
 * the open / download helpers shared by the home page and the editor
 * (editor-only actions live in projectFileEditorActions.ts).
 *
 * The browser library (IndexedDB) keeps autosaving every edit; the local file
 * only changes when the user saves. "Unsaved" therefore means "the file on
 * disk is behind the editor", not "work will be lost on reload".
 */
import { create } from "zustand";
import {
  PROJECT_FILE_MIME,
  ProjectFileError,
  projectFileName,
  serializeProjectFile,
  type TownDocument,
} from "@/engine";
import { downloadBytes } from "@/platform/browser/download";
import {
  openProjectFileWithPicker,
  readDroppedProjectFile,
  type OpenedProjectFile,
  type ProjectFileHandle,
} from "@/platform/files/localProjectFiles";
import { defaultTownRepository } from "@/platform/persistence/townRepository";

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION;

export interface ProjectFileLink {
  docId: string;
  fileName: string;
  /** null when the browser can only download (no write-back). */
  handle: ProjectFileHandle | null;
  /** doc.updatedAt at the moment of the last open/save (-1: file needs saving, e.g. old format). */
  savedRevision: number;
  /** File modification time at the last open/save, to detect changes from other tabs/apps. */
  fileLastModified?: number;
  savedAt: number;
}

export interface ProjectFileNotice {
  kind: "success" | "error" | "info";
  text: string;
}

interface ProjectFileState {
  link: ProjectFileLink | null;
  busy: boolean;
  notice: ProjectFileNotice | null;
  setNotice: (notice: ProjectFileNotice | null) => void;
}

export const useProjectFileStore = create<ProjectFileState>((set) => ({
  link: null,
  busy: false,
  notice: null,
  setNotice: (notice) => set({ notice }),
}));

function makeId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `arch-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function errorText(err: unknown): string {
  if (err instanceof ProjectFileError) return err.message;
  if (err instanceof DOMException && err.name === "NotAllowedError") {
    return "The browser did not allow access to that file.";
  }
  return err instanceof Error ? err.message : "Could not read or write the file.";
}

/** Link state for the given document, or null if it is not linked to a file. */
export function linkFor(doc: Pick<TownDocument, "id">, link: ProjectFileLink | null): ProjectFileLink | null {
  return link && link.docId === doc.id ? link : null;
}

export function isFileBehind(doc: Pick<TownDocument, "id" | "updatedAt">, link: ProjectFileLink | null): boolean {
  const l = linkFor(doc, link);
  return Boolean(l && l.savedRevision !== doc.updatedAt);
}

/**
 * Stores an opened file in the browser library and links it. If the browser
 * already holds a different copy of the same project, the file is opened as a
 * separate project so neither copy is overwritten (timestamps inside a file
 * are not trusted to decide which one wins).
 */
export async function adoptOpenedProject(opened: OpenedProjectFile): Promise<TownDocument> {
  let doc = opened.document;
  if (!doc.id) {
    doc = { ...doc, id: makeId() };
  } else {
    const existing = await defaultTownRepository.loadTown(doc.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(doc)) {
      doc = { ...doc, id: makeId() };
      useProjectFileStore.getState().setNotice({
        kind: "info",
        text: "This browser has a different copy of this project, so the file was opened as a separate project. Both are kept.",
      });
    }
  }
  await defaultTownRepository.saveTown(doc);
  // If the upgrade dropped anything, never save back over the original file:
  // unlink the handle so the first save goes through Save As / download.
  const lossy = (opened.warnings ?? []).length > 0;
  useProjectFileStore.setState({
    link: {
      docId: doc.id,
      fileName: opened.fileName,
      handle: lossy ? null : opened.handle,
      // An old-format file stays "behind" until it is saved in the current format.
      savedRevision: opened.migrated ? -1 : doc.updatedAt,
      fileLastModified: opened.lastModified,
      savedAt: Date.now(),
    },
  });
  if (opened.migrated) {
    useProjectFileStore.getState().setNotice({
      kind: "info",
      text: lossy
        ? ["這個檔案是舊版格式，已轉換成新的空間模型。", ...(opened.warnings ?? []), "原檔案不會被覆蓋，儲存時會另存成新檔。"].join(" ")
        : "這個檔案是舊版格式，已轉換成新的空間模型，儲存後才會更新檔案。",
    });
  }
  return doc;
}

export async function withBusy<T>(fn: () => Promise<T>): Promise<T | null> {
  const store = useProjectFileStore;
  if (store.getState().busy) return null;
  store.setState({ busy: true });
  try {
    return await fn();
  } catch (err) {
    store.getState().setNotice({ kind: "error", text: errorText(err) });
    return null;
  } finally {
    store.setState({ busy: false });
  }
}

/** Opens a project picker; returns the adopted document (not yet loaded in the editor). */
export function pickAndAdoptProject(): Promise<TownDocument | null> {
  return withBusy(async () => {
    const opened = await openProjectFileWithPicker();
    return opened ? adoptOpenedProject(opened) : null;
  });
}

export function adoptDroppedProject(dt: DataTransfer): Promise<TownDocument | null> {
  return withBusy(async () => {
    const opened = await readDroppedProjectFile(dt);
    return opened ? adoptOpenedProject(opened) : null;
  });
}

/** Downloads any library project as a `.voxelsmith` file (no linking). */
export async function downloadProject(doc: TownDocument): Promise<void> {
  await withBusy(async () => {
    downloadBytes(serializeProjectFile(doc, { appVersion: APP_VERSION }), projectFileName(doc.name), PROJECT_FILE_MIME);
  });
}
