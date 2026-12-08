import { describe, expect, it } from "vitest";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";
import { meshVoxelGrid } from "@/engine/meshing/voxelMesher";
import { getExamplePreset } from "@/engine/presets/exampleTowns";
import { solveTown } from "@/engine/pipeline/solveTown";

describe("VoxelMesher", () => {
  it("culls interior faces, emits finite geometry, and packs bakeUvs in [0, 1]", () => {
    const preset = getExamplePreset("woodland-house")!;
    const atlas = buildProceduralAtlas();
    const { grid } = solveTown(preset.document);
    const mesh = meshVoxelGrid(grid, atlas.tileMap);

    expect(mesh.quadCount).toBeGreaterThan(1000);
    expect(mesh.triangleCount).toBe(mesh.quadCount * 2);
    expect(mesh.vertexCount).toBe(mesh.quadCount * 4);
    expect(mesh.lightmapWidth).toBeGreaterThanOrEqual(64);
    expect(mesh.lightmapWidth).toBe(mesh.lightmapHeight);

    let allPositionsFinite = true;
    for (let i = 0; i < mesh.positions.length; i++) {
      if (!Number.isFinite(mesh.positions[i])) {
        allPositionsFinite = false;
        break;
      }
    }
    expect(allPositionsFinite).toBe(true);

    let allBakeUvsValid = true;
    for (let i = 0; i < mesh.bakeUvs.length; i++) {
      const v = mesh.bakeUvs[i];
      if (!Number.isFinite(v) || v < 0 || v > 1) {
        allBakeUvsValid = false;
        break;
      }
    }
    expect(allBakeUvsValid).toBe(true);
    expect(grid.foundationCells.length).toBeGreaterThan(0);
  });
});
