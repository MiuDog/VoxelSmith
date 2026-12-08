/**
 * Smoke tests for the editor store actions (runs in Node: no worker, no IndexedDB).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { useEditorStore } from "@/features/editor/store/editorStore";

function cellCount(): number {
  return Object.keys(useEditorStore.getState().doc.cells).length;
}

describe("editor store", () => {
  beforeEach(() => {
    useEditorStore.getState().createNewTown("1.21.4");
  });

  it("places, undoes and redoes a building", () => {
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 });
    expect(cellCount()).toBe(1);
    expect(useEditorStore.getState().canUndo).toBe(true);

    useEditorStore.getState().undo();
    expect(cellCount()).toBe(0);
    useEditorStore.getState().redo();
    expect(cellCount()).toBe(1);
  });

  it("selects, copies, pastes and deletes cells", () => {
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 });
    s.handleBlockClick({ cx: 1, cy: 0, cz: 0 });
    expect(cellCount()).toBe(2);

    s.selectAllCells();
    expect(useEditorStore.getState().selectedCellKeys).toHaveLength(2);
    s.duplicateSelectedCells();
    expect(cellCount()).toBe(4);

    useEditorStore.getState().deleteSelectedCells();
    expect(cellCount()).toBe(2);
  });

  it("erases a cell and switches operations", () => {
    const s = useEditorStore.getState();
    s.handleBlockClick({ cx: 2, cy: 0, cz: 2 });
    s.setActiveOperation("erase_block");
    expect(useEditorStore.getState().activeOperation).toBe("erase_block");
    useEditorStore.getState().handleBlockClick({ cx: 2, cy: 0, cz: 2 });
    expect(cellCount()).toBe(0);
  });

  it("applies the style brush to the whole document", () => {
    const s = useEditorStore.getState();
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 });
    s.setStyleBrush({ styleId: "desert", paletteId: undefined });
    s.applyStyleBrushToAll();
    expect(useEditorStore.getState().doc.styleId).toBe("desert");
  });

  it("toggles view state without touching the document", () => {
    const before = useEditorStore.getState().doc;
    const s = useEditorStore.getState();
    s.setShowGrid(false);
    s.setCameraProjection("orthographic");
    s.toggleLayer("terrain");
    const after = useEditorStore.getState();
    expect(after.showGrid).toBe(false);
    expect(after.cameraProjection).toBe("orthographic");
    expect(after.layers.terrain).toBe(true);
    expect(after.doc).toBe(before);
  });

  it("places a dragged rectangle as one undo step", () => {
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    const res = s.applyRectOperation("place", [
      { cx: 0, cy: 0, cz: 0 },
      { cx: 1, cy: 0, cz: 0 },
      { cx: 2, cy: 0, cz: 0 },
    ]);
    expect(res).toEqual({ applied: 3, skipped: 0 });
    expect(cellCount()).toBe(3);
    useEditorStore.getState().undo();
    expect(cellCount()).toBe(0);
  });

  it("skips occupied cells and cells against the rules", () => {
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 1, cy: 0, cz: 0 });
    const rect = [0, 1, 2].map((cx) => ({ cx, cy: 0, cz: 0 }));
    expect(useEditorStore.getState().applyRectOperation("place", rect)).toEqual({ applied: 2, skipped: 1 });
    expect(useEditorStore.getState().constraintToast).toContain("1");

    // A ground-only structure on layer 1 is skipped everywhere: rules are never bypassed.
    useEditorStore.getState().setSelectedStructure("market_stall");
    const upper = [0, 1].map((cx) => ({ cx, cy: 1, cz: 0 }));
    expect(useEditorStore.getState().applyRectOperation("place", upper)).toEqual({ applied: 0, skipped: 2 });
  });

  it("erases a dragged rectangle as one undo step", () => {
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.applyRectOperation("place", [0, 1, 2].map((cx) => ({ cx, cy: 0, cz: 0 })));
    const res = useEditorStore.getState().applyRectOperation(
      "erase_block",
      [0, 1, 2, 3].map((cx) => ({ cx, cy: 0, cz: 0 }))
    );
    expect(res).toEqual({ applied: 3, skipped: 1 });
    expect(cellCount()).toBe(0);
    useEditorStore.getState().undo();
    expect(cellCount()).toBe(3);
  });

  it("never places against the rules", () => {
    const s = useEditorStore.getState();
    s.setSelectedStructure("market_stall");
    s.handleBlockClick({ cx: 0, cy: 1, cz: 0 });
    expect(cellCount()).toBe(0);
    expect(useEditorStore.getState().constraintToast).toBeTruthy();
  });

  it("box-selects every height in the dragged columns and moves the selection", () => {
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 });
    s.handleBlockClick({ cx: 0, cy: 1, cz: 0 });
    s.handleBlockClick({ cx: 3, cy: 0, cz: 0 });
    useEditorStore.getState().selectColumns([{ cx: 0, cz: 0 }, { cx: 1, cz: 0 }], false);
    expect(useEditorStore.getState().selectedCellKeys.sort()).toEqual(["0,0,0", "0,1,0"]);
    useEditorStore.getState().selectColumns([{ cx: 3, cz: 0 }], true);
    expect(useEditorStore.getState().selectedCellKeys).toHaveLength(3);
    useEditorStore.getState().selectColumns([], false);
    expect(useEditorStore.getState().selectedCellKeys).toHaveLength(0);

    useEditorStore.getState().selectColumns([{ cx: 0, cz: 0 }], false);
    useEditorStore.getState().nudgeSelectedCells(0, 0, 2);
    expect(Object.keys(useEditorStore.getState().doc.cells).sort()).toEqual(["0,0,2", "0,1,2", "3,0,0"]);
  });

  it("sets the style for the whole project and clears per-cell overrides", () => {
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 });
    useEditorStore.setState({ styleBrush: { styleId: "castle", scope: "volume" } });
    useEditorStore.getState().handleStyleBrushStroke({ cellKey: "0,0,0", face: "north" } as never);
    expect(useEditorStore.getState().doc.styleOverrides).toBeTruthy();

    useEditorStore.getState().setProjectStyle("desert");
    const doc = useEditorStore.getState().doc;
    expect(doc.styleId).toBe("desert");
    expect(doc.paletteId).toBeTruthy();
    expect(doc.styleOverrides).toBeUndefined();

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().doc.styleId).not.toBe("desert");
  });
});
