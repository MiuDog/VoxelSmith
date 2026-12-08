import { SeededRng } from "@/engine/rng";
import { Facing, StylePaletteVariant, VoxelGridBuilderLike } from "@/engine/core/types";
import { facingDelta, oppositeFacing } from "@/engine/voxelGridBuilder";

/**
 * Places a recessed window with wooden trapdoor shutters and optional flower pot sill.
 */
export function buildShutteredWindow(
  builder: VoxelGridBuilderLike,
  wx: number,
  wy: number,
  wz: number,
  outwardFacing: Facing,
  palette: StylePaletteVariant,
  tall: boolean,
  withFlowerPot: boolean
): void {
  const [ox, oz] = facingDelta(outwardFacing);
  // Tangent vector along wall
  const tx = oz !== 0 ? 1 : 0;
  const tz = ox !== 0 ? 1 : 0;

  builder.set(wx, wy, wz, palette.windowPane);
  if (tall) {
    builder.set(wx, wy + 1, wz, palette.windowPane);
  }

  // Open shutters on outside face left/right of window
  builder.set(wx - tx + ox, wy, wz - tz + oz, palette.trapdoor, {
    facing: outwardFacing,
    open: "true",
    half: "bottom",
  });
  builder.set(wx + tx + ox, wy, wz + tz + oz, palette.trapdoor, {
    facing: outwardFacing,
    open: "true",
    half: "bottom",
  });

  if (withFlowerPot) {
    // Sill trapdoor + potted poppy
    builder.set(wx + ox, wy - 1, wz + oz, palette.trapdoor, {
      facing: outwardFacing,
      open: "false",
      half: "top",
    });
    builder.set(wx + ox, wy, wz + oz, "minecraft:potted_poppy");
  }
}

/**
 * Places a 2-block-tall framed doorway with overhanging slab hood and warm lantern.
 */
export function buildFramedDoor(
  builder: VoxelGridBuilderLike,
  dx: number,
  dy: number,
  dz: number,
  outwardFacing: Facing,
  palette: StylePaletteVariant,
  withHood = true
): void {
  const [ox, oz] = facingDelta(outwardFacing);
  const inward = oppositeFacing(outwardFacing);

  builder.set(dx, dy, dz, palette.door, {
    facing: inward,
    half: "lower",
    hinge: "left",
    open: "false",
  });
  builder.set(dx, dy + 1, dz, palette.door, {
    facing: inward,
    half: "upper",
    hinge: "left",
    open: "false",
  });

  if (withHood) {
    builder.set(dx + ox, dy + 2, dz + oz, palette.porchSlab, { type: "top" });
    builder.set(dx + ox, dy + 1, dz + oz, "minecraft:lantern", { hanging: "true" });
  }
}

/**
 * Builds an exterior staircase climbing from `baseY` to `baseY + storyHeight`
 * inside a 7x7 macro-cell (cx, cy, cz), ascending toward `facing`.
 */
export function buildExteriorStaircase(
  builder: VoxelGridBuilderLike,
  cx: number,
  cy: number,
  cz: number,
  cellSizeXZ: number,
  storyHeight: number,
  facing: Facing,
  palette: StylePaletteVariant,
  withLandings = true
): void {
  const x0 = cx * cellSizeXZ;
  const z0 = cz * cellSizeXZ;
  const baseY = cy * storyHeight;
  const topY = baseY + storyHeight;

  // Center corridor 3 blocks wide inside the 7x7 cell (offsets 2..4)
  const mid = Math.floor(cellSizeXZ / 2); // 3

  // Map local (u = along climb 0..cellSizeXZ-1, v = -1..+1 across width) to world (x, z)
  const mapUV = (u: number, v: number): [number, number] => {
    switch (facing) {
      case "north": // climbs toward -Z (z0 + cellSizeXZ - 1 -> z0)
        return [x0 + mid + v, z0 + cellSizeXZ - 1 - u];
      case "south": // climbs toward +Z
        return [x0 + mid + v, z0 + u];
      case "east": // climbs toward +X
        return [x0 + u, z0 + mid + v];
      case "west": // climbs toward -X
        return [x0 + cellSizeXZ - 1 - u, z0 + mid + v];
    }
  };

  // Climb across u = 1..storyHeight (5 steps) + landing at u = storyHeight+1 (6)
  for (let step = 0; step < storyHeight; step++) {
    const u = 1 + step;
    const y = baseY + 1 + step;
    for (let v = -1; v <= 1; v++) {
      const [wx, wz] = mapUV(u, v);
      if (v === 0) {
        builder.set(wx, y, wz, palette.stairBlock, { facing, half: "bottom" });
        // Solid support stringer underneath
        for (let sy = baseY; sy < y; sy++) {
          builder.set(wx, sy, wz, sy === baseY ? palette.plinth : palette.porchPlank);
        }
      } else {
        // Side stringer + fence balustrade
        builder.set(wx, y - 1, wz, palette.porchPlank);
        builder.set(wx, y, wz, palette.fence);
        if (step === 0 && cy === 0) {
          builder.set(wx, baseY, wz, palette.plinth);
        }
      }
    }
  }

  if (withLandings) {
    // Upper landing connecting right into adjacent upper wall at u = 6 (and punching a doorway at u = 7)
    const uLand = cellSizeXZ - 1;
    for (let v = -1; v <= 1; v++) {
      const [wx, wz] = mapUV(uLand, v);
      builder.set(wx, topY, wz, palette.porchPlank);
      if (v !== 0) {
        builder.set(wx, topY + 1, wz, palette.fence);
      } else {
        // Lantern post on landing
        builder.set(wx, topY + 1, wz, "minecraft:air");
      }
    }

    // Punch entrance door into the adjacent upper building/porch cell (u = cellSizeXZ)
    const [dx, dz] = mapUV(cellSizeXZ, 0);
    // Only carve door if there is a wall there
    if (builder.has(dx, topY + 1, dz) || builder.has(dx, topY + 2, dz)) {
      builder.set(dx, topY, dz, palette.porchPlank);
      buildFramedDoor(builder, dx, topY + 1, dz, oppositeFacing(facing), palette, false);
    }
  }
}

/**
 * Scatters small architectural props (barrels, hay, lanterns, flower pots) safely on solid blocks.
 */
export function placeDeckProps(
  builder: VoxelGridBuilderLike,
  x: number,
  y: number,
  z: number,
  rng: SeededRng
): void {
  const roll = rng.next();
  if (roll < 0.35) {
    builder.set(x, y, z, "minecraft:barrel");
  } else if (roll < 0.65) {
    builder.set(x, y, z, "minecraft:potted_poppy");
  } else if (roll < 0.85) {
    builder.set(x, y, z, "minecraft:lantern", { hanging: "false" });
  } else {
    builder.set(x, y, z, "minecraft:decorated_pot");
  }
}
