/**
 * Browser-side open / save of local `.voxelsmith` project files.
 *
 * Uses the File System Access API where available (Chrome, Edge, Opera on
 * desktop) so "Save" can write back to the same file the user opened. Other
 * browsers (Firefox, Safari, mobile) fall back to an <input type="file"> picker
 * for opening and a download for saving.
 */
import type { TownDocument } from "@/engine/core/types";
import {
  PROJECT_FILE_EXTENSION,
  PROJECT_FILE_MIME,
  parseProjectFile,
  projectFileName,
  serializeProjectFile,
  type ParsedProjectFile,
} from "@/engine/formats/project/projectFile";

// Minimal typings for the File System Access API (not in lib.dom yet).
interface FsWritable {
  write(data: Blob | BufferSource): Promise<void>;
  close(): Promise<void>;
}
export interface ProjectFileHandle {
  readonly kind: "file";
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FsWritable>;
  queryPermission?(opts: { mode: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(opts: { mode: "read" | "readwrite" }): Promise<PermissionState>;
}
interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}
interface FsWindow {
  showOpenFilePicker?: (opts: {
    types?: PickerType[];
    excludeAcceptAllOption?: boolean;
    multiple?: boolean;
    id?: string;
  }) => Promise<ProjectFileHandle[]>;
  showSaveFilePicker?: (opts: {
    suggestedName?: string;
    types?: PickerType[];
    id?: string;
  }) => Promise<ProjectFileHandle>;
}

const PICKER_ID = "voxelsmith-projects";
const PROJECT_PICKER_TYPES: PickerType[] = [
  {
    description: "VoxelSmith project",
    accept: { [PROJECT_FILE_MIME]: [PROJECT_FILE_EXTENSION], "application/json": [".json"] },
  },
];

function fsWindow(): FsWindow | null {
  return typeof window === "undefined" ? null : (window as unknown as FsWindow);
}

/** True when Save can write back into the opened file (File System Access API). */
export function supportsSaveInPlace(): boolean {
  const w = fsWindow();
  return Boolean(w?.showOpenFilePicker && w?.showSaveFilePicker);
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

export interface OpenedProjectFile extends ParsedProjectFile {
  fileName: string;
  /** Present when the browser lets us save back to this file. */
  handle: ProjectFileHandle | null;
  /** File modification time when read; used to detect saves from elsewhere. */
  lastModified: number;
}

export async function readProjectFile(
  file: File,
  handle: ProjectFileHandle | null = null
): Promise<OpenedProjectFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const baseName = file.name.replace(/\.(voxelsmith\.json|voxelsmith|json)$/i, "");
  const parsed = parseProjectFile(bytes, baseName);
  return { ...parsed, fileName: file.name, handle, lastModified: file.lastModified };
}

function pickWithInput(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener("change", () => finish(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Shows a file picker and reads the chosen project. Resolves null when the user
 * cancels. Throws ProjectFileError for unreadable files.
 */
export async function openProjectFileWithPicker(): Promise<OpenedProjectFile | null> {
  const w = fsWindow();
  if (w?.showOpenFilePicker) {
    try {
      const [handle] = await w.showOpenFilePicker({
        types: PROJECT_PICKER_TYPES,
        multiple: false,
        id: PICKER_ID,
      });
      if (!handle) return null;
      return readProjectFile(await handle.getFile(), handle);
    } catch (err) {
      if (isAbort(err)) return null;
      throw err;
    }
  }
  const file = await pickWithInput(`${PROJECT_FILE_EXTENSION},.json`);
  return file ? readProjectFile(file) : null;
}

/**
 * Picks any supported file (project or schematic). Returns the File plus a
 * writable handle when the browser supports it, so projects can be saved back.
 */
export async function pickAnyFile(accept: Record<string, string[]>, inputAccept: string): Promise<{
  file: File;
  handle: ProjectFileHandle | null;
} | null> {
  const w = fsWindow();
  if (w?.showOpenFilePicker) {
    try {
      const [handle] = await w.showOpenFilePicker({
        types: [{ description: "VoxelSmith project or Minecraft schematic", accept }],
        multiple: false,
        id: PICKER_ID,
      });
      return handle ? { file: await handle.getFile(), handle } : null;
    } catch (err) {
      if (isAbort(err)) return null;
      throw err;
    }
  }
  const file = await pickWithInput(inputAccept);
  return file ? { file, handle: null } : null;
}

/**
 * Reads a project dropped onto the page. With the File System Access API the
 * drop item can give a writable handle, so Save goes back to that file.
 */
export async function readDroppedProjectFile(dt: DataTransfer): Promise<OpenedProjectFile | null> {
  const item = Array.from(dt.items ?? []).find((i) => i.kind === "file");
  const withHandle = item as (DataTransferItem & {
    getAsFileSystemHandle?: () => Promise<ProjectFileHandle | { kind: "directory" } | null>;
  }) | undefined;
  if (withHandle?.getAsFileSystemHandle) {
    try {
      const handle = await withHandle.getAsFileSystemHandle();
      if (handle && handle.kind === "file") {
        return readProjectFile(await (handle as ProjectFileHandle).getFile(), handle as ProjectFileHandle);
      }
    } catch {
      // fall through to plain File
    }
  }
  const file = dt.files?.[0];
  return file ? readProjectFile(file) : null;
}

export function downloadBytes(bytes: Uint8Array, filename: string, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function ensureWritable(handle: ProjectFileHandle): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  const opts = { mode: "readwrite" as const };
  if ((await handle.queryPermission(opts)) === "granted") return true;
  return (await handle.requestPermission(opts)) === "granted";
}

async function writeToHandle(handle: ProjectFileHandle, bytes: Uint8Array): Promise<void> {
  const writable = await handle.createWritable();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await writable.write(copy);
  await writable.close();
}

export type SaveProjectResult =
  | { status: "saved"; method: "handle"; fileName: string; handle: ProjectFileHandle; lastModified: number }
  | { status: "saved"; method: "download"; fileName: string; handle: null; lastModified: number }
  | { status: "cancelled" }
  /** The linked file was changed by another tab or app since it was opened/saved. */
  | { status: "conflict" };

async function modifiedTime(handle: ProjectFileHandle): Promise<number> {
  return (await handle.getFile()).lastModified;
}

/**
 * Saves the project. With a handle (and permission) it overwrites that file;
 * with `saveAs` or no handle it asks for a location (or downloads, when the
 * browser has no save picker).
 */
export async function saveProjectFile(
  doc: TownDocument,
  options: {
    handle?: ProjectFileHandle | null;
    saveAs?: boolean;
    appVersion?: string;
    /** lastModified recorded at open/save; a mismatch returns "conflict". */
    expectedLastModified?: number;
  } = {}
): Promise<SaveProjectResult> {
  const bytes = serializeProjectFile(doc, { appVersion: options.appVersion });

  if (options.handle && !options.saveAs && (await ensureWritable(options.handle))) {
    if (
      options.expectedLastModified !== undefined &&
      (await modifiedTime(options.handle)) !== options.expectedLastModified
    ) {
      return { status: "conflict" };
    }
    await writeToHandle(options.handle, bytes);
    return {
      status: "saved",
      method: "handle",
      fileName: options.handle.name,
      handle: options.handle,
      lastModified: await modifiedTime(options.handle),
    };
  }

  const suggestedName = projectFileName(doc.name);
  const w = fsWindow();
  if (w?.showSaveFilePicker) {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName,
        types: PROJECT_PICKER_TYPES.slice(0, 1).map((t) => ({
          ...t,
          accept: { [PROJECT_FILE_MIME]: [PROJECT_FILE_EXTENSION] },
        })),
        id: PICKER_ID,
      });
      await writeToHandle(handle, bytes);
      return { status: "saved", method: "handle", fileName: handle.name, handle, lastModified: await modifiedTime(handle) };
    } catch (err) {
      if (isAbort(err)) return { status: "cancelled" };
      throw err;
    }
  }

  downloadBytes(bytes, suggestedName, PROJECT_FILE_MIME);
  return { status: "saved", method: "download", fileName: suggestedName, handle: null, lastModified: 0 };
}
