import { create } from "zustand";
import { setCustomPackStorage } from "@/engine";
import { localStorageCustomPackStorage } from "@/platform/persistence/customPackStorage";
import { createDocumentSlice } from "./editor/documentSlice";
import { createToolsSlice } from "./editor/toolsSlice";
import { createStructuresSlice } from "./editor/structuresSlice";
import { createStyleSlice } from "./editor/styleSlice";
import { createViewSlice } from "./editor/viewSlice";
import { createExportSlice } from "./editor/exportSlice";
import type { EditorState } from "./editor/types";

export type { EditorState, ResourcePackStatus, SaveStatus } from "./editor/types";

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
