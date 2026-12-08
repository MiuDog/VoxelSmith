import { describe, expect, it } from "vitest";
import { gzipSync, strToU8 } from "fflate";
import {
  CURRENT_PROJECT_FORMAT_VERSION,
  PROJECT_FILE_FORMAT,
  ProjectFileError,
  parseProjectFile,
  projectFileName,
  serializeProjectFile,
} from "@/engine/formats/project/projectFile";
import { importFileToTownDocument } from "@/engine/formats/importers/fileImporter";
import { getExamplePreset } from "@/engine/presets/exampleTowns";
import { solveTown } from "@/engine/pipeline/solveTown";
import type { TownDocument } from "@/engine/core/types";
import { convertLegacyDocument, SPATIAL_RULESET_ID } from "@/engine/spatial/townAdapter";

const preset = getExamplePreset("woodland-house")!;
const doc: TownDocument = {
  ...preset.document,
  id: "proj-1",
  roofStyle: preset.document.roofStyle ?? "gable",
  styleOverrides: { "0,0,0": { styleId: "desert" } },
};

function gridHash(d: TownDocument): string {
  const { grid } = solveTown(d);
  let h = 0;
  for (let i = 0; i < grid.data.length; i++) h = (h * 31 + grid.data[i]) | 0;
  return `${grid.size.join("x")}:${grid.palette.length}:${h}`;
}

function errorCode(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof ProjectFileError ? e.code : "other";
  }
  return undefined;
}

