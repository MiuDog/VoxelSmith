/** Editor / viewport UI state types shared by the store, renderer and editor components. */
import type { CoreBrushType, SemanticFace, StylePaintScope } from "@/engine/core/types";

export type ToolType = CoreBrushType | 'erase';

export type EditorOperation =
  | 'select'
  | 'box_select'
  | 'place'
  | 'move'
  | 'rotate'
  | 'erase_block'
  | 'erase_face'
  | 'paint_style'
  | 'generate_cluster';

export type CameraNavMode = 'orbit' | 'fly';

export type CameraProjection = 'perspective' | 'orthographic';

export type ViewportShading = 'lit' | 'wireframe';

export type CameraViewPreset = 'iso' | 'top' | 'front' | 'right' | 'back' | 'left';

export interface ViewportCursorInfo {
  wx: number;
  wy: number;
  wz: number;
  cx?: number;
  cy?: number;
  cz?: number;
  face?: SemanticFace;
  constraintError?: string;
}

export interface StyleBrushSettings {
  styleId: string;
  paletteId?: string;
  scope: StylePaintScope;
}
