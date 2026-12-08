import { describe, expect, it } from "vitest";
import { resolveBlockForVersion } from "@/engine/blocks/blockRegistry";
import { createEmptyTownDocument, TownCommandBus } from "@/engine/macro/macroGrid";
import { EXAMPLE_PRESETS } from "@/engine/presets/exampleTowns";
import { CONTROL_PRESETS, DEFAULT_CONTROLS_CONFIG } from "@/engine/settings/controlsConfig";
import { solveTown } from "@/engine/solver/solveTown";
import { getVoxelAt } from "@/engine/voxelGridBuilder";

function countNonAir(grid: ReturnType<typeof solveTown>["grid"]): number {
  let count = 0;
  for (let i = 0; i < grid.data.length; i++) {
    if (grid.data[i] !== 0) count++;
  }
  return count;
}

describe("Procedural Architectural Solvers (7x7x7 Stride-6, 6-Face Pairwise & MC Version Binding)", () => {
  it("deterministically solves all 3 example presets with rich palettes and valid foundations", () => {
    for (const preset of EXAMPLE_PRESETS) {
      const a = solveTown(preset.document);
      const b = solveTown(preset.document);
      expect(countNonAir(a.grid)).toBeGreaterThan(300);
      expect(a.grid.palette.length).toBeGreaterThan(6);
      expect(a.grid.foundationCells.length).toBeGreaterThan(20);
      expect(a.grid.data).toEqual(b.grid.data);
    }
  });

  it("solves all Medieval palettes and cleanly re-solves after erasing a middle cell", () => {
    for (const paletteId of ["woodland", "townhouse", "keep"]) {
      const bus = new TownCommandBus(
        createEmptyTownDocument({
          id: `med-${paletteId}`,
          name: "Medieval",
          styleId: "medieval",
          paletteId,
          seed: 555,
        })
      );
      bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "building" });
      bus.placeCell({ cx: 1, cy: 0, cz: 0, type: "building" });
      bus.placeCell({ cx: 2, cy: 0, cz: 0, type: "building" });
      bus.placeCell({ cx: 0, cy: 1, cz: 0, type: "building" });
      bus.placeCell({ cx: 1, cy: 1, cz: 0, type: "porch" }); // balcony
      bus.placeCell({ cx: 2, cy: 1, cz: 0, type: "building" });

      const full = solveTown(bus.getDocument());
      const fullCount = countNonAir(full.grid);
      expect(fullCount).toBeGreaterThan(400);

      // Erase middle ground cell and confirm clean re-solve
      bus.eraseCell(1, 0, 0);
      const afterErase = solveTown(bus.getDocument());
      expect(countNonAir(afterErase.grid)).toBeLessThan(fullCount);
      expect(countNonAir(afterErase.grid)).toBeGreaterThan(200);
      // (1,1,0) porch should now be classified as a skybridge!
      expect(afterErase.analysis.porchRoles.get("1,1,0")).toBe("skybridge");
    }
  });

  it("supports non-fixed-grid / arbitrary-shape SceneElements coexisting with macro-cells", () => {
    const bus = new TownCommandBus(
      createEmptyTownDocument({
        id: "mixed-shapes",
        name: "Custom Shapes",
        styleId: "desert",
        seed: 777,
      })
    );
    bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "building" });
    bus.addElement({
      id: "custom-box",
      role: "hall",
      seed: 11,
      geometry: {
        kind: "box",
        origin: [10, 0, 0],
        size: [9, 6, 5],
      },
    });
    bus.addElement({
      id: "round-tower",
      role: "tower",
      seed: 12,
      geometry: {
        kind: "cylinder",
        center: [24, 0, 4],
        radiusX: 4,
        radiusZ: 4,
        height: 11,
      },
    });
    bus.addElement({
      id: "poly-bastion",
      role: "bastion",
      seed: 13,
      geometry: {
        kind: "polygon",
        baseY: 0,
        height: 5,
        vertices: [
          [10, 10],
          [18, 10],
          [20, 15],
          [12, 17],
        ],
      },
    });
    bus.addElement({
      id: "custom-lantern",
      role: "prop",
      seed: 14,
      geometry: {
        kind: "voxel_stamp",
        origin: [8, 0, 8],
        size: [1, 2, 1],
        palette: [
          { id: "minecraft:air" },
          { id: "minecraft:oak_fence" },
          { id: "minecraft:lantern", props: { hanging: "false" } },
        ],
        data: [1, 2],
      },
    });

    const { grid } = solveTown(bus.getDocument());
    expect(countNonAir(grid)).toBeGreaterThan(500);
    const lx = 8 - grid.min[0];
    const ly = 1 - grid.min[1];
    const lz = 8 - grid.min[2];
    expect(getVoxelAt(grid, lx, ly, lz).id).toBe("minecraft:lantern");
  });

  it("decouples structure generation from style painting (white-box -> medieval -> desert)", () => {
    const bus = new TownCommandBus(
      createEmptyTownDocument({
        id: "two-stage",
        name: "Two Stage",
        styleId: "none",
        seed: 999,
      })
    );
    bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "building" });
    bus.placeCell({ cx: 1, cy: 0, cz: 0, type: "porch" });

    const whitebox = solveTown(bus.getDocument());
    expect(whitebox.grid.palette.some((p) => p.id === "minecraft:white_concrete")).toBe(true);
    expect(whitebox.grid.palette.some((p) => p.id === "minecraft:gray_concrete")).toBe(true);

    bus.updateMeta({ styleId: "medieval", paletteId: "townhouse" });
    const medieval = solveTown(bus.getDocument());
    expect(medieval.grid.palette.some((p) => p.id === "minecraft:brick_stairs")).toBe(true);
    expect(medieval.grid.size).toEqual(whitebox.grid.size);

    bus.updateMeta({ styleId: "desert", paletteId: "sandstone-courtyard" });
    const desert = solveTown(bus.getDocument());
    expect(desert.grid.palette.some((p) => p.id === "minecraft:sandstone")).toBe(true);
  });

  it("uses 7x7x7 overlapping stride-6 seams between adjacent blocks and supports erase_face", () => {
    const bus = new TownCommandBus(
      createEmptyTownDocument({
        id: "stride-6",
        name: "Stride 6",
        styleId: "none",
        seed: 101,
      })
    );
    bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "building" });
    bus.placeCell({ cx: 1, cy: 0, cz: 0, type: "building" });

    const { grid: full } = solveTown(bus.getDocument());
    // Two 7-wide blocks with 1-block overlap span 13 blocks along X (0..12) plus 1-block roof eave overhangs (-1..13 = 15)
    expect(full.max[0] - full.min[0] + 1).toBe(15);

    // Erase north face of block (0,0,0) and confirm wall voxels on north edge are removed
    const beforeCount = countNonAir(full);
    bus.setCellFaceMode(0, 0, 0, "north", "erased");
    const { grid: afterFaceErase } = solveTown(bus.getDocument());
    expect(countNonAir(afterFaceErase)).toBeLessThan(beforeCount);
  });

  it("binds block palette resolution to the project Minecraft version", () => {
    expect(resolveBlockForVersion("minecraft:pale_oak_planks", "1.21.4")).toBe(
      "minecraft:pale_oak_planks"
    );
    expect(resolveBlockForVersion("minecraft:pale_oak_planks", "1.18.2")).toBe(
      "minecraft:birch_planks"
    );

    const bus = new TownCommandBus(
      createEmptyTownDocument({
        id: "mc-version-test",
        name: "Pale Oak Test",
        styleId: "medieval",
        paletteId: "pale-timber",
        minecraftVersion: "1.21.4",
        seed: 202,
      })
    );
    bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "building" });
    const v1214 = solveTown(bus.getDocument());
    expect(v1214.grid.palette.some((p) => p.id === "minecraft:pale_oak_planks")).toBe(true);

    bus.updateMeta({ minecraftVersion: "1.18.2" });
    const v1182 = solveTown(bus.getDocument());
    expect(v1182.grid.palette.some((p) => p.id === "minecraft:pale_oak_planks")).toBe(false);
    expect(v1182.grid.palette.some((p) => p.id === "minecraft:birch_planks")).toBe(true);
  });

  it("solves tower, bridge, courtyard, market_stall, stilt support, roofStyle & new style packs", () => {
    const bus = new TownCommandBus(
      createEmptyTownDocument({
        id: "voxeldreamer-parity",
        name: "VoxelDreamer Parity",
        styleId: "castle",
        paletteId: "mossy-fortress",
        roofStyle: "spire",
        seed: 888,
      })
    );
    bus.placeCell({ cx: 0, cy: 0, cz: 0, type: "tower" });
    bus.placeCell({ cx: 1, cy: 1, cz: 0, type: "bridge" }); // elevated bridge
    bus.placeCell({ cx: 2, cy: 1, cz: 0, type: "building" }); // elevated stilt house
    bus.placeCell({ cx: 1, cy: 0, cz: 1, type: "courtyard" });
    bus.placeCell({ cx: 2, cy: 0, cz: 1, type: "market_stall" });

    const castleRes = solveTown(bus.getDocument());
    expect(countNonAir(castleRes.grid)).toBeGreaterThan(600);
    expect(castleRes.grid.palette.some((p) => p.id === "minecraft:mossy_stone_bricks")).toBe(true);

    // Switch to Rustic Cottage + flat_parapet roofStyle
    bus.updateMeta({ styleId: "rustic", paletteId: "autumn-cottage", roofStyle: "flat_parapet" });
    const rusticRes = solveTown(bus.getDocument());
    expect(rusticRes.grid.palette.some((p) => p.id === "minecraft:oak_planks")).toBe(true);

    // Controls presets check
    expect(DEFAULT_CONTROLS_CONFIG.rotateButton).toBe("right");
    expect(CONTROL_PRESETS.blender.patch.rotateButton).toBe("middle");
    expect(CONTROL_PRESETS.classic_orbit.patch.rotateButton).toBe("left");
  });
});
