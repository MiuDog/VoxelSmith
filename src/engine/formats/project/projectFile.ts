/**
 * VoxelSmith project file (`.voxelsmith`): the editable, versioned save format.
 *
 * On disk it is a gzip-compressed UTF-8 JSON envelope:
 *
 *   {
 *     "format": "voxelsmith-project",
 *     "formatVersion": 2,
 *     "app": { "name": "VoxelSmith", "version": "0.1.0" },
 *     "savedAt": "2026-12-08T03:40:00.000Z",
 *     "document": { ...TownDocument }
 *   }
 *
 * The reader also accepts the same envelope as plain (uncompressed) JSON, and
 * the legacy unversioned `.voxelsmith.json` files (a bare TownDocument), which
 * are treated as format version 0 and migrated.
 *
 * Versions: v1 = legacy TownDocument; v2 = same envelope, documents converted to the
 * spatial model (`ruleSetId`, archetype cell types, no stored faces). A v2 file may
 * still hold a legacy document (e.g. a saved example preset); `ruleSetId` decides.
 *
 * Changing the document model: bump CURRENT_PROJECT_FORMAT_VERSION and add a
 * migration MIGRATIONS[previousVersion] that upgrades the previous envelope.
 * Never edit an existing migration or reader branch: old files must keep
 * opening. Add a fixture test for each new version.
 */
import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";
import type { SeasonMode, TownDocument } from "@/engine/core/types";
import { convertLegacyDocument } from "@/engine/spatial/townAdapter";

export const PROJECT_FILE_FORMAT = "voxelsmith-project";
export const CURRENT_PROJECT_FORMAT_VERSION = 2;
export const PROJECT_FILE_EXTENSION = ".voxelsmith";
export const PROJECT_FILE_MIME = "application/x-voxelsmith-project";
/** Refuse to expand project files beyond this (guards against gzip bombs). */
export const MAX_PROJECT_JSON_BYTES = 256 * 1024 * 1024;
/** Largest accepted macro-cell edge / story height, in blocks. */
const MAX_GRID_DIMENSION = 64;

export interface ProjectFileEnvelope {
  format: typeof PROJECT_FILE_FORMAT;
  formatVersion: number;
  app?: { name: string; version?: string };
  savedAt?: string;
  document: unknown;
}

export interface ParsedProjectFile {
  document: TownDocument;
  /** Version found in the file before migration (0 = legacy bare document). */
  sourceVersion: number;
  /** True when the file was upgraded from an older format version. */
  migrated: boolean;
  /** User-facing notes about anything the upgrade changed or dropped (Traditional Chinese). */
  warnings: string[];
  savedAt?: string;
}

export type ProjectFileErrorCode = "invalid" | "too_new" | "not_a_project";

export class ProjectFileError extends Error {
  constructor(
    public readonly code: ProjectFileErrorCode,
    message: string
  ) {
    super(message);
    this.name = "ProjectFileError";
  }
}

interface MigrationContext {
  warnings: string[];
  fallbackName?: string;
}

type Migration = (envelope: ProjectFileEnvelope, ctx: MigrationContext) => ProjectFileEnvelope;

/** MIGRATIONS[n] upgrades an envelope of formatVersion n to n + 1. */
const MIGRATIONS: Record<number, Migration> = {
  // v0 (bare TownDocument JSON from the old ".voxelsmith.json" download) -> v1.
  0: (env) => ({ ...env, formatVersion: 1 }),
  // v1 (legacy structure types) -> v2 (spatial model: archetype ids, center-only cells).
  1: (env, ctx) => {
    const { document, warnings } = convertLegacyDocument(normalizeTownDocumentV1(env.document, ctx.fallbackName));
    ctx.warnings.push(...warnings);
    return { ...env, formatVersion: 2, document };
  },
};

const SEASONS: SeasonMode[] = ["spring", "summer", "autumn", "winter"];

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export interface SerializeProjectOptions {
  /** gzip the JSON (default true). Plain JSON is handy for diffs and debugging. */
  compress?: boolean;
  appVersion?: string;
  now?: Date;
}

