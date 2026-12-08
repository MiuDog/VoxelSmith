import { create } from "zustand";
import { setCustomPackStorage } from "@/engine";
import { localStorageCustomPackStorage } from "@/platform/persistence/customPackStorage";
import { createDocumentSlice } from "./documentSlice";
import { createToolsSlice } from "./toolsSlice";
import { createStructuresSlice } from "./structuresSlice";
import { createStyleSlice } from "./styleSlice";
import { createViewSlice } from "./viewSlice";
import { createExportSlice } from "./exportSlice";
import type { EditorState } from "./types";
import { loadEditorPrefs, saveEditorPrefs } from "@/shared/settings/editorPrefs";

export type { EditorState, ResourcePackStatus, SaveStatus } from "./types";

// Load user-imported structure packs persisted in this browser.
setCustomPackStorage(localStorageCustomPackStorage);

export const useEditorStore = create<EditorState>()((...a) => ({
  ...createDocumentSlice(...a),
  ...createToolsSlice(...a),
  ...createStructuresSlice(...a),
  ...createStyleSlice(...a),
  ...createViewSlice(...a),
  ...createExportSlice(...a),
}));

// Remember view toggles, the style brush and cluster options between visits.
const savedPrefs = loadEditorPrefs();
useEditorStore.setState((s) => ({
  ...(savedPrefs.showGrid !== undefined && { showGrid: savedPrefs.showGrid }),
  ...(savedPrefs.viewportShading && { viewportShading: savedPrefs.viewportShading }),
  ...(savedPrefs.cameraProjection && { cameraProjection: savedPrefs.cameraProjection }),
  ...(savedPrefs.styleBrush && { styleBrush: savedPrefs.styleBrush }),
  ...(savedPrefs.clusterOptions && { clusterOptions: { ...s.clusterOptions, ...savedPrefs.clusterOptions } }),
}));
useEditorStore.subscribe((s, prev) => {
  if (
    s.showGrid === prev.showGrid &&
    s.viewportShading === prev.viewportShading &&
    s.cameraProjection === prev.cameraProjection &&
    s.styleBrush === prev.styleBrush &&
    s.clusterOptions === prev.clusterOptions
  ) {
    return;
  }
  saveEditorPrefs({
    showGrid: s.showGrid,
    viewportShading: s.viewportShading,
    cameraProjection: s.cameraProjection,
    styleBrush: s.styleBrush,
    clusterOptions: s.clusterOptions,
  });
});
