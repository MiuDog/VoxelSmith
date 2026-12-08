import { describe, expect, it } from "vitest";
import { exportLitematic } from "@/engine/formats/exporters/litematicExporter";
import { exportSchem } from "@/engine/formats/exporters/schemExporter";
import { exportStructureNbt } from "@/engine/formats/exporters/structureNbtExporter";
import { importFileToTownDocument } from "@/engine/formats/importers/fileImporter";
import { serializeProjectFile } from "@/engine/formats/project/projectFile";
import { getExamplePreset } from "@/engine/presets/exampleTowns";
import { solveTown } from "@/engine/pipeline/solveTown";
import { ExporterContext } from "@/engine/core/types";

function countNonAir(grid: ReturnType<typeof solveTown>["grid"]): number {
  let c = 0;
  for (let i = 0; i < grid.data.length; i++) {
    if (grid.data[i] !== 0) c++;
  }
  return c;
}

describe("File Importer (.json, .schem, .litematic, .nbt)", () => {
  const preset = getExamplePreset("woodland-house")!;
  const { grid } = solveTown(preset.document);
  const expectedBlocks = countNonAir(grid);
  const ctx: ExporterContext = {
    grid,
    townName: preset.title,
    styleId: preset.document.styleId,
    minecraftVersion: "1.21.4",
  };

  it("round-trips a .voxelsmith project preserving cells and style", () => {
    const bytes = serializeProjectFile(preset.document);
    const imported = importFileToTownDocument("woodland.voxelsmith", bytes);
    expect(imported.styleId).toBe("medieval");
    expect(Object.keys(imported.cells).length).toBe(
      Object.keys(preset.document.cells).length
    );
    const resolved = solveTown(imported);
    expect(countNonAir(resolved.grid)).toBe(expectedBlocks);
  });

  it("imports .schem into an editable voxel_stamp TownDocument preserving block count", () => {
    const schemBytes = exportSchem(ctx);
    const imported = importFileToTownDocument("woodland.schem", schemBytes);
    expect(imported.elements.length).toBe(1);
    expect(imported.elements[0].geometry.kind).toBe("voxel_stamp");
    const resolved = solveTown(imported);
    expect(countNonAir(resolved.grid)).toBe(expectedBlocks);
  });

  it("imports .litematic into an editable voxel_stamp TownDocument preserving block count", () => {
    const litematicBytes = exportLitematic(ctx);
    const imported = importFileToTownDocument("woodland.litematic", litematicBytes);
    expect(imported.elements.length).toBe(1);
    const resolved = solveTown(imported);
    expect(countNonAir(resolved.grid)).toBe(expectedBlocks);
  });

  it("imports .nbt structure into an editable voxel_stamp TownDocument preserving block count", () => {
    const nbtBytes = exportStructureNbt(ctx);
    const imported = importFileToTownDocument("woodland.nbt", nbtBytes);
    expect(imported.elements.length).toBe(1);
    const resolved = solveTown(imported);
    expect(countNonAir(resolved.grid)).toBe(expectedBlocks);
  });
});
