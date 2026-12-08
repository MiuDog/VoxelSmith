import { describe, expect, it } from "vitest";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";
import { parseStructureNbt } from "@/engine/formats/nbt/nbtReader";
import { exportStructureNbt } from "@/engine/formats/exporters/structureNbtExporter";
import {
  CLUSTER_PRESETS,
  DEFAULT_CLUSTER_OPTIONS,
  generateBuildingCluster,
} from "@/engine/cluster/clusterGenerator";
import { createEmptyTownDocument, TownCommandBus } from "@/engine/document/macroGrid";
import { meshVoxelGrid } from "@/engine/meshing/voxelMesher";
import { solveTown } from "@/engine/pipeline/solveTown";
import { WORLD_HERITAGE_STRUCTURE_TYPES } from "@/engine/generators/worldHeritageStructures";
import { validatePlacement } from "@/engine/structures/constraintValidator";
import {
  exportStructureAsPackBundle,
  exportStructurePackZip,
  getBuiltinStructurePacks,
  getStructureDefinition,
  importStructurePackFile,
  listStructures,
  listStructuresByCategory,
  STRUCTURE_CATEGORIES,
} from "@/engine/structures/structureRegistry";
import { listStylePacks } from "@/engine/styles/styleRegistry";

describe("Categorized Structure Registry & Constraints", () => {
  it("has 6 categories with at least 5 structures each (42 total including World Heritage pack)", () => {
    expect(STRUCTURE_CATEGORIES.length).toBe(6);
    expect(getBuiltinStructurePacks().length).toBe(2);
    const grouped = listStructuresByCategory();
    let total = 0;
    for (const cat of STRUCTURE_CATEGORIES) {
      expect(grouped[cat.id].length).toBeGreaterThanOrEqual(5);
      total += grouped[cat.id].length;
    }
    expect(total).toBeGreaterThanOrEqual(42);
    expect(listStructures().length).toBeGreaterThanOrEqual(42);
  });

  it("registers all 6 world historical style packs and solves all 12 world heritage structures", () => {
    const styleIds = new Set(listStylePacks().map((s) => s.id));
    for (const expected of [
      "gothic_euro",
      "baroque_med",
      "chinese_imperial",
      "japanese_traditional",
      "nordic_viking",
      "islamic_moorish",
    ]) {
      expect(styleIds.has(expected)).toBe(true);
    }

    for (const typeId of WORLD_HERITAGE_STRUCTURE_TYPES) {
      const doc = createEmptyTownDocument({ ruleSetId: null,
        id: `wh-${typeId}`,
        name: typeId,
        styleId: "chinese_imperial",
      });
      doc.cells["0,0,0"] = { cx: 0, cy: 0, cz: 0, type: typeId, variantSeed: 11 };
      const { grid } = solveTown(doc);
      expect(grid.palette.length).toBeGreaterThan(1);
    }
  });

  it("enforces ground, air-below, support-below, side-support, and forbidden adjacency constraints", () => {
    const doc = createEmptyTownDocument({ ruleSetId: null, id: "t1", name: "test", styleId: "steampunk" });

    // Floating island cannot be placed on Y=0
    expect(validatePlacement(doc, 0, 0, 0, "floating_island").valid).toBe(false);
    // Floating island CAN be placed at Y=2 with air below
    expect(validatePlacement(doc, 0, 2, 0, "floating_island").valid).toBe(true);

    // Courtyard requires ground (Y=0)
    expect(validatePlacement(doc, 1, 1, 0, "courtyard").valid).toBe(false);
    expect(validatePlacement(doc, 1, 0, 0, "courtyard").valid).toBe(true);

    // Elevated building over empty air is valid (auto-generates support columns)
    expect(validatePlacement(doc, 2, 1, 0, "building").valid).toBe(true);
    // Stacking building directly on a non-load-bearing market_stall is blocked
    doc.cells["2,0,0"] = { cx: 2, cy: 0, cz: 0, type: "market_stall", variantSeed: 99 };
    expect(validatePlacement(doc, 2, 1, 0, "building").valid).toBe(false);

    // Cantilever spire requires side support + air below + Y >= 1
    expect(validatePlacement(doc, 2, 1, 0, "cantilever_spire").valid).toBe(false);

    // Place a building at (0,0,0) and (0,1,0); now cantilever_spire at (1,1,0) has side support & air below
    doc.cells["0,0,0"] = { cx: 0, cy: 0, cz: 0, type: "building", variantSeed: 1 };
    doc.cells["0,1,0"] = { cx: 0, cy: 1, cz: 0, type: "building", variantSeed: 2 };
    expect(validatePlacement(doc, 1, 1, 0, "cantilever_spire").valid).toBe(true);

    // Portal ring cannot be adjacent to another portal ring
    doc.cells["3,0,0"] = { cx: 3, cy: 0, cz: 0, type: "portal_ring", variantSeed: 3 };
    expect(validatePlacement(doc, 4, 0, 0, "portal_ring").valid).toBe(false);
  });
});

