import { cellKey } from "@/engine/macro/macroGrid";
import { hashCoords, SeededRng } from "@/engine/rng";
import {
  Facing,
  MacroGridAnalysis,
  StylePack,
  StylePaletteVariant,
  TownDocument,
  VoxelGridBuilderLike,
} from "@/engine/types";
import {
  buildExteriorStaircase,
  buildFramedDoor,
  buildShutteredWindow,
  placeDeckProps,
} from "@/engine/solver/detailPrimitives";
import { buildMedievalRoofs } from "@/engine/solver/roofSolver";

export const MEDIEVAL_PALETTES: StylePaletteVariant[] = [
  {
    id: "woodland",
    name: "Woodland Timber",
    description: "Warm plaster infill with stripped oak framing, stone plinth, and spruce roofs.",
    plinth: "minecraft:stone_bricks",
    plinthAlt: "minecraft:cobblestone",
    pillar: "minecraft:stripped_oak_log",
    beam: "minecraft:spruce_log",
    wallGround: "minecraft:stone_bricks",
    wallUpper: "minecraft:white_concrete",
    wallAccent: "minecraft:calcite",
    roofStair: "minecraft:spruce_stairs",
    roofSlab: "minecraft:spruce_slab",
    roofBlock: "minecraft:spruce_planks",
    roofTrimStair: "minecraft:dark_oak_stairs",
    porchPlank: "minecraft:oak_planks",
    porchSlab: "minecraft:oak_slab",
    fence: "minecraft:oak_fence",
    fenceGate: "minecraft:oak_fence_gate",
    trapdoor: "minecraft:spruce_trapdoor",
    door: "minecraft:spruce_door",
    stairBlock: "minecraft:dark_oak_stairs",
    windowPane: "minecraft:glass_pane",
    awningA: "minecraft:green_wool",
    awningB: "minecraft:white_wool",
  },
  {
    id: "townhouse",
    name: "Tall Townhouse",
    description: "Dark oak framing, warm wood walls, terracotta brick roofs, and stepped stone gables.",
    plinth: "minecraft:stone_bricks",
    plinthAlt: "minecraft:mossy_stone_bricks",
    pillar: "minecraft:dark_oak_log",
    beam: "minecraft:stripped_dark_oak_log",
    wallGround: "minecraft:stone_bricks",
    wallUpper: "minecraft:oak_planks",
    wallAccent: "minecraft:stripped_oak_log",
    roofStair: "minecraft:brick_stairs",
    roofSlab: "minecraft:brick_slab",
    roofBlock: "minecraft:bricks",
    roofTrimStair: "minecraft:stone_brick_stairs",
    porchPlank: "minecraft:spruce_planks",
    porchSlab: "minecraft:spruce_slab",
    fence: "minecraft:dark_oak_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:dark_oak_trapdoor",
    door: "minecraft:dark_oak_door",
    stairBlock: "minecraft:dark_oak_stairs",
    windowPane: "minecraft:brown_stained_glass_pane",
    awningA: "minecraft:red_wool",
    awningB: "minecraft:white_wool",
    steppedGable: true,
  },
  {
    id: "keep",
    name: "Stone Market Keep",
    description: "Cobblestone & andesite masonry with dark spruce hipped roofs and striped market canopies.",
    plinth: "minecraft:cobblestone",
    plinthAlt: "minecraft:andesite",
    pillar: "minecraft:dark_oak_log",
    beam: "minecraft:dark_oak_log",
    wallGround: "minecraft:cobblestone",
    wallUpper: "minecraft:andesite",
    wallAccent: "minecraft:stone_bricks",
    roofStair: "minecraft:dark_oak_stairs",
    roofSlab: "minecraft:dark_oak_slab",
    roofBlock: "minecraft:dark_oak_planks",
    porchPlank: "minecraft:spruce_planks",
    porchSlab: "minecraft:spruce_slab",
    fence: "minecraft:dark_oak_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:spruce_trapdoor",
    door: "minecraft:dark_oak_door",
    stairBlock: "minecraft:spruce_stairs",
    windowPane: "minecraft:glass_pane",
    awningA: "minecraft:orange_wool",
    awningB: "minecraft:white_wool",
    hippedRoof: true,
  },
  {
    id: "pale-timber",
    name: "Pale Oak & Tuff",
    description: "1.21.4 Pale Oak framing with Tuff Brick plinths and Deepslate roofs (auto-falls back on older MC).",
    plinth: "minecraft:tuff_bricks",
    plinthAlt: "minecraft:deepslate_bricks",
    pillar: "minecraft:pale_oak_log",
    beam: "minecraft:pale_oak_log",
    wallGround: "minecraft:tuff_bricks",
    wallUpper: "minecraft:pale_oak_planks",
    wallAccent: "minecraft:calcite",
    roofStair: "minecraft:deepslate_tile_stairs",
    roofSlab: "minecraft:deepslate_tile_slab",
    roofBlock: "minecraft:deepslate_tiles",
    roofTrimStair: "minecraft:tuff_brick_stairs",
    porchPlank: "minecraft:pale_oak_planks",
    porchSlab: "minecraft:pale_oak_slab",
    fence: "minecraft:pale_oak_fence",
    fenceGate: "minecraft:birch_fence_gate",
    trapdoor: "minecraft:pale_oak_trapdoor",
    door: "minecraft:pale_oak_door",
    stairBlock: "minecraft:deepslate_brick_stairs",
    windowPane: "minecraft:glass_pane",
    awningA: "minecraft:blue_wool",
    awningB: "minecraft:white_wool",
  },
];

