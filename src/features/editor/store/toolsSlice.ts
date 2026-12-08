/** Active editing operation, cell selection, clipboard and placement constraints. */
import { cellKey, getStructureDefinition, parseCellKey, validatePlacement } from "@/engine";
import { createDispatchSolve, runtime } from "./runtime";
import type { EditorSliceCreator, ToolsSlice } from "./types";

export const createToolsSlice: EditorSliceCreator<ToolsSlice> = (set, get) => {
  const dispatchSolve = createDispatchSolve(set, get);
  return {
    activeOperation: "place",

    selectedStructure: "building",

    moveSourceCell: null,

    selectedCellKeys: [],

    boxSelectAnchor: null,

    clipboardCells: [],

    ignoreConstraints: false,

    constraintToast: null,

    rectPreview: null,

    setRectPreview: (preview) => set({ rectPreview: preview }),

    selectColumns: (columns, additive) => {
      const cols = new Set(columns.map((c) => `${c.cx},${c.cz}`));
      const inside = Object.values(get().doc.cells)
        .filter((c) => cols.has(`${c.cx},${c.cz}`))
        .map((c) => cellKey(c.cx, c.cy, c.cz));
      set({
        selectedCellKeys: additive
          ? Array.from(new Set([...get().selectedCellKeys, ...inside]))
          : inside,
      });
    },

    applyRectOperation: (op, cells, ignore = false) => {
      const bus = runtime.commandBus;
      if (!bus || cells.length === 0) return { applied: 0, skipped: 0 };
      const { selectedStructure, ignoreConstraints } = get();
      const customDef = getStructureDefinition(selectedStructure, get().doc.customStructures);
      let doc = get().doc;
      let applied = 0;
      let failure: unknown = null;
      bus.beginBatch();
      try {
        for (const c of cells) {
          const exists = Boolean(doc.cells[cellKey(c.cx, c.cy, c.cz)]);
          if (op === "erase_block") {
            if (!exists) continue;
            const res = bus.eraseCell(c.cx, c.cy, c.cz);
            if (res.changed) {
              doc = res.doc;
              applied++;
            }
            continue;
          }
          if (exists) continue;
          const check = validatePlacement(doc, c.cx, c.cy, c.cz, selectedStructure, {
            ignoreConstraints: ignoreConstraints || ignore,
          });
          if (!check.valid) continue;
          const res = bus.placeCell({
            cx: c.cx,
            cy: c.cy,
            cz: c.cz,
            type: selectedStructure,
            customStructure: customDef?.generatorMode === "nbt_template" ? customDef : undefined,
          });
          if (res.changed) {
            doc = res.doc;
            applied++;
          }
        }
      } catch (err) {
        failure = err;
      } finally {
        bus.endBatch();
      }
      if (failure) {
        // Keep the store in step with the cells already committed to the bus.
        if (applied > 0) dispatchSolve(doc);
        throw failure;
      }
      const skipped = cells.length - applied;
      const removed = new Set(op === "erase_block" ? cells.map((c) => cellKey(c.cx, c.cy, c.cz)) : []);
      set({
        constraintToast:
          skipped > 0
            ? op === "place"
              ? `已略過 ${skipped} 格（已有結構或不符合放置規則）`
              : `已略過 ${skipped} 個空格`
            : null,
        selectedCellKeys: get().selectedCellKeys.filter((k) => !removed.has(k)),
      });
      if (applied > 0) dispatchSolve(doc);
      return { applied, skipped };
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
      if (!runtime.commandBus) return;
      const keys = get().selectedCellKeys;
      if (keys.length === 0) return;
      const res = runtime.commandBus.removeCells(keys);
      set({ selectedCellKeys: [] });
      if (res.changed) dispatchSolve(res.doc);
    },

    rotateSelectedCells: (clockwise = true) => {
      if (!runtime.commandBus) return;
      const keys = get().selectedCellKeys;
      if (keys.length === 0) return;
      const res = runtime.commandBus.rotateCells(keys, clockwise);
      if (res.changed) {
        set({ selectedCellKeys: res.rotatedKeys });
        dispatchSolve(res.doc);
      }
    },

    nudgeSelectedCells: (dx, dy, dz) => {
      if (!runtime.commandBus) return;
      const keys = get().selectedCellKeys;
      if (keys.length === 0) return;
      const res = runtime.commandBus.moveCells(keys, dx, dy, dz);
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
      if (!runtime.commandBus) return;
      const clip = get().clipboardCells;
      if (clip.length === 0) return;
      const shifted = clip.map((c) => ({
        ...c,
        cx: c.cx + 1,
        cz: c.cz + 1,
      }));
      const res = runtime.commandBus.pasteCells(shifted);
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

    handleBlockClick: (target) => {
      if (!runtime.commandBus) return;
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
        const res = runtime.commandBus.rotateCells(targetKeys, !target.shiftKey);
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
        const res = runtime.commandBus.eraseCell(target.cx, target.cy, target.cz);
        if (res.changed) {
          set({ selectedCellKeys: selectedCellKeys.filter((x) => x !== k) });
          dispatchSolve(res.doc);
        }
        return;
      }

      if (activeOperation === "move") {
        if (selectedCellKeys.length > 1) {
          const anchor = parseCellKey(selectedCellKeys[0]);
          const res = runtime.commandBus.moveCells(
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
        const res = runtime.commandBus.moveCell(moveSourceCell, target);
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
          { ignoreConstraints: ignoreConstraints || target.altKey }
        );
        if (!check.valid) {
          set({ constraintToast: check.reasons[0] ?? "此結構不符合放置限制" });
          return;
        }
        set({ constraintToast: null });
        const customDef = getStructureDefinition(selectedStructure, doc.customStructures);
        const res = runtime.commandBus.placeCell({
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
      if (!runtime.commandBus) return;
      const res = runtime.commandBus.setCellFaceMode(
        target.cx,
        target.cy,
        target.cz,
        target.face,
        "erased"
      );
      if (res.changed) dispatchSolve(res.doc);
    },
  };
};
