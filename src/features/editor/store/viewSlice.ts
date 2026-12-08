/** Viewport camera, layers, panels, controls and resource pack status. */
import { runtime } from "./runtime";
import { ControlsConfig, DEFAULT_CONTROLS_CONFIG, loadControlsConfig, saveControlsConfig } from "@/shared/settings/controlsConfig";
import type { EditorSliceCreator, ViewSlice } from "./types";

export const createViewSlice: EditorSliceCreator<ViewSlice> = (set, get) => {
  return {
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
      runtime.workerClient?.solveAndBake(get().doc, nextLayers);
    },

    setCursorInfo: (info) => set({ cursorInfo: info }),

    setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  };
};
