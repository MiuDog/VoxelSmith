import { cellKey } from "@/engine/macro/macroGrid";
import { SeededRng } from "@/engine/rng";
import {
  Facing,
  MacroGridAnalysis,
  StylePack,
  StylePaletteVariant,
  TownDocument,
  VoxelGridBuilderLike,
} from "@/engine/types";
import { facingDelta } from "@/engine/voxelGridBuilder";
import {
  buildExteriorStaircase,
  buildFramedDoor,
  placeDeckProps,
} from "@/engine/solver/detailPrimitives";

export const DESERT_PALETTES: StylePaletteVariant[] = [
  {
    id: "sandstone-courtyard",
    name: "Sandstone Courtyard",
    description: "Stepped sandstone towers, crenellated parapets, mashrabiya lattice, and striped canopies.",
    plinth: "minecraft:cut_sandstone",
    plinthAlt: "minecraft:chiseled_sandstone",
    pillar: "minecraft:cut_sandstone",
    beam: "minecraft:chiseled_sandstone",
    wallGround: "minecraft:sandstone",
    wallUpper: "minecraft:smooth_sandstone",
    wallAccent: "minecraft:chiseled_sandstone",
    roofStair: "minecraft:sandstone_stairs",
    roofSlab: "minecraft:sandstone_slab",
    roofBlock: "minecraft:smooth_sandstone",
    porchPlank: "minecraft:oak_planks",
    porchSlab: "minecraft:oak_slab",
    fence: "minecraft:oak_fence",
    fenceGate: "minecraft:oak_fence_gate",
    trapdoor: "minecraft:spruce_trapdoor",
    door: "minecraft:dark_oak_door",
    stairBlock: "minecraft:sandstone_stairs",
    windowPane: "minecraft:brown_stained_glass_pane",
    awningA: "minecraft:red_wool",
    awningB: "minecraft:white_wool",
  },
  {
    id: "terracotta-oasis",
    name: "Terracotta Oasis",
    description: "Warm sandstone masonry accented with sun-baked terracotta trim and blue-white awnings.",
    plinth: "minecraft:cut_sandstone",
    plinthAlt: "minecraft:terracotta",
    pillar: "minecraft:smooth_sandstone",
    beam: "minecraft:terracotta",
    wallGround: "minecraft:sandstone",
    wallUpper: "minecraft:white_terracotta",
    wallAccent: "minecraft:chiseled_sandstone",
    roofStair: "minecraft:sandstone_stairs",
    roofSlab: "minecraft:sandstone_slab",
    roofBlock: "minecraft:smooth_sandstone",
    porchPlank: "minecraft:spruce_planks",
    porchSlab: "minecraft:spruce_slab",
    fence: "minecraft:spruce_fence",
    fenceGate: "minecraft:spruce_fence_gate",
    trapdoor: "minecraft:spruce_trapdoor",
    door: "minecraft:dark_oak_door",
    stairBlock: "minecraft:sandstone_stairs",
    windowPane: "minecraft:brown_stained_glass_pane",
    awningA: "minecraft:blue_wool",
    awningB: "minecraft:white_wool",
  },
  {
    id: "mudbrick-oasis",
    name: "Mudbrick & Mangrove",
    description: "1.19.4+ Mud Bricks and Mangrove timber trim with terracotta accents.",
    plinth: "minecraft:mud_bricks",
    plinthAlt: "minecraft:chiseled_sandstone",
    pillar: "minecraft:mangrove_log",
    beam: "minecraft:mud_bricks",
    wallGround: "minecraft:mud_bricks",
    wallUpper: "minecraft:smooth_sandstone",
    wallAccent: "minecraft:terracotta",
    roofStair: "minecraft:mud_brick_stairs",
    roofSlab: "minecraft:mud_brick_slab",
    roofBlock: "minecraft:mud_bricks",
    porchPlank: "minecraft:mangrove_planks",
    porchSlab: "minecraft:mangrove_slab",
    fence: "minecraft:mangrove_fence",
    fenceGate: "minecraft:oak_fence_gate",
    trapdoor: "minecraft:mangrove_trapdoor",
    door: "minecraft:mangrove_door",
    stairBlock: "minecraft:mud_brick_stairs",
    windowPane: "minecraft:brown_stained_glass_pane",
    awningA: "minecraft:orange_wool",
    awningB: "minecraft:white_wool",
  },
];