describe("VoxelSmith project file (.voxelsmith)", () => {
  it("writes a gzip envelope with the current format version", () => {
    const bytes = serializeProjectFile(doc, { now: new Date("2026-01-01T00:00:00Z"), appVersion: "0.1.0" });
    expect([bytes[0], bytes[1]]).toEqual([0x1f, 0x8b]);
    const plain = JSON.parse(new TextDecoder().decode(serializeProjectFile(doc, { compress: false })));
    expect(plain.format).toBe(PROJECT_FILE_FORMAT);
    expect(plain.formatVersion).toBe(CURRENT_PROJECT_FORMAT_VERSION);
    expect(plain.document.id).toBe("proj-1");
  });

  it("round-trips the document exactly, including id and every field", () => {
    const parsed = parseProjectFile(serializeProjectFile(doc));
    expect(parsed.migrated).toBe(false);
    expect(parsed.document).toEqual(doc);
    expect(gridHash(parsed.document)).toBe(gridHash(doc));
  });

  it("reads the plain-JSON envelope too", () => {
    const parsed = parseProjectFile(serializeProjectFile(doc, { compress: false }));
    expect(parsed.document).toEqual(doc);
  });

  it("migrates legacy bare-document .voxelsmith.json files (v0)", () => {
    const legacy = strToU8(JSON.stringify(doc, null, 2));
    const parsed = parseProjectFile(legacy);
    expect(parsed.sourceVersion).toBe(0);
    expect(parsed.migrated).toBe(true);
    // v0 -> v1 -> v2: the legacy document is converted to the spatial model.
    expect(parsed.document).toEqual(convertLegacyDocument(doc).document);
  });

  it("migrates v1 documents to the spatial model (v2) and reports what changed", () => {
    const v1 = {
      format: PROJECT_FILE_FORMAT,
      formatVersion: 1,
      document: {
        id: "old",
        name: "Old Town",
        styleId: "medieval",
        seed: 7,
        gridConfig: { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
        season: "summer",
        elements: [],
        cells: {
          "0,0,0": { cx: 0, cy: 0, cz: 0, type: "tudor_gabled_house", variantSeed: 3, facing: "east", faces: { north: { mode: "erased" } } },
          "1,0,0": { cx: 1, cy: 0, cz: 0, type: "bridge", variantSeed: 1 },
          "2,0,0": { cx: 2, cy: 0, cz: 0, type: "floating_island", variantSeed: 1 },
        },
      },
    };
    const parsed = parseProjectFile(gzipSync(strToU8(JSON.stringify(v1))));
    expect(parsed.sourceVersion).toBe(1);
    expect(parsed.migrated).toBe(true);
    expect(parsed.document.ruleSetId).toBe(SPATIAL_RULESET_ID);
    expect(parsed.document.styleId).toBe("medieval"); // the spatial model has a medieval style now
    expect(parsed.document.cells).toEqual({
      "0,0,0": { cx: 0, cy: 0, cz: 0, type: "building", variantSeed: 3, facing: "east" },
      "1,0,0": { cx: 1, cy: 0, cz: 0, type: "porch", variantSeed: 1 },
    });
    expect(parsed.warnings).toHaveLength(2);
    expect(parsed.warnings.join("\n")).toContain("floating_island ×1");
    // Saving and reopening the migrated document is lossless.
    const again = parseProjectFile(serializeProjectFile(parsed.document));
    expect(again.migrated).toBe(false);
    expect(again.warnings).toEqual([]);
    expect(again.document).toEqual(parsed.document);
  });

  it("fills defaults for sparse legacy files", () => {
    const parsed = parseProjectFile(strToU8(JSON.stringify({ cells: {} })), "My Build");
    expect(parsed.document.name).toBe("My Build");
    expect(parsed.document.season).toBe("summer");
    expect(parsed.document.gridConfig).toEqual({ cellSizeXZ: 7, storyHeight: 7, overlap: 1 });
    expect(parsed.document.elements).toEqual([]);
  });

  it("refuses files from a newer format version with a clear error", () => {
    const future = gzipSync(
      strToU8(JSON.stringify({ format: PROJECT_FILE_FORMAT, formatVersion: CURRENT_PROJECT_FORMAT_VERSION + 1, document: {} }))
    );
    expect(errorCode(() => parseProjectFile(future))).toBe("too_new");
  });

  it("rejects non-project and damaged files", () => {
    expect(errorCode(() => parseProjectFile(strToU8("hello")))).toBe("not_a_project");
    expect(errorCode(() => parseProjectFile(strToU8(JSON.stringify({ foo: 1 }))))).toBe("not_a_project");
    expect(errorCode(() => parseProjectFile(new Uint8Array([0x1f, 0x8b, 1, 2, 3])))).toBe("invalid");
    const badCell = { format: PROJECT_FILE_FORMAT, formatVersion: 1, document: { cells: { a: { cx: 0 } } } };
    expect(errorCode(() => parseProjectFile(strToU8(JSON.stringify(badCell))))).toBe("invalid");
  });

  it("rejects malformed objects and out-of-range grid sizes", () => {
    const wrap = (document: unknown) =>
      strToU8(JSON.stringify({ format: PROJECT_FILE_FORMAT, formatVersion: 1, document }));
    expect(errorCode(() => parseProjectFile(wrap({ cells: {}, elements: [null] })))).toBe("invalid");
    expect(errorCode(() => parseProjectFile(wrap({ cells: {}, elements: [{ id: "a" }] })))).toBe("invalid");
    expect(errorCode(() => parseProjectFile(wrap({ cells: {}, gridConfig: { cellSizeXZ: -7, storyHeight: 7 } })))).toBe("invalid");
    expect(errorCode(() => parseProjectFile(wrap({ cells: {}, gridConfig: { cellSizeXZ: 7 } })))).toBe("invalid");
  });

  it("refuses gzip files that declare a huge expanded size", () => {
    const bytes = gzipSync(strToU8("{}"));
    const n = bytes.length;
    bytes.set([0xff, 0xff, 0xff, 0x7f], n - 4); // ~2 GiB
    expect(errorCode(() => parseProjectFile(bytes))).toBe("invalid");
  });

  it("importing a project creates a new id but keeps fields the old importer dropped", () => {
    const imported = importFileToTownDocument("woodland.voxelsmith", serializeProjectFile(doc));
    expect(imported.id).not.toBe(doc.id);
    expect(imported.roofStyle).toBe(doc.roofStyle);
    expect(imported.styleOverrides).toEqual(doc.styleOverrides);
  });

  it("makes safe file names and keeps non-Latin names", () => {
    expect(projectFileName("山城 / 第一版")).toBe("山城 第一版.voxelsmith");
    expect(projectFileName("  ")).toBe("voxelsmith-project.voxelsmith");
  });
});