const DIRS: Array<{ facing: Facing; dx: number; dz: number }> = [
  { facing: "north", dx: 0, dz: -1 },
  { facing: "south", dx: 0, dz: 1 },
  { facing: "east", dx: 1, dz: 0 },
  { facing: "west", dx: -1, dz: 0 },
];

export const medievalStylePack: StylePack = {
  id: "medieval",
  displayName: "Medieval",
  tagline: "Half-timbered houses, steep roofs, porches & skybridges",
  description:
    "Stone foundations, oak timber framing, steep shingle or brick roofs, dormers, shuttered windows, flower boxes, and wooden balconies.",
  placeholderBlock: "minecraft:stone_bricks",
  defaultGridConfig: { cellSizeXZ: 7, storyHeight: 5 },
  palettes: MEDIEVAL_PALETTES,

  synthesizeMacroCells(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    palette: StylePaletteVariant,
    builder: VoxelGridBuilderLike
  ): void {
    const { cellSizeXZ, storyHeight } = doc.gridConfig;
    const rng = new SeededRng(doc.seed ^ 0x51a9d3);
    const { buildingLookup, porchLookup, allLookup, porchRoles } = analysis;

    // 1. Building cells (walls, timber framing, floors, windows, doors)
    for (const cell of analysis.buildings) {
      const cellRng = new SeededRng(cell.variantSeed ^ doc.seed);
      const x0 = cell.cx * cellSizeXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = cell.cz * cellSizeXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = cell.cy * storyHeight;
      const y1 = y0 + storyHeight - 1;

      const hasAbove = buildingLookup.has(cellKey(cell.cx, cell.cy + 1, cell.cz));
      const hasBelow = buildingLookup.has(cellKey(cell.cx, cell.cy - 1, cell.cz));

      // Floor / foundation slab
      if (cell.cy === 0) {
        builder.fill(x0, y0, z0, x1, y0, z1, palette.plinth);
      } else if (!hasBelow) {
        builder.fill(x0, y0, z0, x1, y0, z1, palette.porchPlank);
      } else {
        builder.fill(x0 + 1, y0, z0 + 1, x1 - 1, y0, z1 - 1, palette.porchPlank);
      }

      // Ceiling floor beam ring if building stacks above
      if (hasAbove) {
        builder.fill(x0, y1, z0, x1, y1, z1, palette.porchPlank);
      }

      // Build exposed cardinal walls (skip interior walls between adjacent buildings!)
      for (const { facing, dx, dz } of DIRS) {
        const neighborBuilding = buildingLookup.get(cellKey(cell.cx + dx, cell.cy, cell.cz + dz));
        if (neighborBuilding) continue;

        const isZWall = dz !== 0;
        const fixedCoord = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
        const startU = (isZWall ? x0 : z0) + 1;
        const endU = (isZWall ? x1 : z1) - 1;
        const midU = Math.floor((startU + endU) / 2);

        for (let y = y0 + 1; y <= y1; y++) {
          for (let u = startU; u <= endU; u++) {
            const wx = isZWall ? u : fixedCoord;
            const wz = isZWall ? fixedCoord : u;

            let mat: string;
            if (y === y1) {
              mat = palette.beam;
            } else if (cell.cy === 0 && y === y0 + 1) {
              mat = cellRng.chance(0.25) ? palette.plinthAlt : palette.wallGround;
            } else if (cell.cy === 0) {
              mat = cellRng.chance(0.2) ? palette.wallAccent : palette.wallUpper;
            } else {
              mat = cellRng.chance(0.2) ? palette.wallAccent : palette.wallUpper;
            }
            builder.set(wx, y, wz, mat);
          }
        }

        // Wall detail: doorway if adjacent to ground or ground_porch or upper_balcony, else shuttered window
        const neighborAll = allLookup.get(cellKey(cell.cx + dx, cell.cy, cell.cz + dz));
        const midX = isZWall ? midU : fixedCoord;
        const midZ = isZWall ? fixedCoord : midU;

        if (
          (cell.cy === 0 && (!neighborAll || neighborAll.type === "porch")) ||
          (cell.cy > 0 && neighborAll?.type === "porch")
        ) {
          // Place door on ground or leading to balcony/skybridge (with deterministic probability on ground)
          const shouldDoor =
            neighborAll?.type === "porch" ||
            (cell.cy === 0 && cellRng.chance(0.55));
          if (shouldDoor) {
            buildFramedDoor(builder, midX, y0 + 1, midZ, facing, palette, neighborAll?.type !== "porch");
          } else {
            buildShutteredWindow(builder, midX, y0 + 2, midZ, facing, palette, true, cellRng.chance(0.6));
          }
        } else if (!neighborAll || neighborAll.type === "canopy") {
          buildShutteredWindow(
            builder,
            midX,
            y0 + 2,
            midZ,
            facing,
            palette,
            cell.cy > 0 || cellRng.chance(0.65),
            cellRng.chance(0.65)
          );
        }
      }

      // Corner structural timber pillars
      const corners: Array<[number, number]> = [
        [x0, z0],
        [x1, z0],
        [x0, z1],
        [x1, z1],
      ];
      for (const [cxp, czp] of corners) {
        for (let y = y0; y <= y1; y++) {
          const isGroundBase = cell.cy === 0 && y === y0;
          builder.set(cxp, y, czp, isGroundBase ? palette.plinth : palette.pillar);
        }
        // Subtle foliage bush tucked at exposed ground corners
        if (cell.cy === 0 && cellRng.chance(0.45)) {
          const ox = cxp === x0 ? -1 : 1;
          const oz = czp === z0 ? -1 : 1;
          if (
            !allLookup.has(cellKey(cell.cx + ox, 0, cell.cz)) &&
            !allLookup.has(cellKey(cell.cx, 0, cell.cz + oz))
          ) {
            builder.set(cxp + ox, 0, czp, "minecraft:oak_leaves");
            if (cellRng.chance(0.5)) {
              builder.set(cxp + ox, 1, czp, "minecraft:oak_leaves");
            }
          }
        }
      }
    }

    // 2. Exposed top-most building cells get merged pitched roofs
    const topBuildings = analysis.buildings.filter(
      (b) => !buildingLookup.has(cellKey(b.cx, b.cy + 1, b.cz))
    );
    buildMedievalRoofs(
      topBuildings,
      buildingLookup,
      cellSizeXZ,
      storyHeight,
      palette,
      builder,
      rng
    );

    // 3. Porch cells: ground_porch, upper_balcony, or skybridge
    for (const porch of analysis.porches) {
      const pk = cellKey(porch.cx, porch.cy, porch.cz);
      const role = porchRoles.get(pk) ?? "ground_porch";
      const porchRng = new SeededRng(porch.variantSeed ^ doc.seed ^ 0x223);
      const x0 = porch.cx * cellSizeXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = porch.cz * cellSizeXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = porch.cy * storyHeight;
      const y1 = y0 + storyHeight - 1;

      if (role === "ground_porch") {
        // Stone plinth floor + corner posts + covered slab/plank roof + partial railings + props
        builder.fill(x0, 0, z0, x1, 0, z1, palette.porchPlank);
        const hasUpperPorch = porchLookup.has(cellKey(porch.cx, 1, porch.cz));
        // Roof deck at y1 if no upper porch replaces it (upper balcony builds its own floor at y1+1)
        if (!hasUpperPorch) {
          builder.fill(x0, y1, z0, x1, y1, z1, palette.porchSlab, { type: "top" });
          builder.fill(x0 + 1, y1, z0 + 1, x1 - 1, y1, z1 - 1, palette.porchPlank);
        }

        // Corner timber posts
        for (const [px, pz] of [
          [x0, z0],
          [x1, z0],
          [x0, z1],
          [x1, z1],
        ]) {
          for (let y = 1; y <= y1; y++) {
            builder.set(px, y, pz, palette.pillar);
          }
        }

        // Perimeter railings on exposed sides (leaving center opening)
        for (const { facing, dx, dz } of DIRS) {
          const n = allLookup.get(cellKey(porch.cx + dx, 0, porch.cz + dz));
          if (n) continue;
          const isZ = dz !== 0;
          const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
          const u0 = (isZ ? x0 : z0) + 1;
          const u1 = (isZ ? x1 : z1) - 1;
          const mid = Math.floor((u0 + u1) / 2);
          for (let u = u0; u <= u1; u++) {
            if (Math.abs(u - mid) <= 1) continue; // entrance gap
            const fx = isZ ? u : fixed;
            const fz = isZ ? fixed : u;
            builder.set(fx, 1, fz, palette.fence);
          }
        }

        // Under-porch crate/barrel & lantern
        placeDeckProps(builder, x0 + 1, 1, z0 + 1, porchRng);
        builder.set(x0 + 3, y1 - 1, z0 + 3, "minecraft:lantern", { hanging: "true" });
      } else if (role === "upper_balcony") {
        // Elevated terrace/balcony with perimeter fence + doorway opening + flower pots & barrels
        builder.fill(x0, y0, z0, x1, y0, z1, palette.porchPlank);
        for (const { facing, dx, dz } of DIRS) {
          const n = allLookup.get(cellKey(porch.cx + dx, porch.cy, porch.cz + dz));
          if (n && (n.type === "building" || n.type === "porch")) {
            // Ensure doorway connects cleanly if adjacent is a building
            if (n.type === "building") {
              const isZ = dz !== 0;
              const edgeX = isZ ? x0 + 3 : facing === "west" ? x0 - 1 : x1 + 1;
              const edgeZ = isZ ? (facing === "north" ? z0 - 1 : z1 + 1) : z0 + 3;
              buildFramedDoor(builder, edgeX, y0 + 1, edgeZ, facing, palette, false);
            }
            continue;
          }
          const isZ = dz !== 0;
          const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
          const u0 = isZ ? x0 : z0;
          const u1 = isZ ? x1 : z1;
          for (let u = u0; u <= u1; u++) {
            const fx = isZ ? u : fixed;
            const fz = isZ ? fixed : u;
            builder.set(fx, y0 + 1, fz, palette.fence);
          }
        }
        // Corner lantern posts & props
        builder.set(x0, y0 + 2, z0, "minecraft:lantern", { hanging: "false" });
        placeDeckProps(builder, x0 + 1, y0 + 1, z1 - 1, porchRng);
        placeDeckProps(builder, x1 - 1, y0 + 1, z0 + 1, porchRng);
      } else {
        // Skybridge connecting buildings across open air!
        const hasN = allLookup.has(cellKey(porch.cx, porch.cy, porch.cz - 1));
        const hasS = allLookup.has(cellKey(porch.cx, porch.cy, porch.cz + 1));
        const hasE = allLookup.has(cellKey(porch.cx + 1, porch.cy, porch.cz));
        const hasW = allLookup.has(cellKey(porch.cx - 1, porch.cy, porch.cz));

        const spanAlongZ = (hasN || hasS) && !(hasE || hasW);
        const spanAlongX = (hasE || hasW) && !(hasN || hasS);

        // Narrower bridge deck (width 5 inside 7x7) for sleek architectural bridge profile
        const bx0 = spanAlongZ ? x0 + 1 : x0;
        const bx1 = spanAlongZ ? x1 - 1 : x1;
        const bz0 = spanAlongX ? z0 + 1 : z0;
        const bz1 = spanAlongX ? z1 - 1 : z1;

        builder.fill(bx0, y0, bz0, bx1, y0, bz1, palette.porchPlank);

        // Underside timber support arch ribs
        for (let z = bz0; z <= bz1; z++) {
          for (let x = bx0; x <= bx1; x++) {
            if (x === bx0 || x === bx1 || z === bz0 || z === bz1) {
              builder.set(x, y0 - 1, z, palette.porchSlab, { type: "top" });
            }
          }
        }

        // Railings on open sides + covered roof if both sides open
        for (const { facing, dx, dz } of DIRS) {
          const n = allLookup.get(cellKey(porch.cx + dx, porch.cy, porch.cz + dz));
          if (n && (n.type === "building" || n.type === "porch")) {
            if (n.type === "building") {
              const isZ = dz !== 0;
              const edgeX = isZ ? x0 + 3 : facing === "west" ? x0 - 1 : x1 + 1;
              const edgeZ = isZ ? (facing === "north" ? z0 - 1 : z1 + 1) : z0 + 3;
              buildFramedDoor(builder, edgeX, y0 + 1, edgeZ, facing, palette, false);
            }
            continue;
          }
          const isZ = dz !== 0;
          const fixed = facing === "north" ? bz0 : facing === "south" ? bz1 : facing === "west" ? bx0 : bx1;
          const u0 = isZ ? bx0 : bz0;
          const u1 = isZ ? bx1 : bz1;
          for (let u = u0; u <= u1; u++) {
            const fx = isZ ? u : fixed;
            const fz = isZ ? fixed : u;
            builder.set(fx, y0 + 1, fz, palette.fence);
          }
        }
        builder.set(bx0, y0 + 2, bz0, "minecraft:lantern", { hanging: "false" });
        builder.set(bx1, y0 + 2, bz1, "minecraft:lantern", { hanging: "false" });
      }
    }

    // 4. Canopy cells (sloped timber awnings or striped market canopies)
    for (const canopy of analysis.canopies) {
      const x0 = canopy.cx * cellSizeXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = canopy.cz * cellSizeXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = canopy.cy * storyHeight;
      const roofY = y0 + storyHeight - 1;

      // Determine which side attaches to an adjacent building/porch so canopy slopes outward
      let attachFacing: Facing = "north";
      for (const { facing, dx, dz } of DIRS) {
        if (allLookup.has(cellKey(canopy.cx + dx, canopy.cy, canopy.cz + dz))) {
          attachFacing = facing;
          break;
        }
      }

      const slopeOut =
        attachFacing === "north"
          ? "south"
          : attachFacing === "south"
          ? "north"
          : attachFacing === "east"
          ? "west"
          : "east";

      // Corner posts down to ground/support
      const supportBase = canopy.cy === 0 ? 0 : y0;
      for (const [px, pz] of [
        [x0, z0],
        [x1, z0],
        [x0, z1],
        [x1, z1],
      ]) {
        for (let y = supportBase; y < roofY; y++) {
          builder.set(px, y, pz, y === 0 ? palette.plinth : palette.fence);
        }
      }

      if (palette.id === "keep") {
        // Striped wool market canopy
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) {
            const stripe = (attachFacing === "north" || attachFacing === "south" ? x : z) % 2 === 0;
            builder.set(x, roofY, z, stripe ? palette.awningA : palette.awningB);
          }
        }
      } else {
        // Sloped wooden awning
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) {
            const distFromWall =
              attachFacing === "north"
                ? z - z0
                : attachFacing === "south"
                ? z1 - z
                : attachFacing === "west"
                ? x - x0
                : x1 - x;
            const yOffset = distFromWall < 2 ? 0 : distFromWall < 4 ? -1 : -1;
            const mat = distFromWall < 2 ? palette.porchPlank : palette.roofStair;
            if (mat === palette.roofStair) {
              builder.set(x, roofY + yOffset, z, palette.roofStair, {
                facing: slopeOut === "north" ? "south" : slopeOut === "south" ? "north" : slopeOut === "east" ? "west" : "east",
                half: "bottom",
              });
            } else {
              builder.set(x, roofY + yOffset, z, palette.porchSlab, { type: "bottom" });
            }
          }
        }
      }

      // Warm hanging lantern & crate under canopy
      builder.set(x0 + 3, roofY - 2, z0 + 3, "minecraft:lantern", { hanging: "true" });
      if (canopy.cy === 0) {
        builder.set(x0 + 2, 0, z0 + 2, "minecraft:barrel");
      }
    }

    // 5. Exterior Stair cells
    for (const stair of analysis.stairs) {
      let facing: Facing = stair.facing ?? "north";
      if (!stair.facing) {
        for (const { facing: f, dx, dz } of DIRS) {
          if (allLookup.has(cellKey(stair.cx + dx, stair.cy + 1, stair.cz + dz))) {
            facing = f;
            break;
          }
        }
      }
      buildExteriorStaircase(
        builder,
        stair.cx,
        stair.cy,
        stair.cz,
        cellSizeXZ,
        storyHeight,
        facing,
        palette,
        true
      );
    }

    // Unused hash import silence
    void hashCoords;
  },
};

export function pickMedievalPalette(doc: TownDocument): StylePaletteVariant {
  return (
    MEDIEVAL_PALETTES.find((p) => p.id === doc.paletteId) ?? MEDIEVAL_PALETTES[0]
  );
}
