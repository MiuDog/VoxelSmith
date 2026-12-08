/** Document lifecycle, history, persistence and solve results. */
import { createEmptyTownDocument, getExamplePreset, getStylePack, TownCommandBus } from "@/engine";
import type { TownDocument } from "@/engine";
import {
  beginDocumentSwitch,
  cancelPendingSolve,
  createDispatchSolve,
  invalidateDocumentLoads,
  makeId,
  runtime,
} from "./runtime";
import { defaultTownRepository } from "@/platform/persistence/townRepository";
import { EngineWorkerClient } from "@/workers/workerClient";
import type { EditorSliceCreator, DocumentSlice } from "./types";

export const createDocumentSlice: EditorSliceCreator<DocumentSlice> = (set, get) => {
  const dispatchSolve = createDispatchSolve(set, get);
  return {
    doc: createEmptyTownDocument({
      id: "initial",
      name: "Untitled Architecture",
      styleId: "none",
      minecraftVersion: "1.21.4",
    }),

    historyState: {
      past: [],
      current: { id: 0, label: "Initial state", timestamp: 0 },
      future: [],
    },

    saveStatus: "idle",

    bakeStage: "none",

    canUndo: false,

    canRedo: false,

    savedTowns: [],

    latestGrid: null,

    latestMesh: null,

    latestAnalysis: null,

    latestBake: null,

    initEditor: async (options = {}) => {
      if (!runtime.workerClient) {
        runtime.workerClient = new EngineWorkerClient({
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

      const isStale = beginDocumentSwitch();
      const savedTowns = await defaultTownRepository.listTowns();
      if (isStale()) return;

      if (options.townId) {
        const loaded = await defaultTownRepository.loadTown(options.townId);
        if (isStale()) return;
        if (loaded) {
          runtime.commandBus = new TownCommandBus(loaded);
          set({
            activeOperation: "place",
            moveSourceCell: null,
            savedTowns,
            latestGrid: null,
            latestMesh: null,
            latestAnalysis: null,
            latestBake: null,
          });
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
        cancelPendingSolve();
        runtime.commandBus = new TownCommandBus(fresh);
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
          runtime.commandBus = new TownCommandBus(cloned);
          set({
            activeOperation: "place",
            moveSourceCell: null,
            savedTowns,
            latestGrid: null,
            latestMesh: null,
            latestAnalysis: null,
            latestBake: null,
          });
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
        cancelPendingSolve();
        runtime.commandBus = new TownCommandBus(fresh);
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
        runtime.commandBus = new TownCommandBus(recovered);
        set({
          activeOperation: "place",
          moveSourceCell: null,
          savedTowns,
          latestGrid: null,
          latestMesh: null,
          latestAnalysis: null,
          latestBake: null,
        });
        dispatchSolve(recovered);
        return;
      }

      const fresh = createEmptyTownDocument({
        id: makeId(),
        name: "Architecture Project",
        styleId: "none",
        minecraftVersion: "1.21.4",
      });
      cancelPendingSolve();
      runtime.commandBus = new TownCommandBus(fresh);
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

    setMinecraftVersion: (version) => {
      if (!runtime.commandBus) return;
      const next = runtime.commandBus.updateMeta({ minecraftVersion: version });
      dispatchSolve(next);
    },

    setRoofStyle: (roofStyle) => {
      if (!runtime.commandBus) return;
      const next = runtime.commandBus.updateMeta({ roofStyle });
      dispatchSolve(next);
    },

    jumpHistory: (delta) => {
      if (!runtime.commandBus) return;
      const target = runtime.commandBus.jumpToHistory(delta);
      if (target) dispatchSolve(target);
    },

    clearStyleOverrides: () => {
      if (!runtime.commandBus) return;
      const next = runtime.commandBus.clearStyleOverrides();
      dispatchSolve(next);
    },

    restoreAllFaces: () => {
      if (!runtime.commandBus) return;
      const next = runtime.commandBus.restoreAllFaces();
      dispatchSolve(next);
    },

    beginBrushStroke: () => {
      runtime.commandBus?.beginBatch();
    },

    endBrushStroke: () => {
      runtime.commandBus?.endBatch();
    },

    undo: () => {
      if (!runtime.commandBus) return;
      const prev = runtime.commandBus.undo();
      if (prev) dispatchSolve(prev);
    },

    redo: () => {
      if (!runtime.commandBus) return;
      const next = runtime.commandBus.redo();
      if (next) dispatchSolve(next);
    },

    rerollSeed: () => {
      if (!runtime.commandBus) return;
      const doc = runtime.commandBus.updateMeta({
        seed: Math.floor(Math.random() * 999999) + 1,
      });
      dispatchSolve(doc);
    },

    setSeason: (season) => {
      if (!runtime.commandBus) return;
      const doc = runtime.commandBus.updateMeta({ season });
      set({ doc });
      void defaultTownRepository.saveTown(doc);
    },

    renameTown: (name) => {
      if (!runtime.commandBus) return;
      const doc = runtime.commandBus.updateMeta({ name });
      set({ doc });
      void defaultTownRepository.saveTown(doc);
    },

    createNewTown: (mcVersion = "1.21.4") => {
      beginDocumentSwitch();
      const fresh = createEmptyTownDocument({
        id: makeId(),
        name: `Architecture (${mcVersion})`,
        styleId: "none",
        minecraftVersion: mcVersion,
      });
      cancelPendingSolve();
      runtime.commandBus = new TownCommandBus(fresh);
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

    openDocument: (doc) => {
      beginDocumentSwitch();
      runtime.commandBus = new TownCommandBus(doc);
      set({
        activeOperation: "place",
        moveSourceCell: null,
        selectedCellKeys: [],
        boxSelectAnchor: null,
        latestGrid: null,
        latestMesh: null,
        latestAnalysis: null,
        latestBake: null,
      });
      dispatchSolve(doc);
    },

    loadSavedTown: async (id) => {
      const isStale = beginDocumentSwitch();
      const loaded = await defaultTownRepository.loadTown(id);
      if (isStale()) return;
      if (!loaded) return;
      runtime.commandBus = new TownCommandBus(loaded);
      set({
        activeOperation: "place",
        moveSourceCell: null,
        latestGrid: null,
        latestMesh: null,
        latestAnalysis: null,
        latestBake: null,
      });
      dispatchSolve(loaded);
    },

    dispose: () => {
      invalidateDocumentLoads();
      runtime.workerClient?.dispose();
      runtime.workerClient = null;
    },
  };
};
