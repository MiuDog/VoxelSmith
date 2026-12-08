/**
 * Golden snapshot tests: lock down the exact voxel output of the engine so that
 * structural refactors (moving files, splitting modules) can be verified as
 * behavior-preserving. If a change is *meant* to alter generated output,
 * review the diff and update with `pnpm test -u`.
 */
import { createHash } from "node:crypto";
import { gunzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";
import { runExporter } from "@/engine/formats/exporters/exporterRegistry";
import { createEmptyTownDocument, TownCommandBus } from "@/engine/document/macroGrid";
import { meshVoxelGrid } from "@/engine/meshing/voxelMesher";
import { EXAMPLE_PRESETS } from "@/engine/presets/exampleTowns";
import { solveTown } from "@/engine/pipeline/solveTown";
import { listStructures } from "@/engine/structures/structureRegistry";
import { listStylePacks } from "@/engine/styles/styleRegistry";
import { TownDocument, VoxelGrid } from "@/engine/core/types";

function sha(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex").slice(0, 16);
}

function gridFingerprint(grid: VoxelGrid): string {
  const palette = grid.palette.map((b) => JSON.stringify(b)).join("|");
  const data = new Uint8Array(grid.data.buffer, grid.data.byteOffset, grid.data.byteLength);
  return `${grid.size.join("x")}@${grid.min.join(",")} palette=${sha(palette)} data=${sha(data)}`;
}

function docFingerprint(doc: TownDocument): string {
  return gridFingerprint(solveTown(doc).grid);
}

function sampleLayout(styleId: string, paletteId: string): TownDocument {
  const bus = new TownCommandBus(
    createEmptyTownDocument({ ruleSetId: null, id: `golden-${styleId}-${paletteId}`, name: "Golden", styleId, paletteId, seed: 1234 })
  );
  bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "building" });
  bus.placeCell({ cx: 1, cy: 0, cz: 0, type: "building" });
  bus.placeCell({ cx: 0, cy: 1, cz: 0, type: "building" });
  bus.placeCell({ cx: 0, cy: 0, cz: 1, type: "porch" });
  bus.placeCell({ cx: -1, cy: 0, cz: 0, type: "canopy" });
  bus.placeCell({ cx: 1, cy: 0, cz: 1, type: "stair", facing: "south" });
  return bus.getDocument();
}

describe("golden engine output", () => {
  it("example presets", () => {
    const out: Record<string, string> = {};
    for (const preset of EXAMPLE_PRESETS) out[preset.slug] = docFingerprint(preset.document);
    expect(out).toMatchSnapshot();
  });

  it("every style pack and palette on a sample layout", () => {
    const out: Record<string, string> = {};
    for (const pack of listStylePacks()) {
      for (const palette of pack.palettes) {
        out[`${pack.id}/${palette.id}`] = docFingerprint(sampleLayout(pack.id, palette.id));
      }
    }
    expect(out).toMatchSnapshot();
  });

  it("every registered structure type as a single cell", () => {
    const out: Record<string, string> = {};
    for (const def of listStructures()) {
      const bus = new TownCommandBus(
        createEmptyTownDocument({ ruleSetId: null, id: `golden-${def.id}`, name: "Golden", styleId: "medieval", seed: 99 })
      );
      bus.placeCell({ cx: 0, cy: 0, cz: 0, type: def.id });
      out[def.id] = docFingerprint(bus.getDocument());
    }
    expect(out).toMatchSnapshot();
  });

  it("mesh and exporter bytes for the first preset", () => {
    const preset = EXAMPLE_PRESETS[0];
    const { grid } = solveTown(preset.document);
    const mesh = meshVoxelGrid(grid, buildProceduralAtlas().tileMap);
    const out: Record<string, string> = {
      meshQuads: String(mesh.quadCount),
    };
    // .litematic and .schem embed timestamps, so only deterministic formats are hashed.
    // Gzip headers carry an mtime, so compressed payloads are hashed after decompression.
    for (const id of ["nbt", "mcstructure"]) {
      try {
        const { bytes } = runExporter(id, {
          grid,
          townName: preset.title,
          styleId: preset.document.styleId,
          minecraftVersion: "1.21.4",
        });
        out[id] = sha(bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes);
      } catch (err) {
        out[id] = `error: ${(err as Error).message}`;
      }
    }
    expect(out).toMatchSnapshot();
  });
});
