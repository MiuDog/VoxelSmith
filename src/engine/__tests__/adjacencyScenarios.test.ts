import { describe, expect, it } from "vitest";
import { ADJACENCY_SCENARIOS, SCENARIO_GROUPS, scenarioBounds } from "@/engine/spatial/scenarios/adjacencyScenarios";
import { SCENARIO_PITCH, buildScenarioDocument, evaluateScenarioMap, layoutScenarios } from "@/engine/spatial/scenarios/scenarioMap";
import { solveTown } from "@/engine/pipeline/solveTown";

/**
 * Cells where the current algorithm still differs from the scenario table, pending the
 * owner's confirmation of the table. When a fix makes one match, remove it here.
 */
const KNOWN_GAPS: Record<string, string[]> = {
  C4: ["2,1,0"],
  C7: ["1,1,1"],
  E3: ["2,0,1"],
  E8: ["0,1,1"],
  F3: ["1,1,0", "2,1,0", "2,1,1", "2,1,2"],
  F4: ["1,1,0"],
  G5: ["1,0,1"],
};

describe("adjacency scenario table and test map", () => {
  const checks = evaluateScenarioMap();

  it("has unique ids, known groups and a description per scenario", () => {
    const ids = ADJACENCY_SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of ADJACENCY_SCENARIOS) {
      expect(SCENARIO_GROUPS[s.group]).toBeDefined();
      expect(s.id.startsWith(s.group)).toBe(true);
      expect(s.looks.length).toBeGreaterThan(0);
    }
  });

  it("keeps every scenario at least three empty cells from the next", () => {
    for (const s of ADJACENCY_SCENARIOS) {
      const b = scenarioBounds(s);
      expect(b.min[0]).toBeGreaterThanOrEqual(0);
      expect(b.min[2]).toBeGreaterThanOrEqual(0);
      expect(b.max[0]).toBeLessThan(SCENARIO_PITCH - 3);
      expect(b.max[2]).toBeLessThan(SCENARIO_PITCH - 3);
    }
    expect(() => buildScenarioDocument()).not.toThrow();
  });

  it("resolves every cell to the form in the table, except the listed gaps", () => {
    const gaps: Record<string, string[]> = {};
    for (const c of checks) {
      const bad = c.cells.filter((x) => !x.ok).map((x) => `${x.cell.x},${x.cell.y},${x.cell.z}`);
      if (bad.length) gaps[c.placed.scenario.id] = bad;
    }
    expect(gaps).toEqual(KNOWN_GAPS);
  });

  it("breaks no placement rule except where the table expects a refusal", () => {
    for (const c of checks) {
      const invalidExpected = c.cells.some((x) => x.expect === "invalid");
      if (!invalidExpected) expect(c.violations, c.placed.scenario.id).toEqual([]);
    }
  });

  it("solves the whole map in every catalogue style", () => {
    const placed = layoutScenarios();
    for (const style of ["neutral", "medieval"]) {
      const { grid } = solveTown(buildScenarioDocument(style, placed));
      expect(grid.palette.length, style).toBeGreaterThan(3);
    }
  });
});
