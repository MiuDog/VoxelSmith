/**
 * The fixed test map: every adjacency scenario placed on one spatial document, one row per
 * group, far enough apart (≥ 3 empty cells) that no two scenarios see each other.
 *
 * `evaluateScenarioMap()` resolves the map with the real resolver and compares every
 * cell's form against the scenario table, plus the placement rules.
 */
import { createEmptyTownDocument } from "@/engine/document/macroGrid";
import type { TownDocument } from "@/engine/core/types";
import { SpatialResolver } from "@/engine/spatial/resolver";
import { centerOf } from "@/engine/spatial/lattice";
import { validateSpatial } from "@/engine/spatial/rules/architecturalRules";
import { SPATIAL_RULESET, spatialModelFromDocument } from "@/engine/spatial/townAdapter";
import {
  ADJACENCY_SCENARIOS,
  SCENARIO_GROUPS,
  type AdjacencyScenario,
  type ExpectedForm,
  type ScenarioCell,
  type ScenarioGroupId,
} from "@/engine/spatial/scenarios/adjacencyScenarios";

/** Cells between scenario origins. */
export const SCENARIO_PITCH = 8;

export interface PlacedScenario {
  scenario: AdjacencyScenario;
  /** World cell of the scenario's local (0, 0, 0). */
  origin: { cx: number; cz: number };
}

export function layoutScenarios(scenarios = ADJACENCY_SCENARIOS): PlacedScenario[] {
  const groups = Object.keys(SCENARIO_GROUPS) as ScenarioGroupId[];
  const col = new Map<ScenarioGroupId, number>();
  return scenarios.map((scenario) => {
    const row = groups.indexOf(scenario.group);
    const c = col.get(scenario.group) ?? 0;
    col.set(scenario.group, c + 1);
    return { scenario, origin: { cx: c * SCENARIO_PITCH, cz: row * SCENARIO_PITCH } };
  });
}

export function buildScenarioDocument(styleId = "neutral", placed = layoutScenarios()): TownDocument {
  const doc = createEmptyTownDocument({ id: "adjacency-scenarios", name: "相鄰情境測試地圖", seed: 1 });
  doc.styleId = styleId;
  for (const { scenario, origin } of placed) {
    for (const c of scenario.cells) {
      const cx = origin.cx + c.x;
      const cz = origin.cz + c.z;
      const key = `${cx},${c.y},${cz}`;
      if (doc.cells[key]) throw new Error(`scenario ${scenario.id} overlaps at ${key}`);
      doc.cells[key] = { cx, cy: c.y, cz, type: c.brush, variantSeed: 1 } as TownDocument["cells"][string];
    }
  }
  return doc;
}

export interface CellCheck {
  cell: ScenarioCell;
  expect: ExpectedForm;
  /** Form the current algorithm resolves; "invalid" when the placement rules refuse it. */
  actual: ExpectedForm | "missing";
  ok: boolean;
}

export interface ScenarioCheck {
  placed: PlacedScenario;
  cells: CellCheck[];
  /** Rule violations inside this scenario (message per cell). */
  violations: string[];
  ok: boolean;
}

export function evaluateScenarioMap(placed = layoutScenarios()): ScenarioCheck[] {
  const doc = buildScenarioDocument("neutral", placed);
  const model = spatialModelFromDocument(doc, SPATIAL_RULESET);
  const resolver = new SpatialResolver(model, SPATIAL_RULESET);
  resolver.resolveAll();
  const violations = validateSpatial(model, SPATIAL_RULESET);
  const badCells = new Map<string, string[]>();
  for (const v of violations) {
    // slots are in doubled coordinates: a cell centre is (2c+1).
    const key = `${(v.slot.lx - 1) / 2},${(v.slot.ly - 1) / 2},${(v.slot.lz - 1) / 2}`;
    badCells.set(key, [...(badCells.get(key) ?? []), v.message]);
  }

  return placed.map((p) => {
    const msgs: string[] = [];
    const cells = p.scenario.cells.map((cell): CellCheck => {
      const c = { cx: p.origin.cx + cell.x, cy: cell.y, cz: p.origin.cz + cell.z };
      const bad = badCells.get(`${c.cx},${c.cy},${c.cz}`);
      if (bad) msgs.push(...bad.map((m) => `(${cell.x},${cell.y},${cell.z}) ${m}`));
      const r = resolver.get(centerOf(c));
      const actual: CellCheck["actual"] = bad ? "invalid" : r?.kind === "center" ? r.form : "missing";
      return { cell, expect: cell.expect, actual, ok: actual === cell.expect };
    });
    return { placed: p, cells, violations: msgs, ok: cells.every((c) => c.ok) };
  });
}
