import { describe, expect, it } from "vitest";
import { createEmptyTownDocument } from "@/engine/document/macroGrid";
import { solveTown } from "@/engine/pipeline/solveTown";
import { validatePlacement } from "@/engine/structures/constraintValidator";
import { SPATIAL_BRUSHES, SPATIAL_RULESET_ID, SPATIAL_STYLES, isSpatialDocument } from "@/engine/spatial/townAdapter";
import type { TownDocument } from "@/engine/core/types";

function spatialDoc(cells: Array<[number, number, number, string]>): TownDocument {
  const doc = createEmptyTownDocument({ id: "t", name: "t", seed: 1 });
  for (const [cx, cy, cz, type] of cells) doc.cells[`${cx},${cy},${cz}`] = { cx, cy, cz, type, variantSeed: 1 };
  return doc;
}

describe("spatial model in the generation pipeline", () => {
  it("makes new documents spatial by default and offers the three core brushes", () => {
    const doc = createEmptyTownDocument({ id: "a", name: "a" });
    expect(doc.ruleSetId).toBe(SPATIAL_RULESET_ID);
    expect(isSpatialDocument(doc)).toBe(true);
    expect(isSpatialDocument(createEmptyTownDocument({ id: "b", name: "b", ruleSetId: null }))).toBe(false);
    expect(SPATIAL_BRUSHES.map((b) => b.id)).toEqual(["building", "porch", "canopy"]);
  });

  it("solves a spatial document into a massing model by default", () => {
    const { grid } = solveTown(spatialDoc([[0, 0, 0, "building"], [1, 0, 0, "building"], [0, 0, 1, "porch"], [2, 0, 0, "canopy"]]));
    const ids = new Set(grid.palette.map((b) => b.id));
    expect(ids).toContain("minecraft:white_terracotta"); // rooms
    expect(ids).toContain("minecraft:light_gray_concrete"); // deck slab
    expect(ids).toContain("minecraft:lime_concrete"); // canopy
    expect(ids).not.toContain("minecraft:glass_pane"); // no detail
    expect(grid.max[1]).toBe(6); // flat: no roof above the storey's top plane
  });

  it("takes the style from the project setting only, never from a cell", () => {
    expect(SPATIAL_STYLES.map((s) => s.id)).toContain("neutral");
    const doc = spatialDoc([[0, 0, 0, "building"]]);
    doc.cells["0,0,0"].styleOverride = { styleId: "draft-detail" } as never;
    const { grid } = solveTown(doc);
    expect(new Set(grid.palette.map((b) => b.id))).not.toContain("minecraft:glass_pane");
  });

  it("solves a spatial document in the detailed draft style with a sloped roof", () => {
    const doc = spatialDoc([[0, 0, 0, "building"], [1, 0, 0, "building"], [0, 0, 1, "porch"]]);
    doc.styleId = "draft-detail";
    const { grid } = solveTown(doc);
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
    expect(validatePlacement(doc, 0, 1, 0, "porch").valid).toBe(true); // roof terrace
    expect(validatePlacement(doc, 1, 1, 0, "porch").valid).toBe(false); // nothing below or beside
    expect(validatePlacement(doc, 0, 1, 1, "canopy").valid).toBe(false); // canopies need support below
    expect(validatePlacement(doc, 0, 0, 1, "courtyard").valid).toBe(true); // retired id, read as a porch
  });
});