describe("JSON + NBT Structure Pack Round-Trip", () => {
  it("exports a structure to JSON+NBT and ZIP+NBT and imports it back", () => {
    const def = getStructureDefinition("timber_frame")!;
    expect(def).toBeDefined();

    const doc = createEmptyTownDocument({ ruleSetId: null, id: "pack-test", name: "pack-test", styleId: "steampunk" });
    doc.cells["0,0,0"] = { cx: 0, cy: 0, cz: 0, type: "timber_frame", variantSeed: 42 };
    const { grid } = solveTown(doc);

    const nbtBytes = exportStructureNbt({
      grid,
      townName: "timber_frame",
      styleId: "steampunk",
      minecraftVersion: "1.21.4",
    });
    const parsedNbt = parseStructureNbt(nbtBytes);
    expect(parsedNbt.blocks.length).toBeGreaterThan(0);

    const bundle = exportStructureAsPackBundle(def, grid, "1.21.4");
    expect(bundle.structures[0].generatorMode).toBe("nbt_template");
    expect(bundle.structures[0].nbtBase64).toBeTruthy();

    const zipBytes = exportStructurePackZip(bundle);
    const imported = importStructurePackFile("custom.zip", zipBytes, "1.21.4");
    expect(imported.structures.length).toBe(1);
    expect(imported.structures[0].id).toBe("timber_frame");
    expect(imported.structures[0].nbtBase64).toBeTruthy();
  });
});

