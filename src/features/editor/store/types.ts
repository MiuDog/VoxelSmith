/** Editor store state, split into per-concern slices that share one Zustand store. */
import type { StateCreator } from "zustand";
import type { cellKey } from "@/engine";
import type { BakeResult, BakeStage, ClusterGeneratorOptions, CoreBrushType, Facing, HistoryEntry, LayerVisibility, MacroCell, MacroGridAnalysis, MeshData, MinecraftVersion, RoofStyle, SeasonMode, SemanticFace, StructurePackBundle, TownDocument, VoxelGrid } from "@/engine";
import type { ControlsConfig } from "@/shared/settings/controlsConfig";
import type { CameraProjection, EditorOperation, StyleBrushSettings, ViewportCursorInfo, ViewportShading } from "@/shared/types/editor";

export type SaveStatus = "idle" | "updating" | "refining" | "saved";

export interface ResourcePackStatus {
  source: "procedural" | "cdn" | "zip";
  loadedCount: number;
  totalCount: number;
  loading: boolean;
}

export interface DocumentSlice {
  doc: TownDocument;
  historyState: {
    past: HistoryEntry[];
    current: HistoryEntry;
    future: HistoryEntry[];
  };
  saveStatus: SaveStatus;
  bakeStage: BakeStage;
  canUndo: boolean;
  canRedo: boolean;
  savedTowns: TownDocument[];
  latestGrid: VoxelGrid | null;
  latestMesh: MeshData | null;
  latestAnalysis: MacroGridAnalysis | null;
  latestBake: BakeResult | null;
  initEditor: (options?: {
    exampleSlug?: string | null;
    townId?: string | null;
    newStyle?: string | null;
    mcVersion?: MinecraftVersion | null;
  }) => Promise<void>;
  setMinecraftVersion: (version: MinecraftVersion) => void;
  setRoofStyle: (roofStyle: RoofStyle) => void;
  jumpHistory: (delta: number) => void;
  clearStyleOverrides: () => void;
  restoreAllFaces: () => void;
  beginBrushStroke: () => void;
  endBrushStroke: () => void;
  undo: () => void;
  redo: () => void;
  rerollSeed: () => void;
  setSeason: (season: SeasonMode) => void;
  renameTown: (name: string) => void;
  /** Replace the open document (e.g. one read from a local .voxelsmith file). */
  openDocument: (doc: TownDocument) => void;
  createNewTown: (mcVersion?: MinecraftVersion) => void;
  loadSavedTown: (id: string) => Promise<void>;
  dispose: () => void;
}

export interface ToolsSlice {
  activeOperation: EditorOperation;
  selectedStructure: CoreBrushType | string;
  moveSourceCell: { cx: number; cy: number; cz: number } | null;
  selectedCellKeys: string[];
  boxSelectAnchor: { cx: number; cy: number; cz: number } | null;
  clipboardCells: MacroCell[];
  constraintToast: string | null;
  /** Size of the rectangle being dragged with Place / Erase, for the on-screen hint. */
  rectPreview: { op: "place" | "erase_block" | "select" | "move"; w: number; d: number; count: number; skipped: number } | null;
  /** Selects every cell standing in the given columns (any height); `additive` keeps the current selection. */
  selectColumns: (columns: Array<{ cx: number; cz: number }>, additive: boolean) => void;
  setRectPreview: (preview: ToolsSlice["rectPreview"]) => void;
  /**
   * Places (selected structure) or erases every cell of a dragged rectangle as
   * one undo step. Occupied / empty cells and cells against the structure rules
   * are skipped; a toast says how many.
   */
  applyRectOperation: (
    op: "place" | "erase_block",
    cells: Array<{ cx: number; cy: number; cz: number }>
  ) => { applied: number; skipped: number };
  setActiveOperation: (op: EditorOperation) => void;
  setSelectedStructure: (structure: CoreBrushType | string) => void;
  cancelMove: () => void;
  selectAllCells: () => void;
  clearSelection: () => void;
  deleteSelectedCells: () => void;
  rotateSelectedCells: (clockwise?: boolean) => void;
  nudgeSelectedCells: (dx: number, dy: number, dz: number) => void;
  copySelectedCells: () => void;
  pasteClipboardCells: () => void;
  duplicateSelectedCells: () => void;
  clearConstraintToast: () => void;
  handleBlockClick: (target: {
    cx: number;
    cy: number;
    cz: number;
    facing?: Facing;
    shiftKey?: boolean;
    ctrlKey?: boolean;
  }) => void;
  handleEraseFace: (target: { cx: number; cy: number; cz: number; face: SemanticFace }) => void;
}

export interface StructuresSlice {
  clusterOptions: ClusterGeneratorOptions;
  customStructureVersion: number;
  setClusterOptions: (patch: Partial<ClusterGeneratorOptions>) => void;
  runClusterGenerator: (centerOverride?: { cx: number; cy: number; cz: number }) => void;
  importStructurePack: (filename: string, bytes: Uint8Array) => StructurePackBundle;
  exportSelectedStructurePack: (format: "json" | "zip") => void;
}

export interface StyleSlice {
  styleBrush: StyleBrushSettings;
  setStyleBrush: (patch: Partial<StyleBrushSettings>) => void;
  handleStyleBrushStroke: (target: { cellKey: string; face: SemanticFace }) => void;
  applyStyleBrushToAll: () => void;
  /** Project-wide style (like season): restyles every building, clears per-cell overrides. */
  setProjectStyle: (styleId: string) => void;
}

export interface ViewSlice {
  cameraProjection: CameraProjection;
  viewportShading: ViewportShading;
  showGrid: boolean;
  layers: LayerVisibility;
  cursorInfo: ViewportCursorInfo | null;
  /** Open tab of the project overlay, or null when it is closed. */
  projectOverlay: ProjectOverlayTab | null;
  controlsConfig: ControlsConfig;
  resourcePackStatus: ResourcePackStatus;
  setControlsConfig: (patch: Partial<ControlsConfig>) => void;
  resetControlsConfig: () => void;
  setResourcePackStatus: (status: ResourcePackStatus) => void;
  setCameraProjection: (proj: CameraProjection) => void;
  setViewportShading: (shading: ViewportShading) => void;
  setShowGrid: (show: boolean) => void;
  toggleLayer: (layer: keyof LayerVisibility) => void;
  setCursorInfo: (info: ViewportCursorInfo | null) => void;
  setProjectOverlay: (tab: ProjectOverlayTab | null) => void;
}

export interface ExportSlice {
  exportingFormat: string | null;
  exportTown: (exporterId: string) => Promise<void>;
}

export type EditorState = DocumentSlice &
  ToolsSlice &
  StructuresSlice &
  StyleSlice &
  ViewSlice &
  ExportSlice;

export type EditorSliceCreator<T> = StateCreator<EditorState, [], [], T>;

export type ProjectOverlayTab = "new" | "open" | "recent" | "settings";