const DIRS: Array<{ facing: Facing; dx: number; dz: number }> = [
  { facing: "north", dx: 0, dz: -1 },
  { facing: "south", dx: 0, dz: 1 },
  { facing: "east", dx: 1, dz: 0 },
  { facing: "west", dx: -1, dz: 0 },
];

const STRIPE_PAIRS: Array<[string, string]> = [
  ["minecraft:red_wool", "minecraft:white_wool"],
  ["minecraft:blue_wool", "minecraft:white_wool"],
  ["minecraft:red_wool", "minecraft:yellow_wool"],
  ["minecraft:green_wool", "minecraft:white_wool"],
  ["minecraft:orange_wool", "minecraft:white_wool"],
];

export const desertStylePack: StylePack = {
  id: "desert",
  displayName: "Desert",
  tagline: "Sandstone towers, flat roof terraces, arches & striped awnings",
  description:
    "Layered sandstone masonry, crenellated parapets, wooden rooftop pergolas, recessed lattice windows, courtyards, and colorful striped canopies.",
  placeholderBlock: "minecraft:sandstone",
  defaultGridConfig: { cellSizeXZ: 7, storyHeight: 5 },
  palettes: DESERT_PALETTES,

  synthesizeMacroCells(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    palette: StylePaletteVariant,
    builder: VoxelGridBuilderLike
  ): void {
    const { cellSizeXZ, storyHeight } = doc.gridConfig;
    const { buildingLookup, allLookup, porchRoles } = analysis;

    // 1. Desert building cells: layered sandstone walls, stepped archways, lattice windows, corner buttresses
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

      if (cell.cy === 0) {
        builder.fill(x0, 0, z0, x1, 0, z1, palette.plinth);
      } else if (!hasBelow) {
        builder.fill(x0, y0, z0, x1, y0, z1, palette.wallGround);
      } else {
        builder.fill(x0 + 1, y0, z0 + 1, x1 - 1, y0, z1 - 1, palette.porchPlank);
      }

      if (hasAbove) {
        builder.fill(x0, y1, z0, x1, y1, z1, palette.wallUpper);
      }

      // Exposed walls
      for (const { facing, dx, dz } of DIRS) {
        if (buildingLookup.has(cellKey(cell.cx + dx, cell.cy, cell.cz + dz))) continue;

        const isZ = dz !== 0;
        const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
        const startU = (isZ ? x0 : z0) + 1;
        const endU = (isZ ? x1 : z1) - 1;
        const midU = Math.floor((startU + endU) / 2);

        for (let y = y0 + 1; y <= y1; y++) {
          for (let u = startU; u <= endU; u++) {
            const wx = isZ ? u : fixed;
            const wz = isZ ? fixed : u;
            const mat =
              y === y1
                ? palette.beam
                : y === y0 + 1
                ? palette.wallGround
                : cellRng.chance(0.22)
                ? palette.wallAccent
                : palette.wallUpper;
            builder.set(wx, y, wz, mat);
          }
        }

        const neighborAll = allLookup.get(cellKey(cell.cx + dx, cell.cy, cell.cz + dz));
        const midX = isZ ? midU : fixed;
        const midZ = isZ ? fixed : midU;
        const [ox, oz] = facingDelta(facing);

        if (
          (cell.cy === 0 && (!neighborAll || neighborAll.type === "porch") && cellRng.chance(0.6)) ||
          (cell.cy > 0 && neighborAll?.type === "porch")
        ) {
          // Stepped sandstone archway + recessed dark oak door
          buildFramedDoor(builder, midX, y0 + 1, midZ, facing, palette, false);
          builder.set(midX + ox, y0 + 3, midZ + oz, palette.roofSlab, { type: "top" });
          builder.set(midX + ox, y0 + 2, midZ + oz, "minecraft:lantern", { hanging: "true" });
        } else if (!neighborAll || neighborAll.type === "canopy") {
          // Narrow recessed window with mashrabiya trapdoor/fence screen
          builder.set(midX, y0 + 2, midZ, palette.windowPane);
          builder.set(midX, y0 + 3, midZ, palette.windowPane);
          builder.set(midX + ox, y0 + 3, midZ + oz, palette.trapdoor, {
            facing,
            open: "false",
            half: "top",
          });
          if (cellRng.chance(0.5)) {
            builder.set(midX + ox, y0 + 1, midZ + oz, "minecraft:decorated_pot");
          }
        }
      }

      // Corner sandstone pillars
      for (const [cxp, czp] of [
        [x0, z0],
        [x1, z0],
        [x0, z1],
        [x1, z1],
      ]) {
        for (let y = y0; y <= y1; y++) {
          builder.set(cxp, y, czp, palette.pillar);
        }
      }
    }

    // 2. Flat Desert Terraces with Crenellated Merlons + Optional Rooftop Pergola
    const topBuildings = analysis.buildings.filter(
      (b) => !buildingLookup.has(cellKey(b.cx, b.cy + 1, b.cz))
    );
    for (const top of topBuildings) {
      const rng = new SeededRng(top.variantSeed ^ doc.seed ^ 0x99a);
      const x0 = top.cx * cellSizeXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = top.cz * cellSizeXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const roofY = (top.cy + 1) * storyHeight;

      builder.fill(x0, roofY, z0, x1, roofY, z1, palette.roofBlock);

      // Crenellated sandstone merlons ONLY along exposed roof edges
      for (const { facing, dx, dz } of DIRS) {
        if (buildingLookup.has(cellKey(top.cx + dx, top.cy, top.cz + dz))) continue;
        const isZ = dz !== 0;
        const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
        const u0 = isZ ? x0 : z0;
        const u1 = isZ ? x1 : z1;
        for (let u = u0; u <= u1; u++) {
          const rx = isZ ? u : fixed;
          const rz = isZ ? fixed : u;
          const isCorner = u === u0 || u === u1;
          if (isCorner) {
            builder.set(rx, roofY + 1, rz, palette.plinth);
            builder.set(rx, roofY + 2, rz, palette.roofSlab, { type: "bottom" });
          } else if (u % 2 === 0) {
            builder.set(rx, roofY + 1, rz, palette.wallGround);
          } else {
            builder.set(rx, roofY + 1, rz, palette.roofSlab, { type: "bottom" });
          }
        }
      }

      // Rooftop wooden pergola trellis on select terraces
      if (rng.chance(0.55)) {
        for (const [px, pz] of [
          [x0 + 1, z0 + 1],
          [x1 - 1, z0 + 1],
          [x0 + 1, z1 - 1],
          [x1 - 1, z1 - 1],
        ]) {
          builder.set(px, roofY + 1, pz, palette.fence);
          builder.set(px, roofY + 2, pz, palette.fence);
        }
        for (let x = x0 + 1; x <= x1 - 1; x++) {
          builder.set(x, roofY + 3, z0 + 1, palette.porchSlab, { type: "bottom" });
          builder.set(x, roofY + 3, z0 + 3, palette.porchSlab, { type: "bottom" });
          builder.set(x, roofY + 3, z1 - 1, palette.porchSlab, { type: "bottom" });
        }
        builder.set(x0 + 2, roofY + 1, z0 + 2, "minecraft:decorated_pot");
        builder.set(x0 + 3, roofY + 2, z0 + 3, "minecraft:lantern", { hanging: "true" });
      }
    }

    // 3. Desert Porches, Courtyards, Balconies & Skybridges
    for (const porch of analysis.porches) {
      const pk = cellKey(porch.cx, porch.cy, porch.cz);
      const role = porchRoles.get(pk) ?? "ground_porch";
      const rng = new SeededRng(porch.variantSeed ^ doc.seed ^ 0x417);
      const x0 = porch.cx * cellSizeXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = porch.cz * cellSizeXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = porch.cy * storyHeight;
      const y1 = y0 + storyHeight - 1;

      if (role === "ground_porch") {
        builder.fill(x0, 0, z0, x1, 0, z1, palette.plinth);
        if (!allLookup.has(cellKey(porch.cx, 1, porch.cz))) {
          // Open shaded pergola / sandstone colonnade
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
          builder.fill(x0, y1, z0, x1, y1, z1, palette.porchSlab, { type: "top" });
        }
        placeDeckProps(builder, x0 + 1, 1, z0 + 1, rng);
        builder.set(x1 - 1, 1, z1 - 1, "minecraft:decorated_pot");
      } else if (role === "upper_balcony") {
        builder.fill(x0, y0, z0, x1, y0, z1, palette.roofBlock);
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
          const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
          for (let u = isZ ? x0 : z0; u <= (isZ ? x1 : z1); u++) {
            builder.set(isZ ? u : fixed, y0 + 1, isZ ? fixed : u, "minecraft:sandstone_wall");
          }
        }
        builder.set(x0 + 1, y0 + 1, z0 + 1, "minecraft:decorated_pot");
        builder.set(x1, y0 + 2, z1, "minecraft:lantern", { hanging: "false" });
      } else {
        // Desert sandstone & wood skybridge
        builder.fill(x0 + 1, y0, z0 + 1, x1 - 1, y0, z1 - 1, palette.roofBlock);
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
          const fixed = facing === "north" ? z0 + 1 : facing === "south" ? z1 - 1 : facing === "west" ? x0 + 1 : x1 - 1;
          for (let u = (isZ ? x0 : z0) + 1; u <= (isZ ? x1 : z1) - 1; u++) {
            builder.set(isZ ? u : fixed, y0 + 1, isZ ? fixed : u, palette.fence);
          }
        }
      }
    }

    // 4. Signature 2-Color Striped Wool Canopies
    for (const canopy of analysis.canopies) {
      const rng = new SeededRng(canopy.variantSeed ^ doc.seed ^ 0x77b);
      const x0 = canopy.cx * cellSizeXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = canopy.cz * cellSizeXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = canopy.cy * storyHeight;
      const roofY = y0 + storyHeight - 1;

      const [woolA, woolB] = rng.pick(STRIPE_PAIRS);
      let attachFacing: Facing = "north";
      for (const { facing, dx, dz } of DIRS) {
        if (allLookup.has(cellKey(canopy.cx + dx, canopy.cy, canopy.cz + dz))) {
          attachFacing = facing;
          break;
        }
      }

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
          const dropY = distFromWall >= 4 ? -1 : 0;
          const stripe = (attachFacing === "north" || attachFacing === "south" ? x : z) % 2 === 0;
          builder.set(x, roofY + dropY, z, stripe ? woolA : woolB);
        }
      }

      builder.set(x0 + 3, roofY - 1, z0 + 3, "minecraft:lantern", { hanging: "true" });
      if (canopy.cy === 0) {
        builder.set(x0 + 2, 0, z0 + 2, "minecraft:decorated_pot");
        builder.set(x1 - 2, 0, z0 + 2, "minecraft:barrel");
      }
    }

    // 5. Desert Exterior Sandstone Stairs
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
  },
};

export function pickDesertPalette(doc: TownDocument): StylePaletteVariant {
  return (
    DESERT_PALETTES.find((p) => p.id === doc.paletteId) ?? DESERT_PALETTES[0]
  );
}
