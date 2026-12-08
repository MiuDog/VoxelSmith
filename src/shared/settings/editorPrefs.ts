/** Editor preferences remembered in this browser (controls live in controlsConfig). */
import type { ClusterGeneratorOptions } from "@/engine";
import type { CameraProjection, StyleBrushSettings, ViewportShading } from "@/shared/types/editor";

export interface EditorPrefs {
  showGrid: boolean;
  viewportShading: ViewportShading;
  cameraProjection: CameraProjection;
  styleBrush: StyleBrushSettings;
  clusterOptions: Partial<ClusterGeneratorOptions>;
}

const STORAGE_KEY = "voxelsmith:editor-prefs:v1";

/**
 * Reads saved prefs, keeping only fields with a valid shape; anything missing
 * or malformed falls back to the editor's own default (returns a partial).
 */
export function parseEditorPrefs(raw: string): Partial<EditorPrefs> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== "object") return {};
  const p = parsed as Record<string, unknown>;
  const out: Partial<EditorPrefs> = {};
  if (typeof p.showGrid === "boolean") out.showGrid = p.showGrid;
  if (p.viewportShading === "lit" || p.viewportShading === "wireframe") out.viewportShading = p.viewportShading;
  if (p.cameraProjection === "perspective" || p.cameraProjection === "orthographic") {
    out.cameraProjection = p.cameraProjection;
  }
  const b = p.styleBrush as Record<string, unknown> | undefined;
  if (b && typeof b.styleId === "string" && (b.scope === "surface" || b.scope === "volume")) {
    out.styleBrush = {
      styleId: b.styleId,
      paletteId: typeof b.paletteId === "string" ? b.paletteId : undefined,
      scope: b.scope,
    };
  }
  if (p.clusterOptions && typeof p.clusterOptions === "object") {
    out.clusterOptions = p.clusterOptions as Partial<ClusterGeneratorOptions>;
  }
  return out;
}

export function loadEditorPrefs(): Partial<EditorPrefs> {
  if (typeof localStorage === "undefined") return {};
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? parseEditorPrefs(raw) : {};
}

export function saveEditorPrefs(prefs: EditorPrefs): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage full or blocked: preferences just are not remembered.
  }
}