export function createProjectEnvelope(
  doc: TownDocument,
  options: SerializeProjectOptions = {}
): ProjectFileEnvelope {
  return {
    format: PROJECT_FILE_FORMAT,
    formatVersion: CURRENT_PROJECT_FORMAT_VERSION,
    app: { name: "VoxelSmith", version: options.appVersion },
    savedAt: (options.now ?? new Date()).toISOString(),
    document: doc,
  };
}

export function serializeProjectFile(
  doc: TownDocument,
  options: SerializeProjectOptions = {}
): Uint8Array {
  const envelope = createProjectEnvelope(doc, options);
  if (options.compress === false) {
    return strToU8(JSON.stringify(envelope, null, 2));
  }
  return gzipSync(strToU8(JSON.stringify(envelope)), { level: 6 });
}

function decodeJson(bytes: Uint8Array): unknown {
  let raw = bytes;
  if (isGzip(raw)) {
    // gzip stores the uncompressed size (mod 2^32) in its last 4 bytes.
    const n = raw.length;
    const declared = n >= 18 ? (raw[n - 4] | (raw[n - 3] << 8) | (raw[n - 2] << 16) | (raw[n - 1] << 24)) >>> 0 : 0;
    if (declared > MAX_PROJECT_JSON_BYTES) {
      throw new ProjectFileError("invalid", "The project file is too large to open.");
    }
    try {
      raw = gunzipSync(raw, declared > 0 ? { out: new Uint8Array(declared) } : undefined);
    } catch {
      throw new ProjectFileError("invalid", "The project file is damaged (gzip data could not be read).");
    }
  }
  if (raw.length > MAX_PROJECT_JSON_BYTES) {
    throw new ProjectFileError("invalid", "The project file is too large to open.");
  }
  // Strip a UTF-8 BOM some editors add.
  let text = strFromU8(raw);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  try {
    return JSON.parse(text);
  } catch {
    throw new ProjectFileError("not_a_project", "This file is not a VoxelSmith project (it is not valid JSON).");
  }
}

function looksLikeBareDocument(v: Record<string, unknown>): boolean {
  return "cells" in v || "elements" in v || "terrain" in v;
}

function toEnvelope(parsed: unknown): ProjectFileEnvelope {
  if (!isObject(parsed)) {
    throw new ProjectFileError("not_a_project", "This file is not a VoxelSmith project.");
  }
  if (parsed.format === PROJECT_FILE_FORMAT) {
    const version = parsed.formatVersion;
    if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
      throw new ProjectFileError("invalid", "The project file has an invalid format version.");
    }
    return parsed as unknown as ProjectFileEnvelope;
  }
  if (looksLikeBareDocument(parsed)) {
    return { format: PROJECT_FILE_FORMAT, formatVersion: 0, document: parsed };
  }
  throw new ProjectFileError("not_a_project", "This file is not a VoxelSmith project.");
}

function migrate(envelope: ProjectFileEnvelope, ctx: MigrationContext): ProjectFileEnvelope {
  let env = envelope;
  if (env.formatVersion > CURRENT_PROJECT_FORMAT_VERSION) {
    throw new ProjectFileError(
      "too_new",
      `This project was saved by a newer VoxelSmith (format v${env.formatVersion}; this app reads up to v${CURRENT_PROJECT_FORMAT_VERSION}). Reload the page to get the latest version.`
    );
  }
  while (env.formatVersion < CURRENT_PROJECT_FORMAT_VERSION) {
    const step = MIGRATIONS[env.formatVersion];
    if (!step) {
      throw new ProjectFileError("invalid", `No migration from project format v${env.formatVersion}.`);
    }
    env = step(env, ctx);
  }
  return env;
}

/**
 * Validates a v1 document and fills only required fields that are missing.
 * Optional and unknown fields are kept exactly as written, so a save/open
 * round trip never changes the document.
 */
