import { describe, expect, it } from "vitest";
import { analyzeMacroGrid, createEmptyTownDocument, TownCommandBus } from "@/engine/document/macroGrid";
import { cellKey } from "@/engine/core/grid";

describe("MacroGrid & TownCommandBus", () => {
  it("maps connected building components, porch roles (ground, balcony, skybridge), and valid stair nodes", () => {
    const doc = createEmptyTownDocument({ ruleSetId: null,
      id: "t1",
      name: "Test",
      styleId: "medieval",
      seed: 42,
    });
    const bus = new TownCommandBus(doc);

    // Building A (2 stories at 0,0) and Building B (2 stories at 2,0)
    bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "building" });
    bus.placeCell({ cx: 0, cy: 1, cz: 0, type: "building" });
    bus.placeCell({ cx: 2, cy: 0, cz: 0, type: "building" });
    bus.placeCell({ cx: 2, cy: 1, cz: 0, type: "building" });

    // Ground porch + upper balcony at (0,0..1,1)
    bus.placeCell({ cx: 0, cy: 0, cz: 1, type: "porch" });
    bus.placeCell({ cx: 0, cy: 1, cz: 1, type: "porch" });

    // Skybridge spanning between (0,1,0) and (2,1,0) at (1,1,0) with empty ground below
    bus.placeCell({ cx: 1, cy: 1, cz: 0, type: "porch" });

    const analysis = analyzeMacroGrid(bus.getDocument());
    expect(analysis.buildingComponents.length).toBe(2);
    expect(analysis.porchRoles.get(cellKey(0, 0, 1))).toBe("ground_porch");
    expect(analysis.porchRoles.get(cellKey(0, 1, 1))).toBe("upper_balcony");
    expect(analysis.porchRoles.get(cellKey(1, 1, 0))).toBe("skybridge");

    // Stair nodes should exist next to upper rooms/balconies
    expect(analysis.validStairNodes.length).toBeGreaterThan(0);
    const hasWestNode = analysis.validStairNodes.some(
      (n) => n.cx === -1 && n.cy === 0 && n.cz === 0 && n.facing === "east"
    );
    expect(hasWestNode).toBe(true);
  });

  it("supports Undo / Redo across macro cells and arbitrary SceneElements", () => {
    const doc = createEmptyTownDocument({ ruleSetId: null,
      id: "t2",
      name: "History",
      styleId: "desert",
      seed: 99,
    });
    const bus = new TownCommandBus(doc);
    bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "building" });
    bus.addElement({
      id: "tower-1",
      role: "round-tower",
      seed: 7,
      geometry: {
        kind: "cylinder",
        center: [12, 0, 12],
        radiusX: 3.5,
        radiusZ: 3.5,
        height: 9,
      },
    });

    expect(Object.keys(bus.getDocument().cells).length).toBe(1);
    expect(bus.getDocument().elements.length).toBe(1);

    bus.undo();
    expect(bus.getDocument().elements.length).toBe(0);
    expect(Object.keys(bus.getDocument().cells).length).toBe(1);

    bus.redo();
    expect(bus.getDocument().elements.length).toBe(1);

    // applyPlan batch replacement
    bus.applyPlan({
      replace: true,
      cells: [
        { cx: 1, cy: 0, cz: 1, type: "building", variantSeed: 123 },
      ],
      elements: [],
    });
    expect(Object.keys(bus.getDocument().cells)).toEqual([cellKey(1, 0, 1)]);
    expect(bus.getDocument().elements.length).toBe(0);

    // Labeled history & jumpToHistory
    const hist = bus.getHistory();
    expect(hist.past.length).toBe(3);
    expect(hist.current.label).toBe("Apply plan");
    bus.jumpToHistory(-2);
    expect(Object.keys(bus.getDocument().cells)).toEqual([cellKey(0, 0, 0)]);
    expect(bus.getDocument().elements.length).toBe(0);
    bus.jumpToHistory(2);
    expect(Object.keys(bus.getDocument().cells)).toEqual([cellKey(1, 0, 1)]);

    // moveCell & setCellFaceMode
    const moved = bus.moveCell({ cx: 1, cy: 0, cz: 1 }, { cx: 3, cy: 0, cz: 2 });
    expect(moved.changed).toBe(true);
    expect(Object.keys(bus.getDocument().cells)).toEqual([cellKey(3, 0, 2)]);

    const faceErased = bus.setCellFaceMode(3, 0, 2, "north", "erased");
    expect(faceErased.changed).toBe(true);
    expect(bus.getDocument().cells[cellKey(3, 0, 2)]?.faces?.north?.mode).toBe("erased");
  });
});
