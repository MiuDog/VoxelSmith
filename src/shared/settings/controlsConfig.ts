export type ControlPresetId = "voxelsmith" | "blender" | "classic_orbit";
export type RotateMouseButton = "right" | "middle" | "left";
export type PanBindingMode = "middle_or_shift_right" | "right" | "middle";

export interface KeyBindings {
  op_select: string;
  op_box_select: string;
  op_place: string;
  op_move: string;
  op_rotate: string;
  op_erase_block: string;
  op_erase_face: string;
  op_paint_style: string;
  op_cluster: string;
  rotate_cw: string;
  delete_selected: string;
  toggle_scope: string;
  toggle_fly: string;
  toggle_ortho: string;
  toggle_grid: string;
  toggle_wireframe: string;
  toggle_inspector: string;
  reroll_seed: string;
  frame_camera: string;
}

export interface ControlsConfig {
  preset: ControlPresetId;
  rotateButton: RotateMouseButton;
  panBinding: PanBindingMode;
  invertZoom: boolean;
  flySpeed: number;
  continuousDragPaint: boolean;
  keyBindings: KeyBindings;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  op_select: "q",
  op_box_select: "b",
  op_place: "1",
  op_move: "2",
  op_rotate: "e",
  op_erase_block: "3",
  op_erase_face: "4",
  op_paint_style: "5",
  op_cluster: "7",
  rotate_cw: "r",
  delete_selected: "Delete",
  toggle_scope: "v",
  toggle_fly: "Tab",
  toggle_ortho: "o",
  toggle_grid: "g",
  toggle_wireframe: "z",
  toggle_inspector: "\\",
  reroll_seed: "k",
  frame_camera: "f",
};

export const DEFAULT_CONTROLS_CONFIG: ControlsConfig = {
  preset: "voxelsmith",
  rotateButton: "right",
  panBinding: "middle_or_shift_right",
  invertZoom: false,
  flySpeed: 18,
  continuousDragPaint: true,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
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

export function loadControlsConfig(): ControlsConfig {
  if (typeof localStorage === "undefined") return DEFAULT_CONTROLS_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONTROLS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ControlsConfig>;
    return {
      ...DEFAULT_CONTROLS_CONFIG,
      ...parsed,
      keyBindings: {
        ...DEFAULT_KEY_BINDINGS,
        ...(parsed.keyBindings ?? {}),
      },
    };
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
