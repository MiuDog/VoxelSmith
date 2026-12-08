import { describe, expect, it } from "vitest";
import {
  applyTerrainBrush,
  createFlatTerrain,
  generateProceduralTerrain,
  getCellGroundY,
  sampleTerrainHeight,
  voxelizeTerrain,
} from "@/engine/terrain/terrainEngine";
import { VoxelGridBuilder } from "@/engine/voxel/voxelGridBuilder";

describe("Procedural Terrain Engine & Sculpting Brushes", () => {
  it("generates deterministic terrain heights and surfaces for a given seed", () => {
    const a = generateProceduralTerrain({ preset: "meadow", seed: 12345, sizeX: 24, sizeZ: 24, originX: -12, originZ: -12 });
    const b = generateProceduralTerrain({ preset: "meadow", seed: 12345, sizeX: 24, sizeZ: 24, originX: -12, originZ: -12 });
    expect(a.heights).toEqual(b.heights);
    expect(a.surfaces).toEqual(b.surfaces);
    expect(sampleTerrainHeight(a, 0, 0)).toBeGreaterThanOrEqual(1);
    expect(getCellGroundY(a, 0, 0, 7)).toBeGreaterThanOrEqual(1);
  });

  it("applies raise, lower, smooth, flatten, and paint_surface brushes immutably", () => {
    const flat = createFlatTerrain(5, "grass", 16);
    const centerX = flat.originX + 8;
    const centerZ = flat.originZ + 8;

    const raised = applyTerrainBrush(flat, centerX, centerZ, {
      tool: "raise",
      radius: 3,
      strength: 2,
      surface: "grass",
    });
    expect(sampleTerrainHeight(raised, centerX, centerZ)).toBeGreaterThan(5);
    expect(sampleTerrainHeight(flat, centerX, centerZ)).toBe(5);

    const lowered = applyTerrainBrush(raised, centerX, centerZ, {
      tool: "lower",
      radius: 3,
      strength: 3,
      surface: "grass",
    });
    expect(sampleTerrainHeight(lowered, centerX, centerZ)).toBeLessThan(
      sampleTerrainHeight(raised, centerX, centerZ)
    );

    const smoothed = applyTerrainBrush(raised, centerX, centerZ, {
      tool: "smooth",
      radius: 3,
      strength: 1,
      surface: "grass",
    });
    expect(smoothed.heights.length).toBe(flat.heights.length);

    const flattened = applyTerrainBrush(raised, centerX, centerZ, {
      tool: "flatten",
      radius: 3,
      strength: 2,
      surface: "grass",
      flattenHeight: 4,
    });
    expect(sampleTerrainHeight(flattened, centerX, centerZ)).toBeLessThan(
      sampleTerrainHeight(raised, centerX, centerZ)
    );

    const painted = applyTerrainBrush(flat, centerX, centerZ, {
      tool: "paint_surface",
      radius: 3,
      strength: 1,
      surface: "sand",
    });
    const idx = 8 * painted.sizeX + 8;
    expect(painted.surfaces[idx]).toBe("sand");
  });

  it("voxelizes terrain into valid non-air Minecraft blocks", () => {
    const terrain = generateProceduralTerrain({ preset: "alpine", seed: 77, sizeX: 16, sizeZ: 16, originX: -8, originZ: -8 });
    const builder = new VoxelGridBuilder();
    voxelizeTerrain(terrain, builder);
    const grid = builder.finalize(true);

    let nonAir = 0;
    for (let i = 0; i < grid.data.length; i++) {
      if (grid.data[i] !== 0) nonAir++;
    }
    expect(nonAir).toBeGreaterThan(256);
    expect(grid.min[1]).toBe(0);
  });

  it("expands terrain bounds infinitely when sculpting outside initial area", () => {
    const flat = createFlatTerrain(4, "grass", 16);
    const farX = flat.originX + flat.sizeX + 20;
    const farZ = flat.originZ - 12;

    const expanded = applyTerrainBrush(flat, farX, farZ, {
      tool: "raise",
      radius: 3,
      strength: 4,
      surface: "grass",
    });

    expect(expanded.sizeX).toBeGreaterThan(flat.sizeX);
    expect(expanded.sizeZ).toBeGreaterThan(flat.sizeZ);
    expect(expanded.originZ).toBeLessThan(flat.originZ);
    expect(sampleTerrainHeight(expanded, farX, farZ)).toBeGreaterThan(4);
    expect(sampleTerrainHeight(expanded, flat.originX + 4, flat.originZ + 4)).toBe(4);
  });
});
