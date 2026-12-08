import { create } from "zustand";
import { localStorageCustomPackStorage } from "@/platform/persistence/customPackStorage";
import { defaultTownRepository } from "@/platform/persistence/townRepository";
import { runExporter } from "@/engine/formats/exporters/exporterRegistry";
import {
  ClusterGeneratorOptions,
  DEFAULT_CLUSTER_OPTIONS,
  generateBuildingCluster,
} from "@/engine/cluster/clusterGenerator";
import { exportTownProjectJson } from "@/engine/formats/importers/fileImporter";
import { createEmptyTownDocument, TownCommandBus } from "@/engine/document/macroGrid";
import { cellKey, parseCellKey } from "@/engine/core/grid";
import { getExamplePreset } from "@/engine/presets/exampleTowns";
import {
  ControlsConfig,
  DEFAULT_CONTROLS_CONFIG,
  loadControlsConfig,
  saveControlsConfig,
} from "@/shared/settings/controlsConfig";
import { solveTown } from "@/engine/pipeline/solveTown";
import { validatePlacement } from "@/engine/structures/constraintValidator";
import {
  exportStructureAsPackBundle,
  exportStructurePackZip,
  getStructureDefinition,
  importStructurePackFile,
  setCustomPackStorage,
} from "@/engine/structures/structureRegistry";
import { getStylePack } from "@/engine/styles/styleRegistry";
import { BakeResult, BakeStage, CoreBrushType, Facing, HistoryEntry, LayerVisibility, MacroCell, MacroGridAnalysis, MeshData, MinecraftVersion, RoofStyle, SeasonMode, SemanticFace, StructurePackBundle, TownDocument, VoxelGrid } from "@/engine/core/types";
import { CameraNavMode, CameraProjection, EditorOperation, StyleBrushSettings, ViewportCursorInfo, ViewportShading } from "@/shared/types/editor";
import { EngineWorkerClient } from "@/workers/workerClient";

// Load user-imported structure packs persisted in this browser.
setCustomPackStorage(localStorageCustomPackStorage);

export type SaveStatus = "idle" | "updating" | "refining" | "saved";

export interface ResourcePackStatus {
  source: "procedural" | "cdn" | "zip";
  loadedCount: number;
  totalCount: number;
  loading: boolean;
}

interface EditorState {
  doc: TownDocument;
  activeOperation: EditorOperation;
  selectedStructure: CoreBrushType | string;
  moveSourceCell: { cx: number; cy: number; cz: number } | null;
  selectedCellKeys: string[];
  boxSelectAnchor: { cx: number; cy: number; cz: number } | null;
  clipboardCells: MacroCell[];
  ignoreConstraints: boolean;
  constraintToast: string | null;
  clusterOptions: ClusterGeneratorOptions;
  customStructureVersion: number;
  styleBrush: StyleBrushSettings;
  cameraNavMode: CameraNavMode;
  cameraProjection: CameraProjection;
  viewportShading: ViewportShading;
  showGrid: boolean;
  layers: LayerVisibility;
  cursorInfo: ViewportCursorInfo | null;
  rightPanelOpen: boolean;
  controlsConfig: ControlsConfig;
  resourcePackStatus: ResourcePackStatus;
  historyState: {
    past: HistoryEntry[];
    current: HistoryEntry;
    future: HistoryEntry[];
  };
  saveStatus: SaveStatus;
  bakeStage: BakeStage;
  exportingFormat: string | null;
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
  setIgnoreConstraints: (ignore: boolean) => void;
  clearConstraintToast: () => void;
  setClusterOptions: (patch: Partial<ClusterGeneratorOptions>) => void;
  runClusterGenerator: (centerOverride?: { cx: number; cy: number; cz: number }) => void;
  importStructurePack: (filename: string, bytes: Uint8Array) => StructurePackBundle;
  exportSelectedStructurePack: (format: "json" | "zip") => void;
  setStyleBrush: (patch: Partial<StyleBrushSettings>) => void;
  setMinecraftVersion: (version: MinecraftVersion) => void;
  setRoofStyle: (roofStyle: RoofStyle) => void;
  setControlsConfig: (patch: Partial<ControlsConfig>) => void;
  resetControlsConfig: () => void;
  setResourcePackStatus: (status: ResourcePackStatus) => void;
  setCameraNavMode: (mode: CameraNavMode) => void;
  setCameraProjection: (proj: CameraProjection) => void;
  setViewportShading: (shading: ViewportShading) => void;
  setShowGrid: (show: boolean) => void;
  toggleLayer: (layer: keyof LayerVisibility) => void;
  setCursorInfo: (info: ViewportCursorInfo | null) => void;
  setRightPanelOpen: (open: boolean) => void;
  jumpHistory: (delta: number) => void;
  clearStyleOverrides: () => void;
  restoreAllFaces: () => void;
  beginBrushStroke: () => void;
  endBrushStroke: () => void;
  handleBlockClick: (target: {
    cx: number;
    cy: number;
    cz: number;
    facing?: Facing;
    shiftKey?: boolean;
    ctrlKey?: boolean;
  }) => void;
  handleEraseFace: (target: { cx: number; cy: number; cz: number; face: SemanticFace }) => void;
  handleStyleBrushStroke: (target: { cellKey: string; face: SemanticFace }) => void;
  applyStyleBrushToAll: () => void;
  undo: () => void;
  redo: () => void;
  rerollSeed: () => void;
  setSeason: (season: SeasonMode) => void;
  renameTown: (name: string) => void;
  createNewTown: (mcVersion?: MinecraftVersion) => void;
  loadSavedTown: (id: string) => Promise<void>;
  downloadProjectJson: () => void;
  exportTown: (exporterId: string) => Promise<void>;
  dispose: () => void;
}

