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
