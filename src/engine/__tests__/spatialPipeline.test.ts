import { describe, expect, it } from "vitest";
import { createEmptyTownDocument } from "@/engine/document/macroGrid";
import { solveTown } from "@/engine/pipeline/solveTown";
import { validatePlacement } from "@/engine/structures/constraintValidator";
import { SPATIAL_BRUSHES, SPATIAL_RULESET_ID, isSpatialDocument } from "@/engine/spatial/townAdapter";
import type { TownDocument } from "@/engine/core/types";

function spatialDoc(cells: Array<[number, number, number, string]>): TownDocument {
  const doc = createEmptyTownDocument({ id: "t", name: "t", seed: 1 });
  for (const [cx, cy, cz, type] of cells) doc.cells[`${cx},${cy},${cz}`] = { cx, cy, cz, type, variantSeed: 1 };
  return doc;
}

describe("spatial model in the generation pipeline", () => {
  it("makes new documents spatial by default and offers the eight archetype brushes", () => {
    const doc = createEmptyTownDocument({ id: "a", name: "a" });
    expect(doc.ruleSetId).toBe(SPATIAL_RULESET_ID);
    expect(isSpatialDocument(doc)).toBe(true);
    expect(isSpatialDocument(createEmptyTownDocument({ id: "b", name: "b", ruleSetId: null }))).toBe(false);
    expect(SPATIAL_BRUSHES.map((b) => b.id)).toEqual(["building", "tower", "porch", "walkway", "stair", "canopy", "colonnade", "courtyard"]);
  });

  it("solves a spatial document into a white-box voxel grid with a sloped roof", () => {
    const { grid } = solveTown(spatialDoc([[0, 0, 0, "building"], [1, 0, 0, "building"], [0, 0, 1, "porch"]]));
    const ids = new Set(grid.palette.map((b) => b.id));
    expect(ids).toContain("minecraft:white_concrete");
    expect(ids).toContain("minecraft:gray_concrete");
    expect(ids).toContain("minecraft:birch_fence");
    expect(grid.max[1]).toBeGreaterThan(6); // roof rises above the storey's top plane
  });

  it("checks placements against the spatial rules", () => {
    const doc = spatialDoc([[0, 0, 0, "building"]]);
    expect(validatePlacement(doc, 0, 1, 0, "building").valid).toBe(true);
    const floating = validatePlacement(doc, 3, 2, 3, "building");
    expect(floating.valid).toBe(false);
    expect(floating.reasons[0]).toContain("房屋");
    expect(validatePlacement(doc, 1, 0, 0, "floating_island").valid).toBe(false);
    expect(validatePlacement(doc, 0, 0, 1, "courtyard").valid).toBe(true);
    expect(validatePlacement(doc, 0, 1, 1, "courtyard").valid).toBe(false); // courtyards are ground-only
  });
});
