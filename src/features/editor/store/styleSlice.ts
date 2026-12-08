/** Style brush painting. */
import { getStylePack, isSpatialDocument } from "@/engine";
import { createDispatchSolve, runtime } from "./runtime";
import type { EditorSliceCreator, StyleSlice } from "./types";

export const createStyleSlice: EditorSliceCreator<StyleSlice> = (set, get) => {
  const dispatchSolve = createDispatchSolve(set, get);
  return {
    styleBrush: {
      styleId: "medieval",
      paletteId: "woodland",
      scope: "volume",
    },

    setStyleBrush: (patch) =>
      set((state) => ({
        styleBrush: { ...state.styleBrush, ...patch },
      })),

    handleStyleBrushStroke: (target) => {
      if (!runtime.commandBus) return;
      const brush = get().styleBrush;
      const entry = { styleId: brush.styleId, paletteId: brush.paletteId };
      const key =
        brush.scope === "surface"
          ? `face:${target.cellKey}:${target.face}`
          : `cell:${target.cellKey}`;
      const clearFacesForCell =
        brush.scope === "volume" ? target.cellKey : undefined;
      const res = runtime.commandBus.setStyleOverride(key, entry, clearFacesForCell);
      if (!res.changed) return;
      dispatchSolve(res.doc);
    },

    setProjectStyle: (styleId) => {
      if (!runtime.commandBus) return;
      const doc = get().doc;
      if (isSpatialDocument(doc)) {
        // Spatial documents take any style id from SPATIAL_STYLES; no palette.
        if (doc.styleId === styleId && !doc.styleOverrides) return;
        dispatchSolve(runtime.commandBus.updateMeta({ styleId, styleOverrides: undefined }));
        return;
      }
      const pack = styleId === "none" ? null : getStylePack(styleId);
      const paletteId = pack ? pack.palettes[0]?.id : undefined;
      if (doc.styleId === styleId && doc.paletteId === paletteId && !doc.styleOverrides) return;
      const next = runtime.commandBus.updateMeta({
        styleId: pack ? pack.id : "none",
        paletteId,
        styleOverrides: undefined,
      });
      dispatchSolve(next);
    },

    applyStyleBrushToAll: () => {
      if (!runtime.commandBus) return;
      const brush = get().styleBrush;
      if (brush.styleId === "none") {
        const next = runtime.commandBus.updateMeta({
          styleId: "none",
          paletteId: undefined,
          styleOverrides: undefined,
        });
        dispatchSolve(next);
        return;
      }
      const pack = getStylePack(brush.styleId);
      const next = runtime.commandBus.updateMeta({
        styleId: pack.id,
        paletteId: brush.paletteId ?? pack.palettes[0]?.id,
        styleOverrides: undefined,
      });
      dispatchSolve(next);
    },
  };
};
