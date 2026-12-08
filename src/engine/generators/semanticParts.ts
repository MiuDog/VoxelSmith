/** Reusable semantic building parts: doors, windows, deck props, foundation skirts, staircases. */
import { cellKey, facingDelta, oppositeFacing } from "@/engine/core/grid";
import { SeededRng } from "@/engine/core/rng";
import { Facing } from "@/engine/core/types";
import { SemanticBlueprintBuilder } from "@/engine/generators/semanticBlueprintBuilder";

export function buildSemanticDoor(
  bp: SemanticBlueprintBuilder,
  dx: number,
  dy: number,
  dz: number,
  outwardFacing: Facing,
  withHood: boolean,
  cellId: string
): void {
  const [ox, oz] = facingDelta(outwardFacing);
  const inward = oppositeFacing(outwardFacing);

  bp.set(dx, dy, dz, "door", {
    facing: inward,
    half: "lower",
    hinge: "left",
    open: "false",
  }, undefined, cellId, outwardFacing);
  bp.set(dx, dy + 1, dz, "door", {
    facing: inward,
    half: "upper",
    hinge: "left",
    open: "false",
  }, undefined, cellId, outwardFacing);

  if (withHood) {
    bp.set(dx + ox, dy + 2, dz + oz, "floor_slab", { type: "top" }, undefined, cellId, outwardFacing);
    bp.set(dx + ox, dy + 1, dz + oz, "light", { hanging: "true" }, undefined, cellId, outwardFacing);
  }
}

export function buildSemanticWindow(
  bp: SemanticBlueprintBuilder,
  wx: number,
  wy: number,
  wz: number,
  outwardFacing: Facing,
  tall: boolean,
  withFlowerPot: boolean,
  cellId: string
): void {
  const [ox, oz] = facingDelta(outwardFacing);
  const tx = oz !== 0 ? 1 : 0;
  const tz = ox !== 0 ? 1 : 0;

  bp.set(wx, wy, wz, "window", undefined, undefined, cellId, outwardFacing);
  if (tall) {
    bp.set(wx, wy + 1, wz, "window", undefined, undefined, cellId, outwardFacing);
  }

  bp.set(wx - tx + ox, wy, wz - tz + oz, "shutter", {
    facing: outwardFacing,
    open: "true",
    half: "bottom",
  }, undefined, cellId, outwardFacing);
  bp.set(wx + tx + ox, wy, wz + tz + oz, "shutter", {
    facing: outwardFacing,
    open: "true",
    half: "bottom",
  }, undefined, cellId, outwardFacing);

  if (withFlowerPot) {
    bp.set(wx + ox, wy - 1, wz + oz, "shutter", {
      facing: outwardFacing,
      open: "false",
      half: "top",
    }, undefined, cellId, outwardFacing);
    bp.set(wx + ox, wy, wz + oz, "prop_flower", undefined, undefined, cellId, outwardFacing);
  }
}

export function placeSemanticDeckProps(
  bp: SemanticBlueprintBuilder,
  x: number,
  y: number,
  z: number,
  rng: SeededRng,
  cellId: string
): void {
  const roll = rng.next();
  if (roll < 0.35) {
    bp.set(x, y, z, "prop_barrel", undefined, undefined, cellId, "bottom");
  } else if (roll < 0.65) {
    bp.set(x, y, z, "prop_flower", undefined, undefined, cellId, "bottom");
  } else if (roll < 0.85) {
    bp.set(x, y, z, "light", { hanging: "false" }, undefined, cellId, "bottom");
  } else {
    bp.set(x, y, z, "prop_pot", undefined, undefined, cellId, "bottom");
  }
}

export function buildFoundationSkirt(
  bp: SemanticBlueprintBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  baseY: number,
  cellId: string
): void {
  if (baseY <= 0) return;
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const onPerimeter = x === x0 || x === x1 || z === z0 || z === z1;
      if (!onPerimeter) continue;
      for (let y = 0; y < baseY; y++) {
        bp.set(x, y, z, "foundation", undefined, undefined, cellId, "bottom");
      }
    }
  }
}

export function buildSemanticStaircase(
  bp: SemanticBlueprintBuilder,
  cx: number,
  cy: number,
  cz: number,
  baseY: number,
  cellSizeXZ: number,
  strideXZ: number,
  strideY: number,
  facing: Facing
): void {
  const x0 = cx * strideXZ;
  const z0 = cz * strideXZ;
  const stairBaseY = baseY + cy * strideY;
  const topY = stairBaseY + strideY;
  const mid = Math.floor(cellSizeXZ / 2);

  const mapUV = (u: number, v: number): [number, number] => {
    switch (facing) {
      case "north":
        return [x0 + mid + v, z0 + cellSizeXZ - 1 - u];
      case "south":
        return [x0 + mid + v, z0 + u];
      case "east":
        return [x0 + u, z0 + mid + v];
      case "west":
        return [x0 + cellSizeXZ - 1 - u, z0 + mid + v];
    }
  };

  const stairCellId = cellKey(cx, cy, cz);
  const stepCount = Math.min(strideY, cellSizeXZ - 1);
  for (let step = 0; step < stepCount; step++) {
    const u = 1 + step;
    const y = stairBaseY + 1 + step;
    for (let v = -1; v <= 1; v++) {
      const [wx, wz] = mapUV(u, v);
      if (v === 0) {
        bp.set(wx, y, wz, "stair", { facing, half: "bottom" }, undefined, stairCellId, "top");
        for (let sy = stairBaseY; sy < y; sy++) {
          bp.set(wx, sy, wz, sy === stairBaseY ? "foundation" : "floor", undefined, undefined, stairCellId, "top");
        }
        if (cy === 0 && baseY > 0) {
          for (let sy = 0; sy < baseY; sy++) {
            bp.set(wx, sy, wz, "foundation", undefined, undefined, stairCellId, "bottom");
          }
        }
      } else {
        bp.set(wx, y - 1, wz, "floor", undefined, undefined, stairCellId, "top");
        bp.set(wx, y, wz, "fence", undefined, undefined, stairCellId, "top");
        if (step === 0 && cy === 0) {
          bp.set(wx, stairBaseY, wz, "foundation", undefined, undefined, stairCellId, "bottom");
          if (baseY > 0) {
            for (let sy = 0; sy < baseY; sy++) {
              bp.set(wx, sy, wz, "foundation", undefined, undefined, stairCellId, "bottom");
            }
          }
        }
      }
    }
  }

  const uLand = cellSizeXZ - 1;
  for (let v = -1; v <= 1; v++) {
    const [wx, wz] = mapUV(uLand, v);
    bp.set(wx, topY, wz, "floor", undefined, undefined, stairCellId, "top");
    if (v !== 0) {
      bp.set(wx, topY + 1, wz, "fence", undefined, undefined, stairCellId, "top");
    } else {
      bp.remove(wx, topY + 1, wz);
    }
  }

  const [dx, dz] = mapUV(uLand, 0);
  if (bp.has(dx, topY + 1, dz) || bp.has(dx, topY + 2, dz)) {
    bp.set(dx, topY, dz, "floor", undefined, undefined, stairCellId, "top");
    buildSemanticDoor(bp, dx, topY + 1, dz, oppositeFacing(facing), false, stairCellId);
  }
}