let commandBus: TownCommandBus | null = null;
let workerClient: EngineWorkerClient | null = null;

function makeId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `arch-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export const useEditorStore = create<EditorState>((set, get) => {
  const dispatchSolve = (doc: TownDocument) => {
    const layers = get().layers;
    set({
      doc,
      saveStatus: "updating",
      bakeStage: "none",
      canUndo: commandBus?.canUndo() ?? false,
      canRedo: commandBus?.canRedo() ?? false,
      historyState: commandBus?.getHistory() ?? get().historyState,
    });
    void defaultTownRepository.saveTown(doc).then(async () => {
      const list = await defaultTownRepository.listTowns();
      set({ savedTowns: list });
    });
    workerClient?.solveAndBake(doc, layers);
  };

  return {
    doc: createEmptyTownDocument({
      id: "initial",
      name: "Untitled Architecture",
      styleId: "none",
      minecraftVersion: "1.21.4",
    }),
    activeOperation: "place",
    selectedStructure: "building",
    moveSourceCell: null,
    selectedCellKeys: [],
    boxSelectAnchor: null,
    clipboardCells: [],
    ignoreConstraints: false,
    constraintToast: null,
    clusterOptions: { ...DEFAULT_CLUSTER_OPTIONS },
    customStructureVersion: 0,
    styleBrush: {
      styleId: "medieval",
      paletteId: "woodland",
      scope: "volume",
    },
    cameraNavMode: "orbit",
    cameraProjection: "perspective",
    viewportShading: "lit",
    showGrid: true,
    layers: { terrain: false, structures: true, elements: true },
    cursorInfo: null,
    rightPanelOpen: true,
    controlsConfig: loadControlsConfig(),
    resourcePackStatus: {
      source: "procedural",
      loadedCount: 0,
      totalCount: 0,
      loading: false,
    },
    historyState: {
      past: [],
      current: { id: 0, label: "Initial state", timestamp: 0 },
      future: [],
    },
    saveStatus: "idle",
    bakeStage: "none",
    exportingFormat: null,
    canUndo: false,
    canRedo: false,
    savedTowns: [],
    latestGrid: null,
    latestMesh: null,
    latestAnalysis: null,
    latestBake: null,

    initEditor: async (options = {}) => {
      if (!workerClient) {
        workerClient = new EngineWorkerClient({
          onSolved: ({ grid, analysis, mesh }) => {
            set({
              latestGrid: grid,
              latestAnalysis: analysis,
              latestMesh: mesh,
              saveStatus: mesh.quadCount > 0 ? "refining" : "saved",
            });
          },
          onBakedStage: ({ result }) => {
            set({
              latestBake: result,
              bakeStage: result.stage,
              saveStatus: result.stage === "refined" ? "saved" : "refining",
            });
          },
          onError: () => {
            set({ saveStatus: "saved" });
          },
        });
      }

      const savedTowns = await defaultTownRepository.listTowns();

      if (options.townId) {
        const loaded = await defaultTownRepository.loadTown(options.townId);
        if (loaded) {
          commandBus = new TownCommandBus(loaded);
          set({ activeOperation: "place", moveSourceCell: null, savedTowns });
          dispatchSolve(loaded);
          return;
        }
      }

      if (options.newStyle) {
        const isNone = options.newStyle === "none";
        const pack = isNone ? null : getStylePack(options.newStyle);
        const fresh = createEmptyTownDocument({
          id: makeId(),
          name: pack ? `${pack.displayName} Build` : "Architecture Project",
          styleId: pack ? pack.id : "none",
          paletteId: pack?.palettes[0]?.id,
          minecraftVersion: options.mcVersion ?? "1.21.4",
        });
        commandBus = new TownCommandBus(fresh);
        set({
          doc: fresh,
          activeOperation: "place",
          selectedStructure: "building",
          moveSourceCell: null,
          saveStatus: "idle",
          latestGrid: null,
          latestMesh: null,
          latestAnalysis: null,
          latestBake: null,
          savedTowns,
        });
        return;
      }

      if (options.exampleSlug) {
        const preset = getExamplePreset(options.exampleSlug);
        if (preset) {
          const cloned: TownDocument = {
            ...preset.document,
            id: makeId(),
            name: `${preset.title} Remix`,
            minecraftVersion: options.mcVersion ?? "1.21.4",
            gridConfig: { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
            cells: { ...preset.document.cells },
            elements: [...preset.document.elements],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          commandBus = new TownCommandBus(cloned);
          set({ activeOperation: "place", moveSourceCell: null, savedTowns });
          dispatchSolve(cloned);
          return;
        }
      }

      if (options.mcVersion) {
        const fresh = createEmptyTownDocument({
          id: makeId(),
          name: `Architecture (${options.mcVersion})`,
          styleId: "none",
          minecraftVersion: options.mcVersion,
        });
        commandBus = new TownCommandBus(fresh);
        set({
          doc: fresh,
          activeOperation: "place",
          selectedStructure: "building",
          moveSourceCell: null,
          saveStatus: "idle",
          latestGrid: null,
          latestMesh: null,
          latestAnalysis: null,
          latestBake: null,
          savedTowns,
        });
        return;
      }

      const recovered = defaultTownRepository.loadRecoverySnapshot();
      if (
        recovered &&
        (Object.keys(recovered.cells).length > 0 || recovered.elements.length > 0)
      ) {
        commandBus = new TownCommandBus(recovered);
        set({ activeOperation: "place", moveSourceCell: null, savedTowns });
        dispatchSolve(recovered);
        return;
      }

      const fresh = createEmptyTownDocument({
        id: makeId(),
        name: "Architecture Project",
        styleId: "none",
        minecraftVersion: "1.21.4",
      });
      commandBus = new TownCommandBus(fresh);
      set({
        doc: fresh,
        activeOperation: "place",
        selectedStructure: "building",
        moveSourceCell: null,
        saveStatus: "idle",
        latestGrid: null,
        latestMesh: null,
        latestAnalysis: null,
        latestBake: null,
        savedTowns,
      });
    },

    setActiveOperation: (op) =>
      set({
        activeOperation: op,
        moveSourceCell: op === "move" ? get().moveSourceCell : null,
        boxSelectAnchor: op === "box_select" ? get().boxSelectAnchor : null,
        constraintToast: null,
      }),

    setSelectedStructure: (structure) =>
      set({ selectedStructure: structure, activeOperation: "place", constraintToast: null }),

    cancelMove: () => set({ moveSourceCell: null, boxSelectAnchor: null }),

    selectAllCells: () => {
      const keys = Object.keys(get().doc.cells);
      set({ selectedCellKeys: keys });
    },

    clearSelection: () => set({ selectedCellKeys: [], boxSelectAnchor: null, moveSourceCell: null }),

    deleteSelectedCells: () => {
      if (!commandBus) return;
      const keys = get().selectedCellKeys;
      if (keys.length === 0) return;
      const res = commandBus.removeCells(keys);
      set({ selectedCellKeys: [] });
      if (res.changed) dispatchSolve(res.doc);
    },

    rotateSelectedCells: (clockwise = true) => {
      if (!commandBus) return;
      const keys = get().selectedCellKeys;
      if (keys.length === 0) return;
      const res = commandBus.rotateCells(keys, clockwise);
      if (res.changed) {
        set({ selectedCellKeys: res.rotatedKeys });
        dispatchSolve(res.doc);
      }
    },

    nudgeSelectedCells: (dx, dy, dz) => {
      if (!commandBus) return;
      const keys = get().selectedCellKeys;
      if (keys.length === 0) return;
      const res = commandBus.moveCells(keys, dx, dy, dz);
      if (res.changed) {
        set({ selectedCellKeys: res.movedKeys });
        dispatchSolve(res.doc);
      }
    },

    copySelectedCells: () => {
      const { doc, selectedCellKeys } = get();
      const cells = selectedCellKeys
        .map((k) => doc.cells[k])
        .filter(Boolean)
        .map((c) => ({ ...c }));
      if (cells.length > 0) {
        set({ clipboardCells: cells });
      }
    },

    pasteClipboardCells: () => {
      if (!commandBus) return;
      const clip = get().clipboardCells;
      if (clip.length === 0) return;
      const shifted = clip.map((c) => ({
        ...c,
        cx: c.cx + 1,
        cz: c.cz + 1,
      }));
      const res = commandBus.pasteCells(shifted);
      if (res.changed) {
        set({ selectedCellKeys: res.pastedKeys, clipboardCells: shifted });
        dispatchSolve(res.doc);
      }
    },

    duplicateSelectedCells: () => {
      get().copySelectedCells();
      get().pasteClipboardCells();
    },

    setIgnoreConstraints: (ignore) => set({ ignoreConstraints: ignore, constraintToast: null }),

    clearConstraintToast: () => set({ constraintToast: null }),

    setClusterOptions: (patch) =>
      set((s) => ({ clusterOptions: { ...s.clusterOptions, ...patch } })),

    runClusterGenerator: (centerOverride) => {
      if (!commandBus) return;
      const opts = centerOverride
        ? {
            ...get().clusterOptions,
            centerCx: centerOverride.cx,
            centerCy: centerOverride.cy,
            centerCz: centerOverride.cz,
          }
        : get().clusterOptions;
      const result = generateBuildingCluster(get().doc, opts);
      const res = commandBus.applyCluster(result.cells, {
        clearExisting: opts.clearExisting,
        styleId: result.recommendedStyleId,
        label: `Cluster (${opts.preset}: ${result.placedCount} blocks)`,
      });
      if (res.changed) {
        set({
          selectedCellKeys: result.cells.map((c) => cellKey(c.cx, c.cy, c.cz)),
          constraintToast:
            result.placedCount === 0
              ? "無法在此位置生成符合限制的建築群，請嘗試清空或更換位置。"
              : null,
        });
        dispatchSolve(res.doc);
      }
    },

    importStructurePack: (filename, bytes) => {
      const bundle = importStructurePackFile(
        filename,
        bytes,
        get().doc.minecraftVersion ?? "1.21.4"
      );
      set((s) => ({
        customStructureVersion: s.customStructureVersion + 1,
        selectedStructure: bundle.structures[0]?.id ?? s.selectedStructure,
        activeOperation: "place",
      }));
      return bundle;
    },

    exportSelectedStructurePack: (format) => {
      const { doc, selectedCellKeys, selectedStructure } = get();
      const targetCell =
        selectedCellKeys.length > 0 ? doc.cells[selectedCellKeys[0]] : undefined;
      const typeId = targetCell?.type ?? selectedStructure;
      const def = getStructureDefinition(typeId, doc.customStructures);
      if (!def) return;

      const tempDoc: TownDocument = {
        ...createEmptyTownDocument({
          id: "export-sample",
          name: def.label,
          styleId: doc.styleId,
          paletteId: doc.paletteId,
          minecraftVersion: doc.minecraftVersion,
        }),
        customStructures: doc.customStructures,
        cells: {
          "0,0,0": {
            cx: 0,
            cy: 0,
            cz: 0,
            type: typeId,
            rotation: targetCell?.rotation ?? 0,
            variantSeed: targetCell?.variantSeed ?? 1,
          },
        },
      };
      const { grid } = solveTown(tempDoc);
      const bundle = exportStructureAsPackBundle(
        def,
        grid,
        doc.minecraftVersion ?? "1.21.4"
      );

      if (typeof document === "undefined") return;
      const bytes =
        format === "zip"
          ? exportStructurePackZip(bundle)
          : new TextEncoder().encode(JSON.stringify(bundle, null, 2));
      const blob = new Blob([new Uint8Array(bytes)], {
        type: format === "zip" ? "application/zip" : "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${def.id}.structure-pack.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    },

    setStyleBrush: (patch) =>
      set((state) => ({
        styleBrush: { ...state.styleBrush, ...patch },
      })),

    setMinecraftVersion: (version) => {
      if (!commandBus) return;
      const next = commandBus.updateMeta({ minecraftVersion: version });
      dispatchSolve(next);
    },

    setRoofStyle: (roofStyle) => {
      if (!commandBus) return;
      const next = commandBus.updateMeta({ roofStyle });
      dispatchSolve(next);
    },

    setControlsConfig: (patch) => {
      const next: ControlsConfig = {
        ...get().controlsConfig,
        ...patch,
        keyBindings: {
          ...get().controlsConfig.keyBindings,
          ...(patch.keyBindings ?? {}),
        },
      };
      saveControlsConfig(next);
      set({ controlsConfig: next });
    },

    resetControlsConfig: () => {
      saveControlsConfig(DEFAULT_CONTROLS_CONFIG);
      set({ controlsConfig: DEFAULT_CONTROLS_CONFIG });
    },

    setResourcePackStatus: (status) => set({ resourcePackStatus: status }),

    setCameraNavMode: (mode) => set({ cameraNavMode: mode }),

    setCameraProjection: (proj) => set({ cameraProjection: proj }),

    setViewportShading: (shading) => set({ viewportShading: shading }),

    setShowGrid: (show) => set({ showGrid: show }),

    toggleLayer: (layer) => {
      const nextLayers = {
        ...get().layers,
        [layer]: !get().layers[layer],
      };
      set({ layers: nextLayers, saveStatus: "updating", bakeStage: "none" });
      workerClient?.solveAndBake(get().doc, nextLayers);
    },

    setCursorInfo: (info) => set({ cursorInfo: info }),

    setRightPanelOpen: (open) => set({ rightPanelOpen: open }),

    jumpHistory: (delta) => {
      if (!commandBus) return;
      const target = commandBus.jumpToHistory(delta);
      if (target) dispatchSolve(target);
    },

    clearStyleOverrides: () => {
      if (!commandBus) return;
      const next = commandBus.clearStyleOverrides();
      dispatchSolve(next);
    },

    restoreAllFaces: () => {
      if (!commandBus) return;
      const next = commandBus.restoreAllFaces();
      dispatchSolve(next);
    },

    beginBrushStroke: () => {
      commandBus?.beginBatch();
    },

    endBrushStroke: () => {
      commandBus?.endBatch();
    },

    handleBlockClick: (target) => {
      if (!commandBus) return;
      const {
        activeOperation,
        selectedStructure,
        moveSourceCell,
        selectedCellKeys,
        boxSelectAnchor,
        ignoreConstraints,
        doc,
      } = get();

      if (activeOperation === "select") {
        const k = cellKey(target.cx, target.cy, target.cz);
        if (!doc.cells[k]) {
          if (!target.shiftKey && !target.ctrlKey) {
            set({ selectedCellKeys: [] });
          }
          return;
        }
        if (target.shiftKey || target.ctrlKey) {
          const exists = selectedCellKeys.includes(k);
          set({
            selectedCellKeys: exists
              ? selectedCellKeys.filter((x) => x !== k)
              : [...selectedCellKeys, k],
          });
        } else {
          set({ selectedCellKeys: [k] });
        }
        return;
      }

      if (activeOperation === "box_select") {
        if (!boxSelectAnchor) {
          set({ boxSelectAnchor: { cx: target.cx, cy: target.cy, cz: target.cz } });
          return;
        }
        const minX = Math.min(boxSelectAnchor.cx, target.cx);
        const maxX = Math.max(boxSelectAnchor.cx, target.cx);
        const minY = Math.min(boxSelectAnchor.cy, target.cy);
        const maxY = Math.max(boxSelectAnchor.cy, target.cy);
        const minZ = Math.min(boxSelectAnchor.cz, target.cz);
        const maxZ = Math.max(boxSelectAnchor.cz, target.cz);
        const inside: string[] = [];
        for (const [k, c] of Object.entries(doc.cells)) {
          if (
            c.cx >= minX &&
            c.cx <= maxX &&
            c.cy >= minY &&
            c.cy <= maxY &&
            c.cz >= minZ &&
            c.cz <= maxZ
          ) {
            inside.push(k);
          }
        }
        set({
          boxSelectAnchor: null,
          selectedCellKeys: target.shiftKey
            ? Array.from(new Set([...selectedCellKeys, ...inside]))
            : inside,
        });
        return;
      }

      if (activeOperation === "rotate") {
        const k = cellKey(target.cx, target.cy, target.cz);
        const targetKeys =
          selectedCellKeys.length > 0 ? selectedCellKeys : doc.cells[k] ? [k] : [];
        if (targetKeys.length === 0) return;
        const res = commandBus.rotateCells(targetKeys, !target.shiftKey);
        if (res.changed) {
          if (selectedCellKeys.length > 0) {
            set({ selectedCellKeys: res.rotatedKeys });
          }
          dispatchSolve(res.doc);
        }
        return;
      }

      if (activeOperation === "generate_cluster") {
        get().runClusterGenerator({ cx: target.cx, cy: target.cy, cz: target.cz });
        return;
      }

      if (activeOperation === "erase_block") {
        const k = cellKey(target.cx, target.cy, target.cz);
        const res = commandBus.eraseCell(target.cx, target.cy, target.cz);
        if (res.changed) {
          set({ selectedCellKeys: selectedCellKeys.filter((x) => x !== k) });
          dispatchSolve(res.doc);
        }
        return;
      }

      if (activeOperation === "move") {
        if (selectedCellKeys.length > 1) {
          const anchor = parseCellKey(selectedCellKeys[0]);
          const res = commandBus.moveCells(
            selectedCellKeys,
            target.cx - anchor[0],
            target.cy - anchor[1],
            target.cz - anchor[2]
          );
          if (res.changed) {
            set({ selectedCellKeys: res.movedKeys });
            dispatchSolve(res.doc);
          }
          return;
        }
        if (!moveSourceCell) {
          set({ moveSourceCell: { cx: target.cx, cy: target.cy, cz: target.cz } });
          return;
        }
        const res = commandBus.moveCell(moveSourceCell, target);
        set({ moveSourceCell: null });
        if (res.changed) dispatchSolve(res.doc);
        return;
      }

      if (activeOperation === "place") {
        const check = validatePlacement(
          doc,
          target.cx,
          target.cy,
          target.cz,
          selectedStructure,
          { ignoreConstraints }
        );
        if (!check.valid) {
          set({ constraintToast: check.reasons[0] ?? "此結構不符合放置限制" });
          return;
        }
        set({ constraintToast: null });
        const customDef = getStructureDefinition(selectedStructure, doc.customStructures);
        const res = commandBus.placeCell({
          cx: target.cx,
          cy: target.cy,
          cz: target.cz,
          type: selectedStructure,
          facing: target.facing,
          customStructure:
            customDef?.generatorMode === "nbt_template" ? customDef : undefined,
        });
        if (res.changed) dispatchSolve(res.doc);
      }
    },

    handleEraseFace: (target) => {
      if (!commandBus) return;
      const res = commandBus.setCellFaceMode(
        target.cx,
        target.cy,
        target.cz,
        target.face,
        "erased"
      );
      if (res.changed) dispatchSolve(res.doc);
    },

    handleStyleBrushStroke: (target) => {
      if (!commandBus) return;
      const brush = get().styleBrush;
      const entry = { styleId: brush.styleId, paletteId: brush.paletteId };
      const key =
        brush.scope === "surface"
          ? `face:${target.cellKey}:${target.face}`
          : `cell:${target.cellKey}`;
      const clearFacesForCell =
        brush.scope === "volume" ? target.cellKey : undefined;
      const res = commandBus.setStyleOverride(key, entry, clearFacesForCell);
      if (!res.changed) return;
      dispatchSolve(res.doc);
    },

    applyStyleBrushToAll: () => {
      if (!commandBus) return;
      const brush = get().styleBrush;
      if (brush.styleId === "none") {
        const next = commandBus.updateMeta({
          styleId: "none",
          paletteId: undefined,
          styleOverrides: undefined,
        });
        dispatchSolve(next);
        return;
      }
      const pack = getStylePack(brush.styleId);
      const next = commandBus.updateMeta({
        styleId: pack.id,
        paletteId: brush.paletteId ?? pack.palettes[0]?.id,
        styleOverrides: undefined,
      });
      dispatchSolve(next);
    },

    undo: () => {
      if (!commandBus) return;
      const prev = commandBus.undo();
      if (prev) dispatchSolve(prev);
    },

    redo: () => {
      if (!commandBus) return;
      const next = commandBus.redo();
      if (next) dispatchSolve(next);
    },

    rerollSeed: () => {
      if (!commandBus) return;
      const doc = commandBus.updateMeta({
        seed: Math.floor(Math.random() * 999999) + 1,
      });
      dispatchSolve(doc);
    },

    setSeason: (season) => {
      if (!commandBus) return;
      const doc = commandBus.updateMeta({ season });
      set({ doc });
      void defaultTownRepository.saveTown(doc);
    },

    renameTown: (name) => {
      if (!commandBus) return;
      const doc = commandBus.updateMeta({ name });
      set({ doc });
      void defaultTownRepository.saveTown(doc);
    },

    createNewTown: (mcVersion = "1.21.4") => {
      const fresh = createEmptyTownDocument({
        id: makeId(),
        name: `Architecture (${mcVersion})`,
        styleId: "none",
        minecraftVersion: mcVersion,
      });
      commandBus = new TownCommandBus(fresh);
      set({
        doc: fresh,
        activeOperation: "place",
        selectedStructure: "building",
        moveSourceCell: null,
        saveStatus: "idle",
        latestGrid: null,
        latestMesh: null,
        latestAnalysis: null,
        latestBake: null,
      });
    },

    loadSavedTown: async (id) => {
      const loaded = await defaultTownRepository.loadTown(id);
      if (!loaded) return;
      commandBus = new TownCommandBus(loaded);
      set({ activeOperation: "place", moveSourceCell: null });
      dispatchSolve(loaded);
    },

    downloadProjectJson: () => {
      const { doc } = get();
      const bytes = exportTownProjectJson(doc);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName =
        doc.name
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, "-")
          .replace(/^-|-$/g, "") || "voxelsmith-project";
      a.href = url;
      a.download = `${safeName}.voxelsmith.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    exportTown: async (exporterId) => {
      const { latestGrid, doc } = get();
      if (!latestGrid) return;
      set({ exportingFormat: exporterId });

      await new Promise((r) => setTimeout(r, 420));

      const result = runExporter(exporterId, {
        grid: latestGrid,
        townName: doc.name,
        styleId: doc.styleId,
        minecraftVersion: doc.minecraftVersion ?? "1.21.4",
      });

      const copy = new Uint8Array(result.bytes.byteLength);
      copy.set(result.bytes);
      const blob = new Blob([copy.buffer], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      set({ exportingFormat: null });
    },

    dispose: () => {
      workerClient?.dispose();
      workerClient = null;
    },
  };
});