describe("Experimental Cluster Generator & Multi-Cell CommandBus", () => {
  it("generates constraint-compliant clusters for all presets", () => {
    for (const preset of CLUSTER_PRESETS) {
      const doc = createEmptyTownDocument({ ruleSetId: null, id: `c-${preset.id}`, name: preset.label });
      const res = generateBuildingCluster(doc, {
        ...DEFAULT_CLUSTER_OPTIONS,
        preset: preset.id,
        radius: 2,
        maxHeight: 3,
      });
      expect(res.placedCount).toBeGreaterThan(0);
    }
  });

  it("supports multi-cell rotate, move, delete, and undo/redo", () => {
    const doc = createEmptyTownDocument({ ruleSetId: null, id: "bus-test", name: "bus-test" });
    const bus = new TownCommandBus(doc);
    bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "timber_frame" });
    bus.placeCell({ cx: 1, cy: 0, cz: 0, type: "crane_frame" });

    const rot = bus.rotateCells(["0,0,0", "1,0,0"], true);
    expect(rot.changed).toBe(true);
    expect(Object.keys(rot.doc.cells).length).toBe(2);

    const moved = bus.moveCells(rot.rotatedKeys, 2, 0, 2);
    expect(moved.changed).toBe(true);
    expect(moved.movedKeys.every((k) => Boolean(moved.doc.cells[k]))).toBe(true);

    const del = bus.removeCells(moved.movedKeys);
    expect(del.changed).toBe(true);
    expect(Object.keys(del.doc.cells).length).toBe(0);

    const undone = bus.undo();
    expect(Object.keys(undone!.cells).length).toBe(2);
  });

  it("adapts building & tower geometry (not just block materials) to the active style", () => {
    const countNonAir = (styleId: string, type: "building" | "tower") => {
      const doc = createEmptyTownDocument({ ruleSetId: null, id: `adapt-${styleId}`, name: styleId, styleId });
      doc.cells["0,0,0"] = { cx: 0, cy: 0, cz: 0, type, variantSeed: 7 };
      const { grid } = solveTown(doc);
      let solid = 0;
      for (let i = 0; i < grid.data.length; i++) {
        if (grid.data[i] !== 0) solid++;
      }
      return { sizeY: grid.size[1], solid };
    };

    const medB = countNonAir("medieval", "building");
    const cnB = countNonAir("chinese_imperial", "building");
    const moorB = countNonAir("islamic_moorish", "building");
    const desB = countNonAir("desert", "building");

    // Different roof silhouettes produce different heights / voxel counts
    expect(desB.solid).not.toBe(medB.solid);
    expect(cnB.solid).not.toBe(medB.solid);
    expect(moorB.solid).not.toBe(desB.solid);
    expect(cnB.solid).not.toBe(moorB.solid);

    const medT = countNonAir("medieval", "tower");
    const cnT = countNonAir("chinese_imperial", "tower");
    const desT = countNonAir("desert", "tower");
    expect(desT.sizeY).toBeLessThan(medT.sizeY);
    expect(cnT.sizeY).toBeLessThan(medT.sizeY);
  });

  it("assigns popWeight=0 to unchanged voxels and popWeight=1 to newly added/changed voxels", () => {
    const atlas = buildProceduralAtlas();
    const doc1 = createEmptyTownDocument({ ruleSetId: null, id: "diff-1", name: "diff", styleId: "medieval" });
    doc1.cells["0,0,0"] = { cx: 0, cy: 0, cz: 0, type: "building", variantSeed: 5 };
    const { grid: grid1 } = solveTown(doc1);

    const doc2 = {
      ...doc1,
      cells: {
        ...doc1.cells,
        "2,0,0": { cx: 2, cy: 0, cz: 0, type: "building", variantSeed: 9 },
      },
    };
    const { grid: grid2 } = solveTown(doc2);
    const mesh = meshVoxelGrid(grid2, atlas.tileMap, grid1);

    let zeroCount = 0;
    let oneCount = 0;
    for (let i = 0; i < mesh.popWeights.length; i++) {
      if (mesh.popWeights[i] === 0) zeroCount++;
      else if (mesh.popWeights[i] === 1) oneCount++;
    }
    expect(zeroCount).toBeGreaterThan(0);
    expect(oneCount).toBeGreaterThan(0);
  });

  it("synthesizes emergent alleyway decorations in shared air cells between two opposing buildings", () => {
    const docSingle = createEmptyTownDocument({ ruleSetId: null, id: "air-1", name: "air", styleId: "medieval" });
    docSingle.cells["0,0,0"] = { cx: 0, cy: 0, cz: 0, type: "building", variantSeed: 3 };
    const { grid: singleGrid } = solveTown(docSingle);

    const docAlley = createEmptyTownDocument({ ruleSetId: null, id: "air-2", name: "air", styleId: "medieval" });
    docAlley.cells["0,0,0"] = { cx: 0, cy: 0, cz: 0, type: "building", variantSeed: 3 };
    docAlley.cells["2,0,0"] = { cx: 2, cy: 0, cz: 0, type: "building", variantSeed: 4 };
    const { grid: alleyGrid } = solveTown(docAlley);

    // Middle empty air cell (1,0,0) spans world x in [6..12], z in [0..6]
    // Center x=[8..10] is clear of single-building shutters/eaves at x=7 and x=11
    const countMiddleAlleyVoxels = (g: typeof singleGrid) => {
      let count = 0;
      const [sx, sy, sz] = g.size;
      const [ox, ,] = g.min;
      for (let y = 0; y < sy; y++) {
        for (let z = 0; z < sz; z++) {
          for (let x = 0; x < sx; x++) {
            const wx = ox + x;
            if (wx >= 8 && wx <= 10 && g.data[(y * sz + z) * sx + x] !== 0) {
              count++;
            }
          }
        }
      }
      return count;
    };

    expect(countMiddleAlleyVoxels(singleGrid)).toBe(0);
    expect(countMiddleAlleyVoxels(alleyGrid)).toBeGreaterThan(0);
  });

  it("auto-generates style-adaptive support columns beneath elevated structures", () => {
    const countGroundSupportVoxels = (styleId: string) => {
      const doc = createEmptyTownDocument({ ruleSetId: null, id: `sup-${styleId}`, name: styleId, styleId });
      doc.cells["0,2,0"] = { cx: 0, cy: 2, cz: 0, type: "building", variantSeed: 12 };
      const { grid } = solveTown(doc);
      let supportCount = 0;
      const [sx, sy, sz] = grid.size;
      const [, oy] = grid.min;
      for (let y = 0; y < sy; y++) {
        const wy = oy + y;
        if (wy > 10) continue; // only count support column levels y=0..10 below cy=2 (y=12)
        for (let z = 0; z < sz; z++) {
          for (let x = 0; x < sx; x++) {
            if (grid.data[(y * sz + z) * sx + x] !== 0) supportCount++;
          }
        }
      }
      return supportCount;
    };

    const cnSup = countGroundSupportVoxels("chinese_imperial");
    const gothSup = countGroundSupportVoxels("gothic_euro");
    const medSup = countGroundSupportVoxels("medieval");
    expect(cnSup).toBeGreaterThan(0);
    expect(gothSup).toBeGreaterThan(0);
    expect(medSup).toBeGreaterThan(0);
    expect(gothSup).not.toBe(medSup);
  });
});
