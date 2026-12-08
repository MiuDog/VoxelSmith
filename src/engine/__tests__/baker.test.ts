import { describe, expect, it } from "vitest";
import { bakeVoxelLighting } from "@/engine/lighting/voxelRaytraceBaker";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";
import { meshVoxelGrid } from "@/engine/meshing/voxelMesher";
import { getExamplePreset } from "@/engine/presets/exampleTowns";
import { solveTown } from "@/engine/pipeline/solveTown";

describe("VoxelRaytraceBaker", () => {
  it("computes sunlit and shadowed texels in both presentationLight and groundLight", () => {
    const preset = getExamplePreset("desert-courtyard")!;
    const atlas = buildProceduralAtlas();
    const { grid } = solveTown(preset.document);
    const mesh = meshVoxelGrid(grid, atlas.tileMap);

    const result = bakeVoxelLighting(grid, mesh, "draft");
    expect(result).not.toBeNull();
    if (!result) return;

    let litCount = 0;
    let shadowedCount = 0;
    for (let i = 0; i < result.presentationLight.length; i += 4) {
      if (result.presentationLight[i + 3] === 255) {
        if (result.presentationLight[i] > 100) litCount++;
        else shadowedCount++;
      }
    }
    expect(litCount).toBeGreaterThan(100);
    expect(shadowedCount).toBeGreaterThan(100);

    let groundShadow = 0;
    let groundSun = 0;
    for (let i = 0; i < result.groundLight.length; i += 4) {
      if (result.groundLight[i] === 0) groundShadow++;
      if (result.groundLight[i] === 255) groundSun++;
    }
    expect(groundShadow).toBeGreaterThan(10);
    expect(groundSun).toBeGreaterThan(50);
  });
});
