export type ControlPresetId = "voxelsmith" | "blender" | "classic_orbit";
export type RotateMouseButton = "right" | "middle" | "left";
export type PanBindingMode = "middle_or_shift_right" | "right" | "middle";

export interface KeyBindings {
  op_select: string;
  op_place: string;
  op_erase_block: string;
  op_erase_face: string;
  op_paint_style: string;
  op_paint_bucket: string;
  op_cluster: string;
  rotate_cw: string;
  delete_selected: string;
  toggle_scope: string;
  toggle_ortho: string;
  toggle_grid: string;
  toggle_wireframe: string;
  reroll_seed: string;
  frame_camera: string;
}

export interface ControlsConfig {
  preset: ControlPresetId;
  rotateButton: RotateMouseButton;
  panBinding: PanBindingMode;
  invertZoom: boolean;
  flySpeed: number;
  /** Multiplier for right-drag view turning (1 = default). */
  lookSensitivity: number;
  /** Multiplier for scroll-wheel zoom (1 = default). */
  zoomSensitivity: number;
  continuousDragPaint: boolean;
  keyBindings: KeyBindings;
  /** Version of the default key layout the saved bindings were made against. */
  bindingsVersion: number;
}

/** Bumped when the default key layout changes in a way old saved bindings would clash with. */
export const CONTROLS_BINDINGS_VERSION = 4;

/** Keys the viewport uses for camera movement; tools can never be bound to them. */
const RESERVED_CAMERA_KEYS = new Set(["w", "a", "s", "d", " ", "shift"]);

export function isReservedCameraKey(key: string): boolean {
  return RESERVED_CAMERA_KEYS.has(key.toLowerCase());
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  op_select: "1",
  op_place: "2",
  op_erase_block: "3",
  op_erase_face: "4",
  op_paint_style: "5",
  op_paint_bucket: "6",
  op_cluster: "7",
  rotate_cw: "r",
  delete_selected: "Delete",
  toggle_scope: "v",
  toggle_ortho: "o",
  toggle_grid: "g",
  toggle_wireframe: "z",
  reroll_seed: "k",
  frame_camera: "f",
};

export const DEFAULT_CONTROLS_CONFIG: ControlsConfig = {
  preset: "voxelsmith",
  rotateButton: "right",
  panBinding: "middle_or_shift_right",
  invertZoom: false,
  flySpeed: 18,
  lookSensitivity: 1,
  zoomSensitivity: 1,
  continuousDragPaint: true,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
  bindingsVersion: CONTROLS_BINDINGS_VERSION,
};

export const CONTROL_PRESETS: Record<
  ControlPresetId,
  { label: string; description: string; patch: Partial<ControlsConfig> }
> = {
  voxelsmith: {
    label: "VoxelSmith / Axiom",
    description: "Left-drag tool · Right-drag rotate · Middle / Shift+Right pan",
    patch: {
      preset: "voxelsmith",
      rotateButton: "right",
      panBinding: "middle_or_shift_right",
      continuousDragPaint: true,
    },
  },
  blender: {
    label: "Blender Style",
    description: "Left-drag tool · Middle-drag rotate · Shift+Middle / Right pan",
    patch: {
      preset: "blender",
      rotateButton: "middle",
      panBinding: "right",
      continuousDragPaint: true,
    },
  },
  classic_orbit: {
    label: "Classic Orbit",
    description: "Left-drag rotate · Left-click tool · Right-drag pan",
    patch: {
      preset: "classic_orbit",
      rotateButton: "left",
      panBinding: "right",
      continuousDragPaint: false,
    },
  },
};

const STORAGE_KEY = "voxelsmith:controls-config:v1";

/**
 * Reads a saved config. Bindings saved against an older default layout are
 * reset (they would clash with the camera keys); mouse settings are kept.
 */
export function parseControlsConfig(raw: string): ControlsConfig {
  const parsed = JSON.parse(raw) as Partial<ControlsConfig>;
  const current = parsed.bindingsVersion === CONTROLS_BINDINGS_VERSION;
  const saved = current ? (parsed.keyBindings ?? {}) : {};
  const keyBindings: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
  for (const k of Object.keys(DEFAULT_KEY_BINDINGS) as Array<keyof KeyBindings>) {
    const v = (saved as Partial<KeyBindings>)[k];
    if (typeof v === "string" && !isReservedCameraKey(v)) keyBindings[k] = v;
  }
  return {
    ...DEFAULT_CONTROLS_CONFIG,
    ...parsed,
    keyBindings,
    bindingsVersion: CONTROLS_BINDINGS_VERSION,
  };
}

export function loadControlsConfig(): ControlsConfig {
  if (typeof localStorage === "undefined") return DEFAULT_CONTROLS_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONTROLS_CONFIG;
    return parseControlsConfig(raw);
  } catch {
    return DEFAULT_CONTROLS_CONFIG;
  }
}

export function saveControlsConfig(cfg: ControlsConfig): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}
