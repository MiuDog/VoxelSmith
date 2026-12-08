import { describe, expect, it } from "vitest";
import { ADJACENCY_SCENARIOS, SCENARIO_GROUPS, scenarioBounds } from "@/engine/spatial/scenarios/adjacencyScenarios";
import { SCENARIO_PITCH, buildScenarioDocument, evaluateScenarioMap, layoutScenarios } from "@/engine/spatial/scenarios/scenarioMap";
import { solveTown } from "@/engine/pipeline/solveTown";
import { SpatialModel } from "@/engine/spatial/spatialModel";
import { SpatialResolver } from "@/engine/spatial/resolver";
import { buildBuildings } from "@/engine/spatial/buildings";
import { SPATIAL_RULESET } from "@/engine/spatial/townAdapter";
import type { CellCoord } from "@/engine/spatial/lattice";

/** Building id per cell for a set of [x, y, z, brush] cells. */
function houses(cells: Array<[number, number, number, string]>) {
  const model = new SpatialModel({ ruleSetId: SPATIAL_RULESET.id, defaultStyle: "medieval" });
  for (const [cx, cy, cz, structure] of cells) model.setCell({ cx, cy, cz }, { structure });
  const resolver = new SpatialResolver(model, SPATIAL_RULESET);
  resolver.resolveAll();
  const map = buildBuildings(cells.map(([cx, cy, cz]) => ({ cx, cy, cz })), resolver.formQuery);
  return (c: CellCoord) => map.of(c)!.id;
}

/** Cells where the algorithm still differs from the scenario table (none since 2026-12-08). */
const KNOWN_GAPS: Record<string, string[]> = {};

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

  it("gives each house one seed: touching structures share it, separated ones do not", () => {
    // Two houses one cell apart are independent.
    const apart = houses([[0, 0, 0, "building"], [2, 0, 0, "building"]]);
    expect(apart({ cx: 0, cy: 0, cz: 0 })).not.toBe(apart({ cx: 2, cy: 0, cz: 0 }));
    // Filling the gap merges them into one house (one seed, one sub-palette).
    const joined = houses([[0, 0, 0, "building"], [1, 0, 0, "building"], [2, 0, 0, "building"]]);
    expect(joined({ cx: 0, cy: 0, cz: 0 })).toBe(joined({ cx: 2, cy: 0, cz: 0 }));
    // Porches and canopies take the style of the house they touch.
    const porch = houses([[0, 0, 0, "building"], [0, 0, 1, "porch"], [1, 0, 1, "canopy"]]);
    expect(porch({ cx: 0, cy: 0, cz: 1 })).toBe(porch({ cx: 0, cy: 0, cz: 0 }));
    expect(porch({ cx: 1, cy: 0, cz: 1 })).toBe(porch({ cx: 0, cy: 0, cz: 0 }));
    // Touching only along an edge (diagonal) does not merge.
    const diag = houses([[0, 0, 0, "building"], [1, 0, 1, "building"]]);
    expect(diag({ cx: 0, cy: 0, cz: 0 })).not.toBe(diag({ cx: 1, cy: 0, cz: 1 }));
  });
});
