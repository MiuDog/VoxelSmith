/** Project download and exporter runs. */
import { runExporter } from "@/engine";
import { downloadBytes } from "@/platform/browser/download";
import type { EditorSliceCreator, ExportSlice } from "./types";

export const createExportSlice: EditorSliceCreator<ExportSlice> = (set, get) => {
  return {
    exportingFormat: null,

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

      downloadBytes(result.bytes, result.filename, result.mimeType);

      set({ exportingFormat: null });
    },
  };
};