export function normalizeTownDocumentV1(input: unknown, fallbackName = "Untitled Architecture"): TownDocument {
  if (!isObject(input)) {
    throw new ProjectFileError("invalid", "The project file has no document.");
  }
  const d = input;
  if (d.cells !== undefined && !isObject(d.cells)) {
    throw new ProjectFileError("invalid", "The project file is damaged: \"cells\" must be an object.");
  }
  if (d.elements !== undefined && !Array.isArray(d.elements)) {
    throw new ProjectFileError("invalid", "The project file is damaged: \"elements\" must be a list.");
  }
  const cells = (d.cells ?? {}) as TownDocument["cells"];
  for (const [key, cell] of Object.entries(cells)) {
    if (
      !isObject(cell) ||
      typeof cell.cx !== "number" ||
      typeof cell.cy !== "number" ||
      typeof cell.cz !== "number" ||
      typeof cell.type !== "string"
    ) {
      throw new ProjectFileError("invalid", `The project file is damaged: cell "${key}" is malformed.`);
    }
  }

  (d.elements as unknown[] | undefined)?.forEach((el, i) => {
    const geometry = isObject(el) ? el.geometry : undefined;
    if (!isObject(el) || typeof el.id !== "string" || !isObject(geometry) || typeof geometry.kind !== "string") {
      throw new ProjectFileError("invalid", `The project file is damaged: object #${i + 1} is malformed.`);
    }
  });

  const now = Date.now();
  const grid = d.gridConfig;
  const validDim = (v: unknown) =>
    typeof v === "number" && Number.isInteger(v) && v > 0 && v <= MAX_GRID_DIMENSION;
  if (isObject(grid) && (!validDim(grid.cellSizeXZ) || !validDim(grid.storyHeight))) {
    throw new ProjectFileError("invalid", "The project file is damaged: grid size is out of range.");
  }
  const gridConfig: TownDocument["gridConfig"] =
    isObject(grid)
      ? (grid as unknown as TownDocument["gridConfig"])
      : { cellSizeXZ: 7, storyHeight: 7, overlap: 1 };
  const name = typeof d.name === "string" && d.name.trim() ? d.name.trim() : fallbackName;

  return {
    ...(d as Partial<TownDocument>),
    id: typeof d.id === "string" && d.id ? d.id : "",
    name,
    styleId: typeof d.styleId === "string" ? d.styleId : "none",
    seed: typeof d.seed === "number" && Number.isFinite(d.seed) ? d.seed : 104729,
    gridConfig,
    cells,
    elements: (d.elements ?? []) as TownDocument["elements"],
    season: SEASONS.includes(d.season as SeasonMode) ? (d.season as SeasonMode) : "summer",
    createdAt: typeof d.createdAt === "number" ? d.createdAt : now,
    updatedAt: typeof d.updatedAt === "number" ? d.updatedAt : now,
  };
}

/**
 * Reads a `.voxelsmith` file (gzip or plain JSON envelope) or a legacy
 * `.voxelsmith.json` bare document, migrating it to the current format.
 * Throws ProjectFileError with a user-presentable message on failure.
 */
export function parseProjectFile(bytes: Uint8Array, fallbackName?: string): ParsedProjectFile {
  const envelope = toEnvelope(decodeJson(bytes));
  const sourceVersion = envelope.formatVersion;
  const warnings: string[] = [];
  const current = migrate(envelope, { warnings, fallbackName });
  return {
    document: normalizeTownDocumentV1(current.document, fallbackName),
    sourceVersion,
    migrated: sourceVersion !== CURRENT_PROJECT_FORMAT_VERSION,
    warnings,
    savedAt: typeof current.savedAt === "string" ? current.savedAt : undefined,
  };
}

/** True for file names this module can open as an editable project. */
export function isProjectFileName(filename: string): boolean {
  const lower = filename.toLowerCase();
  return lower.endsWith(PROJECT_FILE_EXTENSION) || lower.endsWith(".json");
}

/** File-system-safe base name for a project, without extension. */
export function projectFileBaseName(name: string): string {
  const cleaned = name
    .normalize("NFKC")
    // Keep letters/numbers from any script (e.g. Chinese names), drop path and shell specials.
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || "voxelsmith-project";
}

export function projectFileName(name: string): string {
  return `${projectFileBaseName(name)}${PROJECT_FILE_EXTENSION}`;
}
