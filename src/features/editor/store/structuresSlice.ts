/** Cluster generation and custom structure packs. */
import { cellKey, createEmptyTownDocument, DEFAULT_CLUSTER_OPTIONS, exportStructureAsPackBundle, exportStructurePackZip, generateBuildingCluster, getStructureDefinition, importStructurePackFile, solveTown } from "@/engine";
import type { TownDocument } from "@/engine";
import { createDispatchSolve, runtime } from "./runtime";
import { downloadBytes } from "@/platform/browser/download";
import type { EditorSliceCreator, StructuresSlice } from "./types";

export const createStructuresSlice: EditorSliceCreator<StructuresSlice> = (set, get) => {
  const dispatchSolve = createDispatchSolve(set, get);
  return {
    clusterOptions: { ...DEFAULT_CLUSTER_OPTIONS },

    customStructureVersion: 0,

    setClusterOptions: (patch) =>
      set((s) => ({ clusterOptions: { ...s.clusterOptions, ...patch } })),

    runClusterGenerator: (centerOverride) => {
      if (!runtime.commandBus) return;
      const opts = centerOverride
        ? {
            ...get().clusterOptions,
            centerCx: centerOverride.cx,
            centerCy: centerOverride.cy,
            centerCz: centerOverride.cz,
          }
        : get().clusterOptions;
      const result = generateBuildingCluster(get().doc, opts);
      const res = runtime.commandBus.applyCluster(result.cells, {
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
          ruleSetId: doc.ruleSetId ?? null,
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

      const bytes =
        format === "zip"
          ? exportStructurePackZip(bundle)
          : new TextEncoder().encode(JSON.stringify(bundle, null, 2));
      downloadBytes(
        bytes,
        `${def.id}.structure-pack.${format}`,
        format === "zip" ? "application/zip" : "application/json"
      );
    },
  };
};
