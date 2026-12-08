import { cellKey } from "@/engine/macro/macroGrid";
import { SeededRng } from "@/engine/rng";
import { getStructureDefinition, listStructures } from "@/engine/structures/structureRegistry";
import {
  ArchitectureBlueprint,
  Facing,
  MacroCell,
  MacroGridAnalysis,
  RoofStyle,
  SemanticFace,
  SemanticRole,
  SemanticVoxel,
  StructureCatalogItem,
  StructureGenerator,
  TownDocument,
} from "@/engine/types";
import { facingDelta, oppositeFacing } from "@/engine/voxelGridBuilder";
import {
  EXTENDED_STRUCTURE_TYPES,
  synthesizeExtendedStructure,
} from "./extendedStructures";
import {
  getGridStrides,
  isFaceErased,
  resolvePairwiseFace,
} from "./faceResolver";
import { synthesizeEmergentAirDecor } from "./emergentAirDecor";
import {
  getEffectiveStyleId,
  getStyleArchitectureProfile,
} from "./styleAdaptation";
import {
  synthesizeWorldHeritageStructure,
  WORLD_HERITAGE_STRUCTURE_TYPES,
} from "./worldHeritageStructures";

export const STRUCTURE_CATALOG: StructureCatalogItem[] = listStructures().map((s) => ({
  id: s.id,
  label: s.label,
  description: s.description,
  category: s.category,
}));

const DIRS: Array<{ facing: Facing; dx: number; dz: number }> = [
  { facing: "north", dx: 0, dz: -1 },
  { facing: "south", dx: 0, dz: 1 },
  { facing: "east", dx: 1, dz: 0 },
  { facing: "west", dx: -1, dz: 0 },
];

class SemanticBlueprintBuilder {
  private voxels = new Map<string, SemanticVoxel>();

  set(
    x: number,
    y: number,
    z: number,
    role: SemanticRole,
    props?: Record<string, string>,
    variant?: number,
    cellId?: string,
    face?: SemanticFace
  ): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (iy < 0) return;
    this.voxels.set(`${ix},${iy},${iz}`, {
      x: ix,
      y: iy,
      z: iz,
      role,
      props: props ? { ...props } : undefined,
      variant,
      cellKey: cellId,
      face,
    });
  }

  fill(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    role: SemanticRole,
    props?: Record<string, string>,
    variant?: number,
    cellId?: string,
    face?: SemanticFace
  ): void {
    const minX = Math.min(Math.round(x0), Math.round(x1));
    const maxX = Math.max(Math.round(x0), Math.round(x1));
    const minY = Math.max(0, Math.min(Math.round(y0), Math.round(y1)));
    const maxY = Math.max(Math.round(y0), Math.round(y1));
    const minZ = Math.min(Math.round(z0), Math.round(z1));
    const maxZ = Math.max(Math.round(z0), Math.round(z1));

    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          this.set(x, y, z, role, props, variant, cellId, face);
        }
      }
    }
  }

  has(x: number, y: number, z: number): boolean {
    return this.voxels.has(`${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
  }

  remove(x: number, y: number, z: number): void {
    this.voxels.delete(`${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
  }

  toBlueprint(cellBaseY: Record<string, number>): ArchitectureBlueprint {
    return {
      voxels: Array.from(this.voxels.values()),
      cellBaseY,
    };
  }
}

function buildSemanticDoor(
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

function buildSemanticWindow(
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

function placeSemanticDeckProps(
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

function buildFoundationSkirt(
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

function buildSemanticStaircase(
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

interface WingRect {
  minCx: number;
  maxCx: number;
  minCz: number;
  maxCz: number;
  cy: number;
  axis: "x" | "z";
}

function buildSemanticRoofs(
  topCells: MacroCell[],
  buildingLookup: Map<string, MacroCell>,
  getColumnBaseY: (cx: number, cz: number) => number,
  cellSizeXZ: number,
  strideXZ: number,
  strideY: number,
  roofStyle: RoofStyle,
  doc: TownDocument,
  bp: SemanticBlueprintBuilder,
  rng: SeededRng
): void {
  if (topCells.length === 0) return;

  // Group by (cy, baseY) so buildings at different terrain elevations get independent roofs
  const byLevel = new Map<string, { cy: number; baseY: number; cells: MacroCell[] }>();
  for (const c of topCells) {
    const baseY = getColumnBaseY(c.cx, c.cz);
    const lk = `${c.cy}:${baseY}`;
    const entry = byLevel.get(lk) ?? { cy: c.cy, baseY, cells: [] };
    entry.cells.push(c);
    byLevel.set(lk, entry);
  }

  for (const { cy, baseY, cells: levelCells } of byLevel.values()) {
    const levelSet = new Set(levelCells.map((c) => `${c.cx},${c.cz}`));
    const visited = new Set<string>();

    for (const start of levelCells) {
      const sk = `${start.cx},${start.cz}`;
      if (visited.has(sk)) continue;

      const comp: MacroCell[] = [];
      const q: MacroCell[] = [start];
      visited.add(sk);
      while (q.length > 0) {
        const cur = q.shift()!;
        comp.push(cur);
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nk = `${cur.cx + dx},${cur.cz + dz}`;
          if (!visited.has(nk) && levelSet.has(nk)) {
            visited.add(nk);
            q.push(buildingLookup.get(cellKey(cur.cx + dx, cy, cur.cz + dz))!);
          }
        }
      }

      let minCx = Infinity;
      let maxCx = -Infinity;
      let minCz = Infinity;
      let maxCz = -Infinity;
      for (const c of comp) {
        if (c.cx < minCx) minCx = c.cx;
        if (c.cx > maxCx) maxCx = c.cx;
        if (c.cz < minCz) minCz = c.cz;
        if (c.cz > maxCz) maxCz = c.cz;
      }

      const spanX = maxCx - minCx + 1;
      const spanZ = maxCz - minCz + 1;
      const primaryAxis: "x" | "z" = spanX >= spanZ ? "x" : "z";

      const wings: WingRect[] = [];
      const compSet = new Set(comp.map((c) => `${c.cx},${c.cz}`));
      const used = new Set<string>();

      for (const cell of comp) {
        const k = `${cell.cx},${cell.cz}`;
        if (used.has(k)) continue;

        let rx0 = cell.cx;
        let rx1 = cell.cx;
        while (compSet.has(`${rx0 - 1},${cell.cz}`)) rx0--;
        while (compSet.has(`${rx1 + 1},${cell.cz}`)) rx1++;

        let rz0 = cell.cz;
        let rz1 = cell.cz;
        while (compSet.has(`${cell.cx},${rz0 - 1}`)) rz0--;
        while (compSet.has(`${cell.cx},${rz1 + 1}`)) rz1++;

        const lenX = rx1 - rx0 + 1;
        const lenZ = rz1 - rz0 + 1;

        if (lenX > lenZ || (lenX === lenZ && primaryAxis === "x")) {
          for (let x = rx0; x <= rx1; x++) used.add(`${x},${cell.cz}`);
          wings.push({
            minCx: rx0,
            maxCx: rx1,
            minCz: cell.cz,
            maxCz: cell.cz,
            cy,
            axis: "x",
          });
        } else {
          for (let z = rz0; z <= rz1; z++) used.add(`${cell.cx},${z}`);
          wings.push({
            minCx: cell.cx,
            maxCx: cell.cx,
            minCz: rz0,
            maxCz: rz1,
            cy,
            axis: "z",
          });
        }
      }

      const roofBaseY = baseY + (cy + 1) * strideY;
      const halfSpan = Math.floor(cellSizeXZ / 2);

      interface RoofSample {
        y: number;
        role: SemanticRole;
        props?: Record<string, string>;
      }
      const roofMap = new Map<string, { x: number; z: number; sample: RoofSample }>();

      const putRoof = (
        x: number,
        y: number,
        z: number,
        role: SemanticRole,
        props?: Record<string, string>
      ) => {
        const k = `${x},${y},${z}`;
        const existing = roofMap.get(k);
        if (
          !existing ||
          role === "roof_slope" ||
          role === "roof_trim" ||
          role === "roof_slab"
        ) {
          roofMap.set(k, { x, z, sample: { y, role, props } });
        }
      };

      for (const wing of wings) {
        const wx0 = wing.minCx * strideXZ;
        const wx1 = wing.maxCx * strideXZ + cellSizeXZ - 1;
        const wz0 = wing.minCz * strideXZ;
        const wz1 = wing.maxCz * strideXZ + cellSizeXZ - 1;

        const wingAnchorKey = cellKey(wing.minCx, cy, wing.minCz);
        const wingProfile = getStyleArchitectureProfile(
          getEffectiveStyleId(doc, wingAnchorKey)
        );
        const effectiveRoof =
          roofStyle === "auto" ? wingProfile.defaultRoof : roofStyle;

        if (effectiveRoof === "flat_parapet") {
          for (let z = wz0; z <= wz1; z++) {
            for (let x = wx0; x <= wx1; x++) {
              putRoof(x, roofBaseY, z, "roof_block");
              const onEdge = x === wx0 || x === wx1 || z === wz0 || z === wz1;
              if (onEdge && (x + z) % 2 === 0) {
                putRoof(x, roofBaseY + 1, z, "foundation");
              }
            }
          }
          continue;
        }

        if (effectiveRoof === "east_asian_upturned") {
          // Sweeping East Asian eaves with overhanging skirt + upturned 4 corners + ridge finial
          const maxDist = Math.min(Math.floor((wx1 - wx0) / 2), Math.floor((wz1 - wz0) / 2));
          for (let z = wz0 - 1; z <= wz1 + 1; z++) {
            for (let x = wx0 - 1; x <= wx1 + 1; x++) {
              const onOuter = x === wx0 - 1 || x === wx1 + 1 || z === wz0 - 1 || z === wz1 + 1;
              if (!onOuter) continue;
              const isCorner =
                (x === wx0 - 1 || x === wx1 + 1) && (z === wz0 - 1 || z === wz1 + 1);
              putRoof(
                x,
                isCorner ? roofBaseY + 1 : roofBaseY,
                z,
                "roof_slab",
                { type: "bottom" }
              );
            }
          }
          for (let step = 0; step <= Math.min(3, maxDist); step++) {
            const y = roofBaseY + 1 + step;
            const xMin = wx0 + step;
            const xMax = wx1 - step;
            const zMin = wz0 + step;
            const zMax = wz1 - step;
            if (xMin > xMax || zMin > zMax) break;
            for (let z = zMin; z <= zMax; z++) {
              for (let x = xMin; x <= xMax; x++) {
                const onEdge = x === xMin || x === xMax || z === zMin || z === zMax;
                if (onEdge || step === Math.min(3, maxDist)) {
                  putRoof(x, y, z, "roof_block");
                }
              }
            }
          }
          const midX = Math.floor((wx0 + wx1) / 2);
          const midZ = Math.floor((wz0 + wz1) / 2);
          putRoof(midX, roofBaseY + Math.min(3, maxDist) + 2, midZ, "roof_trim");
          continue;
        }

        if (effectiveRoof === "dome") {
          // Baroque / Moorish drum cornice + stepped dome + central lantern finial
          for (let z = wz0; z <= wz1; z++) {
            for (let x = wx0; x <= wx1; x++) {
              const onEdge = x === wx0 || x === wx1 || z === wz0 || z === wz1;
              putRoof(x, roofBaseY, z, onEdge ? "beam" : "roof_block");
            }
          }
          const maxR = Math.min(3, Math.floor(Math.min(wx1 - wx0, wz1 - wz0) / 2));
          for (let step = 1; step <= maxR; step++) {
            const y = roofBaseY + step;
            for (let z = wz0 + step; z <= wz1 - step; z++) {
              for (let x = wx0 + step; x <= wx1 - step; x++) {
                putRoof(x, y, z, "roof_block");
              }
            }
          }
          const midX = Math.floor((wx0 + wx1) / 2);
          const midZ = Math.floor((wz0 + wz1) / 2);
          putRoof(midX, roofBaseY + maxR + 1, midZ, "light", { hanging: "false" });
          putRoof(midX, roofBaseY + maxR + 2, midZ, "roof_trim");
          continue;
        }

        if (effectiveRoof === "hipped" || effectiveRoof === "spire") {
          const centerX = (wx0 + wx1) / 2;
          const centerZ = (wz0 + wz1) / 2;
          const maxDist = Math.max(wx1 - wx0, wz1 - wz0) / 2 + 1;
          const stepMul = effectiveRoof === "spire" ? 2 : 1;
          for (let step = 0; step <= Math.ceil(maxDist); step++) {
            const y = roofBaseY + step * stepMul;
            const xMin = wx0 - 1 + step;
            const xMax = wx1 + 1 - step;
            const zMin = wz0 - 1 + step;
            const zMax = wz1 + 1 - step;
            if (xMin > xMax || zMin > zMax) break;
            for (let z = zMin; z <= zMax; z++) {
              for (let x = xMin; x <= xMax; x++) {
                const onEdge = x === xMin || x === xMax || z === zMin || z === zMax;
                if (!onEdge) continue;
                if (xMin === xMax && zMin === zMax) {
                  putRoof(x, y, z, "roof_slab", { type: "bottom" });
                  if (effectiveRoof === "spire") {
                    putRoof(x, y + 1, z, "fence");
                    putRoof(x, y + 2, z, "roof_chimney_cap");
                  }
                } else {
                  const dx = x - centerX;
                  const dz = z - centerZ;
                  const facing: Facing =
                    Math.abs(dx) >= Math.abs(dz)
                      ? dx < 0
                        ? "east"
                        : "west"
                      : dz < 0
                      ? "south"
                      : "north";
                  putRoof(x, y, z, "roof_slope", { facing, half: "bottom" });
                  if (effectiveRoof === "spire" && step < Math.ceil(maxDist) - 1) {
                    putRoof(x, y + 1, z, "roof_block");
                  }
                }
              }
            }
          }
          continue;
        }

        if (wing.axis === "x") {
          const midZ = Math.floor((wz0 + wz1) / 2);
          const hasEastWing = comp.some((c) => c.cx === wing.maxCx + 1 && c.cz === wing.minCz);
          const hasWestWing = comp.some((c) => c.cx === wing.minCx - 1 && c.cz === wing.minCz);
          const xStart = hasWestWing ? wx0 : wx0 - 1;
          const xEnd = hasEastWing ? wx1 : wx1 + 1;

          const eaveOffset = halfSpan + 1;
          for (let offset = eaveOffset; offset >= 0; offset--) {
            const y = roofBaseY + (eaveOffset - offset);
            const zNorth = midZ - offset;
            const zSouth = midZ + offset;

            for (let x = xStart; x <= xEnd; x++) {
              if (offset === 0) {
                putRoof(x, y - 1, midZ, "roof_block");
                putRoof(x, y, midZ, "roof_slab", { type: "bottom" });
              } else {
                const isGableEnd = (!hasWestWing && x === wx0) || (!hasEastWing && x === wx1);
                const isOverhang = (!hasWestWing && x === wx0 - 1) || (!hasEastWing && x === wx1 + 1);
                const stairRole: SemanticRole =
                  isOverhang || isGableEnd ? "roof_trim" : "roof_slope";
                putRoof(x, y, zNorth, stairRole, { facing: "south", half: "bottom" });
                putRoof(x, y, zSouth, stairRole, { facing: "north", half: "bottom" });

                if (offset > 1 && !isOverhang) {
                  putRoof(x, y - 1, zNorth + 1, "roof_block");
                  putRoof(x, y - 1, zSouth - 1, "roof_block");
                }
              }
            }
          }

          const gableEnds: number[] = [];
          if (!hasWestWing) gableEnds.push(wx0);
          if (!hasEastWing) gableEnds.push(wx1);

          for (const gx of gableEnds) {
            for (let offset = halfSpan - 1; offset >= 0; offset--) {
              const topY = roofBaseY + (eaveOffset - offset) - 1;
              for (let y = roofBaseY; y <= topY; y++) {
                for (let z = midZ - offset; z <= midZ + offset; z++) {
                  const isCenterBeam = z === midZ || y === roofBaseY;
                  bp.set(gx, y, z, isCenterBeam ? "pillar" : "wall_upper");
                }
              }
            }
            if (effectiveRoof === "stepped_gable") {
              for (let offset = halfSpan; offset >= 0; offset--) {
                const py = roofBaseY + (eaveOffset - offset) + 1;
                bp.set(gx, py, midZ - offset, "foundation");
                bp.set(gx, py, midZ + offset, "foundation");
              }
            }
            bp.set(gx, roofBaseY + 1, midZ, "window");
            bp.set(gx, roofBaseY + 2, midZ, "window");
          }

          if (cy >= 1 && spanX >= 1 && rng.chance(0.75)) {
            const dormX = Math.floor((wx0 + wx1) / 2);
            const dormSide = rng.chance(0.5) ? -1 : 1;
            const dormZ = midZ + dormSide * 2;
            const dormY = roofBaseY + 2;
            bp.set(dormX - 1, dormY, dormZ, "pillar");
            bp.set(dormX + 1, dormY, dormZ, "pillar");
            bp.set(dormX, dormY, dormZ, "window");
            bp.set(dormX - 1, dormY + 1, dormZ, "roof_slab", { type: "bottom" });
            bp.set(dormX, dormY + 1, dormZ, "roof_block");
            bp.set(dormX + 1, dormY + 1, dormZ, "roof_slab", { type: "bottom" });
          }
        } else {
          const midX = Math.floor((wx0 + wx1) / 2);
          const hasSouthWing = comp.some((c) => c.cz === wing.maxCz + 1 && c.cx === wing.minCx);
          const hasNorthWing = comp.some((c) => c.cz === wing.minCz - 1 && c.cx === wing.minCx);
          const zStart = hasNorthWing ? wz0 : wz0 - 1;
          const zEnd = hasSouthWing ? wz1 : wz1 + 1;

          const eaveOffset = halfSpan + 1;
          for (let offset = eaveOffset; offset >= 0; offset--) {
            const y = roofBaseY + (eaveOffset - offset);
            const xWest = midX - offset;
            const xEast = midX + offset;

            for (let z = zStart; z <= zEnd; z++) {
              if (offset === 0) {
                putRoof(midX, y - 1, z, "roof_block");
                putRoof(midX, y, z, "roof_slab", { type: "bottom" });
              } else {
                const isGableEnd = (!hasNorthWing && z === wz0) || (!hasSouthWing && z === wz1);
                const isOverhang = (!hasNorthWing && z === wz0 - 1) || (!hasSouthWing && z === wz1 + 1);
                const stairRole: SemanticRole =
                  isOverhang || isGableEnd ? "roof_trim" : "roof_slope";
                putRoof(xWest, y, z, stairRole, { facing: "east", half: "bottom" });
                putRoof(xEast, y, z, stairRole, { facing: "west", half: "bottom" });

                if (offset > 1 && !isOverhang) {
                  putRoof(xWest + 1, y - 1, z, "roof_block");
                  putRoof(xEast - 1, y - 1, z, "roof_block");
                }
              }
            }
          }

          const gableEnds: number[] = [];
          if (!hasNorthWing) gableEnds.push(wz0);
          if (!hasSouthWing) gableEnds.push(wz1);

          for (const gz of gableEnds) {
            for (let offset = halfSpan - 1; offset >= 0; offset--) {
              const topY = roofBaseY + (eaveOffset - offset) - 1;
              for (let y = roofBaseY; y <= topY; y++) {
                for (let x = midX - offset; x <= midX + offset; x++) {
                  const isCenterBeam = x === midX || y === roofBaseY;
                  bp.set(x, y, gz, isCenterBeam ? "pillar" : "wall_upper");
                }
              }
            }
            if (effectiveRoof === "stepped_gable") {
              for (let offset = halfSpan; offset >= 0; offset--) {
                const py = roofBaseY + (eaveOffset - offset) + 1;
                bp.set(midX - offset, py, gz, "foundation");
                bp.set(midX + offset, py, gz, "foundation");
              }
            }
            bp.set(midX, roofBaseY + 1, gz, "window");
            bp.set(midX, roofBaseY + 2, gz, "window");
          }
        }
      }

      const roofOwnerKey = (wx: number, wz: number): string => {
        let rcx = Math.floor(wx / strideXZ);
        let rcz = Math.floor(wz / strideXZ);
        if (!compSet.has(`${rcx},${rcz}`)) {
          rcx = Math.max(minCx, Math.min(maxCx, rcx));
          rcz = Math.max(minCz, Math.min(maxCz, rcz));
        }
        return cellKey(rcx, cy, rcz);
      };

      for (const [k, item] of roofMap.entries()) {
        const [, yStr] = k.split(",");
        const y = Number(yStr);
        bp.set(
          item.x,
          y,
          item.z,
          item.sample.role,
          item.sample.props,
          undefined,
          roofOwnerKey(item.x, item.z),
          "top"
        );
      }

      if (wings.length > 0 && rng.chance(0.85)) {
        const w = wings[0];
        const chX = w.minCx * strideXZ + 2;
        const chZ = w.minCz * strideXZ + 2;
        const chOwner = cellKey(w.minCx, cy, w.minCz);
        for (let y = roofBaseY; y <= roofBaseY + halfSpan + 3; y++) {
          bp.set(chX, y, chZ, "roof_chimney", undefined, undefined, chOwner, "top");
        }
        bp.set(chX, roofBaseY + halfSpan + 4, chZ, "roof_chimney_cap", undefined, undefined, chOwner, "top");
      }
    }
  }
}

export const defaultStructureGenerator: StructureGenerator = {
  id: "voxelsmith-structure-v1",
  generate(
    doc: TownDocument,
    analysis: MacroGridAnalysis,
    getGroundY: (cx: number, cz: number) => number
  ): ArchitectureBlueprint {
    const bp = new SemanticBlueprintBuilder();
    const { cellSizeXZ, storyHeight, strideXZ, strideY } = getGridStrides(doc.gridConfig);
    const rng = new SeededRng(doc.seed ^ 0x51a9d3);
    const { buildingLookup, porchLookup, allLookup, porchRoles } = analysis;

    const cellBaseY: Record<string, number> = {};
    const getColumnBaseY = (cx: number, cz: number): number => {
      const colKey = `${cx},${cz}`;
      if (colKey in cellBaseY) return cellBaseY[colKey];
      const y = getGroundY(cx, cz);
      cellBaseY[colKey] = y;
      return y;
    };

    // 1. Building cells (7x7x7 overlapping stride-6 with 6-face pairwise resolution)
    for (const cell of analysis.buildings) {
      const cellRng = new SeededRng(cell.variantSeed ^ doc.seed);
      const cid = cellKey(cell.cx, cell.cy, cell.cz);
      const baseY = getColumnBaseY(cell.cx, cell.cz);
      const x0 = cell.cx * strideXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = cell.cz * strideXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = baseY + cell.cy * strideY;
      const y1 = y0 + storyHeight - 1;

      const aboveNeighbor = allLookup.get(cellKey(cell.cx, cell.cy + 1, cell.cz));
      const belowNeighbor = allLookup.get(cellKey(cell.cx, cell.cy - 1, cell.cz));

      // Bottom face
      if (!isFaceErased(cell, belowNeighbor, "bottom")) {
        const bottomKind = resolvePairwiseFace(
          cell.type,
          belowNeighbor?.type ?? "air",
          "bottom",
          cell.cy
        );
        if (bottomKind === "foundation_floor") {
          buildFoundationSkirt(bp, x0, z0, x1, z1, baseY, cid);
          bp.fill(x0, y0, z0, x1, y0, z1, "foundation", undefined, undefined, cid, "bottom");
        } else if (bottomKind === "floor_slab") {
          bp.fill(x0 + 1, y0, z0 + 1, x1 - 1, y0, z1 - 1, "floor", undefined, undefined, cid, "bottom");
        }
      }

      // Top ceiling face (when another building stacks above)
      if (!isFaceErased(cell, aboveNeighbor, "top")) {
        const topKind = resolvePairwiseFace(
          cell.type,
          aboveNeighbor?.type ?? "air",
          "top",
          cell.cy
        );
        if (topKind === "ceiling_slab") {
          bp.fill(x0, y1, z0, x1, y1, z1, "floor", undefined, undefined, cid, "top");
        }
      }

      // 4 Horizontal cardinal faces (pairwise resolved)
      for (const { facing, dx, dz } of DIRS) {
        const neighbor = allLookup.get(cellKey(cell.cx + dx, cell.cy, cell.cz + dz));
        if (isFaceErased(cell, neighbor, facing)) continue;
        const faceKind = resolvePairwiseFace(
          cell.type,
          neighbor?.type ?? "air",
          facing,
          cell.cy
        );
        if (faceKind === "none" || faceKind === "open_passage") continue;

        const isZWall = dz !== 0;
        const fixedCoord =
          facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
        const startU = (isZWall ? x0 : z0) + 1;
        const endU = (isZWall ? x1 : z1) - 1;
        const midU = Math.floor((startU + endU) / 2);

        for (let y = y0 + 1; y <= y1; y++) {
          for (let u = startU; u <= endU; u++) {
            const wx = isZWall ? u : fixedCoord;
            const wz = isZWall ? fixedCoord : u;

            let role: SemanticRole;
            if (y === y1) {
              role = "beam";
            } else if (cell.cy === 0 && y === y0 + 1) {
              role = cellRng.chance(0.25) ? "foundation_alt" : "wall_ground";
            } else {
              role = cellRng.chance(0.2) ? "wall_accent" : "wall_upper";
            }
            bp.set(wx, y, wz, role, undefined, undefined, cid, facing);
          }
        }

        const midX = isZWall ? midU : fixedCoord;
        const midZ = isZWall ? fixedCoord : midU;

        if (faceKind === "doorway" || (cell.cy === 0 && faceKind === "exterior_wall")) {
          const shouldDoor =
            faceKind === "doorway" || (cell.cy === 0 && cellRng.chance(0.55));
          if (shouldDoor) {
            buildSemanticDoor(bp, midX, y0 + 1, midZ, facing, faceKind !== "doorway", cid);
          } else {
            buildSemanticWindow(bp, midX, y0 + 2, midZ, facing, true, cellRng.chance(0.6), cid);
          }
        } else {
          buildSemanticWindow(
            bp,
            midX,
            y0 + 2,
            midZ,
            facing,
            cell.cy > 0 || cellRng.chance(0.65),
            cellRng.chance(0.65),
            cid
          );
        }
      }

      // 4 shared corner pillars (stride 6 -> shared seamlessly between adjacent blocks)
      const corners: Array<[number, number]> = [
        [x0, z0],
        [x1, z0],
        [x0, z1],
        [x1, z1],
      ];
      for (const [cxp, czp] of corners) {
        for (let y = y0; y <= y1; y++) {
          const isGroundBase = cell.cy === 0 && y === y0;
          bp.set(cxp, y, czp, isGroundBase ? "foundation" : "pillar", undefined, undefined, cid);
        }
        // Elevated stilt auto-support when building has empty space below (Short #1)
        if (cell.cy > 0 && !belowNeighbor) {
          for (let sy = 0; sy < y0; sy++) {
            bp.set(cxp, sy, czp, sy === 0 ? "foundation" : "pillar", undefined, undefined, cid, "bottom");
          }
        }
        if (cell.cy === 0 && cellRng.chance(0.45)) {
          const ox = cxp === x0 ? -1 : 1;
          const oz = czp === z0 ? -1 : 1;
          const fFace: Facing = cxp === x0 ? "west" : "east";
          if (
            !allLookup.has(cellKey(cell.cx + ox, 0, cell.cz)) &&
            !allLookup.has(cellKey(cell.cx, 0, cell.cz + oz))
          ) {
            bp.set(cxp + ox, baseY, czp, "foliage", undefined, undefined, cid, fFace);
            if (cellRng.chance(0.5)) {
              bp.set(cxp + ox, baseY + 1, czp, "foliage", undefined, undefined, cid, fFace);
            }
          }
        }
      }
      if (cell.cy > 0 && !belowNeighbor) {
        // Horizontal cross-braces under elevated stilt house
        for (let x = x0 + 1; x < x1; x++) {
          bp.set(x, y0 - 1, z0, "beam", undefined, undefined, cid, "bottom");
          bp.set(x, y0 - 1, z1, "beam", undefined, undefined, cid, "bottom");
        }
        for (let z = z0 + 1; z < z1; z++) {
          bp.set(x0, y0 - 1, z, "beam", undefined, undefined, cid, "bottom");
          bp.set(x1, y0 - 1, z, "beam", undefined, undefined, cid, "bottom");
        }
      }
    }

    // 2. Top-most building cells get merged pitched roofs (unless top face was erased)
    const topBuildings = analysis.buildings.filter(
      (b) =>
        !buildingLookup.has(cellKey(b.cx, b.cy + 1, b.cz)) &&
        !isFaceErased(b, allLookup.get(cellKey(b.cx, b.cy + 1, b.cz)), "top")
    );
    buildSemanticRoofs(
      topBuildings,
      buildingLookup,
      getColumnBaseY,
      cellSizeXZ,
      strideXZ,
      strideY,
      doc.roofStyle ?? "auto",
      doc,
      bp,
      rng
    );

    // 3. Porch cells: ground_porch, upper_balcony, or skybridge
    for (const porch of analysis.porches) {
      const pk = cellKey(porch.cx, porch.cy, porch.cz);
      const role = porchRoles.get(pk) ?? "ground_porch";
      const porchRng = new SeededRng(porch.variantSeed ^ doc.seed ^ 0x223);
      const baseY = getColumnBaseY(porch.cx, porch.cz);
      const x0 = porch.cx * strideXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = porch.cz * strideXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = baseY + porch.cy * strideY;
      const y1 = y0 + strideY - 1;

      if (role === "ground_porch") {
        buildFoundationSkirt(bp, x0, z0, x1, z1, baseY, pk);
        if (!isFaceErased(porch, undefined, "bottom")) {
          bp.fill(x0, baseY, z0, x1, baseY, z1, "floor", undefined, undefined, pk, "bottom");
        }
        const hasUpperPorch = porchLookup.has(cellKey(porch.cx, 1, porch.cz));
        if (!hasUpperPorch && !isFaceErased(porch, undefined, "top")) {
          bp.fill(x0, y1, z0, x1, y1, z1, "floor_slab", { type: "top" }, undefined, pk, "top");
          bp.fill(x0 + 1, y1, z0 + 1, x1 - 1, y1, z1 - 1, "floor", undefined, undefined, pk, "top");
        }

        for (const [px, pz] of [
          [x0, z0],
          [x1, z0],
          [x0, z1],
          [x1, z1],
        ]) {
          for (let y = baseY + 1; y <= y1; y++) {
            bp.set(px, y, pz, "pillar", undefined, undefined, pk);
          }
        }

        for (const { facing, dx, dz } of DIRS) {
          const n = allLookup.get(cellKey(porch.cx + dx, 0, porch.cz + dz));
          if (n || isFaceErased(porch, n, facing)) continue;
          const isZ = dz !== 0;
          const fixed =
            facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
          const u0 = (isZ ? x0 : z0) + 1;
          const u1 = (isZ ? x1 : z1) - 1;
          const mid = Math.floor((u0 + u1) / 2);
          for (let u = u0; u <= u1; u++) {
            if (Math.abs(u - mid) <= 1) continue;
            const fx = isZ ? u : fixed;
            const fz = isZ ? fixed : u;
            bp.set(fx, baseY + 1, fz, "fence", undefined, undefined, pk, facing);
          }
        }

        placeSemanticDeckProps(bp, x0 + 1, baseY + 1, z0 + 1, porchRng, pk);
        bp.set(x0 + 3, y1 - 1, z0 + 3, "light", { hanging: "true" }, undefined, pk, "top");
      } else if (role === "upper_balcony") {
        if (!isFaceErased(porch, undefined, "bottom")) {
          bp.fill(x0, y0, z0, x1, y0, z1, "floor", undefined, undefined, pk, "bottom");
        }
        for (const { facing, dx, dz } of DIRS) {
          const n = allLookup.get(cellKey(porch.cx + dx, porch.cy, porch.cz + dz));
          if (isFaceErased(porch, n, facing)) continue;
          if (n && (n.type === "building" || n.type === "porch")) {
            if (n.type === "building") {
              const isZ = dz !== 0;
              const edgeX = isZ ? x0 + 3 : facing === "west" ? x0 : x1;
              const edgeZ = isZ ? (facing === "north" ? z0 : z1) : z0 + 3;
              buildSemanticDoor(bp, edgeX, y0 + 1, edgeZ, facing, false, pk);
            }
            continue;
          }
          const isZ = dz !== 0;
          const fixed =
            facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
          const u0 = isZ ? x0 : z0;
          const u1 = isZ ? x1 : z1;
          for (let u = u0; u <= u1; u++) {
            bp.set(isZ ? u : fixed, y0 + 1, isZ ? fixed : u, "fence", undefined, undefined, pk, facing);
          }
        }
        bp.set(x0, y0 + 2, z0, "light", { hanging: "false" }, undefined, pk);
        placeSemanticDeckProps(bp, x0 + 1, y0 + 1, z1 - 1, porchRng, pk);
        placeSemanticDeckProps(bp, x1 - 1, y0 + 1, z0 + 1, porchRng, pk);
      } else {
        const hasN = allLookup.has(cellKey(porch.cx, porch.cy, porch.cz - 1));
        const hasS = allLookup.has(cellKey(porch.cx, porch.cy, porch.cz + 1));
        const hasE = allLookup.has(cellKey(porch.cx + 1, porch.cy, porch.cz));
        const hasW = allLookup.has(cellKey(porch.cx - 1, porch.cy, porch.cz));

        const spanAlongZ = (hasN || hasS) && !(hasE || hasW);
        const spanAlongX = (hasE || hasW) && !(hasN || hasS);

        const bx0 = spanAlongZ ? x0 + 1 : x0;
        const bx1 = spanAlongZ ? x1 - 1 : x1;
        const bz0 = spanAlongX ? z0 + 1 : z0;
        const bz1 = spanAlongX ? z1 - 1 : z1;

        if (!isFaceErased(porch, undefined, "bottom")) {
          bp.fill(bx0, y0, bz0, bx1, y0, bz1, "floor", undefined, undefined, pk, "bottom");
          for (let z = bz0; z <= bz1; z++) {
            for (let x = bx0; x <= bx1; x++) {
              if (x === bx0 || x === bx1 || z === bz0 || z === bz1) {
                bp.set(x, y0 - 1, z, "floor_slab", { type: "top" }, undefined, pk, "bottom");
              }
            }
          }
        }

        for (const { facing, dx, dz } of DIRS) {
          const n = allLookup.get(cellKey(porch.cx + dx, porch.cy, porch.cz + dz));
          if (isFaceErased(porch, n, facing)) continue;
          if (n && (n.type === "building" || n.type === "porch")) {
            if (n.type === "building") {
              const isZ = dz !== 0;
              const edgeX = isZ ? x0 + 3 : facing === "west" ? x0 : x1;
              const edgeZ = isZ ? (facing === "north" ? z0 : z1) : z0 + 3;
              buildSemanticDoor(bp, edgeX, y0 + 1, edgeZ, facing, false, pk);
            }
            continue;
          }
          const isZ = dz !== 0;
          const fixed =
            facing === "north" ? bz0 : facing === "south" ? bz1 : facing === "west" ? bx0 : bx1;
          const u0 = isZ ? bx0 : bz0;
          const u1 = isZ ? bx1 : bz1;
          for (let u = u0; u <= u1; u++) {
            bp.set(isZ ? u : fixed, y0 + 1, isZ ? fixed : u, "fence", undefined, undefined, pk, facing);
          }
        }
        bp.set(bx0, y0 + 2, bz0, "light", { hanging: "false" }, undefined, pk);
        bp.set(bx1, y0 + 2, bz1, "light", { hanging: "false" }, undefined, pk);
      }
    }

    // 4. Canopy cells
    for (const canopy of analysis.canopies) {
      const ck = cellKey(canopy.cx, canopy.cy, canopy.cz);
      const baseY = getColumnBaseY(canopy.cx, canopy.cz);
      const x0 = canopy.cx * strideXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = canopy.cz * strideXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = baseY + canopy.cy * strideY;
      const roofY = y0 + strideY - 1;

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
          bp.set(px, y, pz, y <= baseY && canopy.cy === 0 ? "foundation" : "fence", undefined, undefined, ck, "bottom");
        }
      }

      if (!isFaceErased(canopy, undefined, "top")) {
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
            bp.set(x, roofY + dropY, z, stripe ? "awning_a" : "awning_b", undefined, undefined, ck, "top");
          }
        }
      }

      bp.set(x0 + 3, roofY - 2, z0 + 3, "light", { hanging: "true" }, undefined, ck, "top");
      if (canopy.cy === 0) {
        bp.set(x0 + 2, baseY, z0 + 2, "prop_barrel", undefined, undefined, ck, "bottom");
      }
    }

    // 5. Exterior Stair cells
    for (const stair of analysis.stairs) {
      const baseY = getColumnBaseY(stair.cx, stair.cz);
      let facing: Facing = stair.facing ?? "north";
      if (!stair.facing) {
        for (const { facing: f, dx, dz } of DIRS) {
          if (allLookup.has(cellKey(stair.cx + dx, stair.cy + 1, stair.cz + dz))) {
            facing = f;
            break;
          }
        }
      }
      buildSemanticStaircase(
        bp,
        stair.cx,
        stair.cy,
        stair.cz,
        baseY,
        cellSizeXZ,
        strideXZ,
        strideY,
        facing
      );
    }

    // 6. Tower cells (Short #1, #4, #20: fortified turret with spire & banner)
    const towerLookup = new Map<string, MacroCell>();
    for (const t of analysis.towers) {
      towerLookup.set(cellKey(t.cx, t.cy, t.cz), t);
    }
    for (const tower of analysis.towers) {
      const tid = cellKey(tower.cx, tower.cy, tower.cz);
      const baseY = getColumnBaseY(tower.cx, tower.cz);
      const x0 = tower.cx * strideXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = tower.cz * strideXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = baseY + tower.cy * strideY;
      const y1 = y0 + storyHeight - 1;
      const hasAbove = towerLookup.has(cellKey(tower.cx, tower.cy + 1, tower.cz));
      const below = allLookup.get(cellKey(tower.cx, tower.cy - 1, tower.cz));

      if (!isFaceErased(tower, below, "bottom")) {
        bp.fill(x0, y0, z0, x1, y0, z1, tower.cy === 0 ? "foundation" : "floor", undefined, undefined, tid, "bottom");
      }
      if (tower.cy > 0 && !below) {
        for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
          for (let sy = 0; sy < y0; sy++) {
            bp.set(px, sy, pz, sy === 0 ? "foundation" : "pillar", undefined, undefined, tid, "bottom");
          }
        }
      }

      for (const { facing, dx, dz } of DIRS) {
        const neighbor = allLookup.get(cellKey(tower.cx + dx, tower.cy, tower.cz + dz));
        if (isFaceErased(tower, neighbor, facing)) continue;
        const kind = resolvePairwiseFace(tower.type, neighbor?.type ?? "air", facing, tower.cy);
        if (kind === "none" || kind === "open_passage") continue;

        const isZ = dz !== 0;
        const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
        const u0 = (isZ ? x0 : z0) + 1;
        const u1 = (isZ ? x1 : z1) - 1;
        const mid = Math.floor((u0 + u1) / 2);

        for (let y = y0 + 1; y <= y1; y++) {
          for (let u = u0; u <= u1; u++) {
            bp.set(isZ ? u : fixed, y, isZ ? fixed : u, y === y1 ? "beam" : "wall_ground", undefined, undefined, tid, facing);
          }
        }

        const midX = isZ ? mid : fixed;
        const midZ = isZ ? fixed : mid;
        if (kind === "doorway") {
          buildSemanticDoor(bp, midX, y0 + 1, midZ, facing, false, tid);
        } else {
          bp.set(midX, y0 + 2, midZ, "window", undefined, undefined, tid, facing);
          bp.set(midX, y0 + 3, midZ, "window", undefined, undefined, tid, facing);
        }
      }

      for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
        for (let y = y0; y <= y1; y++) {
          bp.set(px, y, pz, y === y0 && tower.cy === 0 ? "foundation" : "pillar", undefined, undefined, tid);
        }
      }

      // Top of tower: style-adaptive crown (pagoda eaves, cupola dome, crenellated flat, or steep spire)
      if (!hasAbove && !isFaceErased(tower, undefined, "top")) {
        const roofY = y1 + 1;
        const cxMid = x0 + Math.floor(cellSizeXZ / 2);
        const czMid = z0 + Math.floor(cellSizeXZ / 2);
        const towerProfile = getStyleArchitectureProfile(getEffectiveStyleId(doc, tid));

        if (towerProfile.towerCrown === "pagoda_eaves") {
          for (let z = z0 - 1; z <= z1 + 1; z++) {
            for (let x = x0 - 1; x <= x1 + 1; x++) {
              const isCorner =
                (x === x0 - 1 || x === x1 + 1) && (z === z0 - 1 || z === z1 + 1);
              bp.set(
                x,
                isCorner ? roofY + 1 : roofY,
                z,
                "roof_slab",
                { type: "bottom" },
                undefined,
                tid,
                "top"
              );
            }
          }
          bp.fill(x0 + 1, roofY + 1, z0 + 1, x1 - 1, roofY + 2, z1 - 1, "roof_block", undefined, undefined, tid, "top");
          bp.fill(cxMid - 1, roofY + 3, czMid - 1, cxMid + 1, roofY + 3, czMid + 1, "roof_block", undefined, undefined, tid, "top");
          bp.set(cxMid, roofY + 4, czMid, "roof_trim", undefined, undefined, tid, "top");
          bp.set(cxMid, roofY + 5, czMid, "fence", undefined, undefined, tid, "top");
        } else if (towerProfile.towerCrown === "cupola_dome") {
          bp.fill(x0, roofY, z0, x1, roofY, z1, "beam", undefined, undefined, tid, "top");
          bp.fill(x0 + 1, roofY + 1, z0 + 1, x1 - 1, roofY + 2, z1 - 1, "roof_block", undefined, undefined, tid, "top");
          bp.fill(cxMid - 1, roofY + 3, czMid - 1, cxMid + 1, roofY + 3, czMid + 1, "roof_block", undefined, undefined, tid, "top");
          bp.set(cxMid, roofY + 4, czMid, "light", { hanging: "false" }, undefined, tid, "top");
          bp.set(cxMid, roofY + 5, czMid, "roof_trim", undefined, undefined, tid, "top");
        } else if (towerProfile.towerCrown === "crenellated_flat") {
          bp.fill(x0 - 1, roofY, z0 - 1, x1 + 1, roofY, z1 + 1, "roof_block", undefined, undefined, tid, "top");
          for (let z = z0 - 1; z <= z1 + 1; z++) {
            for (let x = x0 - 1; x <= x1 + 1; x++) {
              const onEdge = x === x0 - 1 || x === x1 + 1 || z === z0 - 1 || z === z1 + 1;
              if (onEdge && (x + z) % 2 === 0) {
                bp.set(x, roofY + 1, z, "foundation", undefined, undefined, tid, "top");
              }
            }
          }
          bp.set(cxMid, roofY + 1, czMid, "light", { hanging: "false" }, undefined, tid, "top");
        } else {
          bp.fill(x0 - 1, roofY, z0 - 1, x1 + 1, roofY, z1 + 1, "roof_block", undefined, undefined, tid, "top");
          for (let z = z0 - 1; z <= z1 + 1; z++) {
            for (let x = x0 - 1; x <= x1 + 1; x++) {
              const onEdge = x === x0 - 1 || x === x1 + 1 || z === z0 - 1 || z === z1 + 1;
              if (onEdge && (x + z) % 2 === 0) {
                bp.set(x, roofY + 1, z, "foundation", undefined, undefined, tid, "top");
              }
            }
          }
          // Spire pyramid
          for (let step = 0; step <= 2; step++) {
            const sy = roofY + 1 + step * 2;
            const r = 2 - step;
            for (let z = czMid - r; z <= czMid + r; z++) {
              for (let x = cxMid - r; x <= cxMid + r; x++) {
                const onE = x === cxMid - r || x === cxMid + r || z === czMid - r || z === czMid + r;
                if (onE) {
                  bp.set(x, sy, z, "roof_block", undefined, undefined, tid, "top");
                  bp.set(x, sy + 1, z, "roof_block", undefined, undefined, tid, "top");
                }
              }
            }
          }
          // Banner pole
          for (let fy = roofY + 7; fy <= roofY + 9; fy++) {
            bp.set(cxMid, fy, czMid, "fence", undefined, undefined, tid, "top");
          }
          bp.set(cxMid + 1, roofY + 9, czMid, "awning_a", undefined, undefined, tid, "top");
          bp.set(cxMid + 1, roofY + 8, czMid, "awning_a", undefined, undefined, tid, "top");
        }
      }
    }

    // 7. Bridge cells (Short #4, #7, #8: multi-design spanning walkways with arched trusses & covered roofs)
    for (const bridge of analysis.bridges) {
      const bk = cellKey(bridge.cx, bridge.cy, bridge.cz);
      const baseY = getColumnBaseY(bridge.cx, bridge.cz);
      const x0 = bridge.cx * strideXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = bridge.cz * strideXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = baseY + bridge.cy * strideY;

      const hasN = allLookup.has(cellKey(bridge.cx, bridge.cy, bridge.cz - 1));
      const hasS = allLookup.has(cellKey(bridge.cx, bridge.cy, bridge.cz + 1));
      const hasE = allLookup.has(cellKey(bridge.cx + 1, bridge.cy, bridge.cz));
      const hasW = allLookup.has(cellKey(bridge.cx - 1, bridge.cy, bridge.cz));

      const spanZ = (hasN || hasS) && !(hasE || hasW);
      const spanX = (hasE || hasW) && !(hasN || hasS);
      const bx0 = spanZ ? x0 + 1 : x0;
      const bx1 = spanZ ? x1 - 1 : x1;
      const bz0 = spanX ? z0 + 1 : z0;
      const bz1 = spanX ? z1 - 1 : z1;

      if (!isFaceErased(bridge, undefined, "bottom")) {
        bp.fill(bx0, y0, bz0, bx1, y0, bz1, "floor", undefined, undefined, bk, "bottom");
        for (let z = bz0; z <= bz1; z++) {
          for (let x = bx0; x <= bx1; x++) {
            if (x === bx0 || x === bx1 || z === bz0 || z === bz1) {
              bp.set(x, y0 - 1, z, "floor_slab", { type: "top" }, undefined, bk, "bottom");
            }
          }
        }
      }

      for (const { facing, dx, dz } of DIRS) {
        const n = allLookup.get(cellKey(bridge.cx + dx, bridge.cy, bridge.cz + dz));
        if (n || isFaceErased(bridge, n, facing)) continue;
        const isZ = dz !== 0;
        const fixed = facing === "north" ? bz0 : facing === "south" ? bz1 : facing === "west" ? bx0 : bx1;
        for (let u = isZ ? bx0 : bz0; u <= (isZ ? bx1 : bz1); u++) {
          bp.set(isZ ? u : fixed, y0 + 1, isZ ? fixed : u, "fence", undefined, undefined, bk, facing);
        }
      }

      // Covered bridge roof when spanning between two neighbors
      const neighborCount = [hasN, hasS, hasE, hasW].filter(Boolean).length;
      if (neighborCount >= 2 && !isFaceErased(bridge, undefined, "top")) {
        const roofY = y0 + 4;
        for (const [px, pz] of [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1]]) {
          for (let py = y0 + 1; py < roofY; py++) {
            bp.set(px, py, pz, "pillar", undefined, undefined, bk, "top");
          }
        }
        bp.fill(bx0, roofY, bz0, bx1, roofY, bz1, "roof_slab", { type: "bottom" }, undefined, bk, "top");
        const bridgeProfile = getStyleArchitectureProfile(getEffectiveStyleId(doc, bk));
        if (bridgeProfile.towerCrown === "pagoda_eaves") {
          for (const [cx, cz] of [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1]]) {
            bp.set(cx, roofY + 1, cz, "roof_slab", { type: "bottom" }, undefined, bk, "top");
          }
        } else if (bridgeProfile.towerCrown === "cupola_dome") {
          bp.fill(bx0 + 2, roofY + 1, bz0 + 2, bx1 - 2, roofY + 1, bz1 - 2, "roof_block", undefined, undefined, bk, "top");
        }
        bp.set(bx0 + 2, roofY - 1, bz0 + 2, "light", { hanging: "true" }, undefined, bk, "top");
      } else {
        bp.set(bx0, y0 + 2, bz0, "light", { hanging: "false" }, undefined, bk, "top");
        bp.set(bx1, y0 + 2, bz1, "light", { hanging: "false" }, undefined, bk, "top");
      }
    }

    // 8. Courtyard cells (Short #2, #5: paved plaza with low parapet walls & central planter)
    for (const cyCell of analysis.courtyards) {
      const ck = cellKey(cyCell.cx, cyCell.cy, cyCell.cz);
      const baseY = getColumnBaseY(cyCell.cx, cyCell.cz);
      const x0 = cyCell.cx * strideXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = cyCell.cz * strideXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = baseY + cyCell.cy * strideY;

      if (!isFaceErased(cyCell, undefined, "bottom")) {
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) {
            bp.set(x, y0, z, (x + z) % 2 === 0 ? "foundation" : "foundation_alt", undefined, undefined, ck, "bottom");
          }
        }
      }

      for (const { facing, dx, dz } of DIRS) {
        const n = allLookup.get(cellKey(cyCell.cx + dx, cyCell.cy, cyCell.cz + dz));
        if (n || isFaceErased(cyCell, n, facing)) continue;
        const isZ = dz !== 0;
        const fixed = facing === "north" ? z0 : facing === "south" ? z1 : facing === "west" ? x0 : x1;
        const u0 = isZ ? x0 : z0;
        const u1 = isZ ? x1 : z1;
        const mid = Math.floor((u0 + u1) / 2);
        for (let u = u0; u <= u1; u++) {
          if (Math.abs(u - mid) <= 1) continue;
          bp.set(isZ ? u : fixed, y0 + 1, isZ ? fixed : u, "wall_parapet", undefined, undefined, ck, facing);
        }
      }
      bp.set(x0 + 3, y0 + 1, z0 + 3, "prop_flower", undefined, undefined, ck, "bottom");
      bp.set(x0 + 1, y0 + 1, z0 + 1, "light", { hanging: "false" }, undefined, ck, "bottom");
    }

    // 9. Market Stall cells (Short #17: striped market awning booth with counter & barrels)
    for (const stall of analysis.marketStalls) {
      const sk = cellKey(stall.cx, stall.cy, stall.cz);
      const baseY = getColumnBaseY(stall.cx, stall.cz);
      const x0 = stall.cx * strideXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = stall.cz * strideXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const y0 = baseY + stall.cy * strideY;
      const roofY = y0 + 4;

      if (!isFaceErased(stall, undefined, "bottom")) {
        bp.fill(x0, y0, z0, x1, y0, z1, "floor", undefined, undefined, sk, "bottom");
      }
      for (const [px, pz] of [[x0 + 1, z0 + 1], [x1 - 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]]) {
        for (let py = y0 + 1; py < roofY; py++) {
          bp.set(px, py, pz, "fence", undefined, undefined, sk, "bottom");
        }
      }
      // Wooden counter
      for (let x = x0 + 2; x <= x1 - 2; x++) {
        bp.set(x, y0 + 1, z1 - 1, "floor_slab", { type: "top" }, undefined, sk, "south");
      }
      bp.set(x0 + 2, y0 + 1, z0 + 2, "prop_barrel", undefined, undefined, sk, "bottom");
      bp.set(x1 - 2, y0 + 1, z0 + 2, "prop_pot", undefined, undefined, sk, "bottom");
      bp.set(x0 + 3, roofY - 1, z0 + 3, "light", { hanging: "true" }, undefined, sk, "top");

      if (!isFaceErased(stall, undefined, "top")) {
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) {
            const stripe = x % 2 === 0;
            const drop = z === z0 || z === z1 ? -1 : 0;
            bp.set(x, roofY + drop, z, stripe ? "awning_a" : "awning_b", undefined, undefined, sk, "top");
          }
        }
      }
    }

    // 10. Extended Pinterest-inspired, Skeleton, Floating & World Heritage Structures
    for (const cell of Object.values(doc.cells)) {
      const isExtended = EXTENDED_STRUCTURE_TYPES.has(cell.type);
      const isHeritage = WORLD_HERITAGE_STRUCTURE_TYPES.has(cell.type);
      if (!isExtended && !isHeritage) continue;
      const ck = cellKey(cell.cx, cell.cy, cell.cz);
      const baseY = getColumnBaseY(cell.cx, cell.cz);
      const x0 = cell.cx * strideXZ;
      const z0 = cell.cz * strideXZ;
      const y0 = baseY + cell.cy * strideY;
      if (isExtended) {
        synthesizeExtendedStructure(bp, cell, x0, y0, z0, cellSizeXZ, storyHeight, ck);
      } else {
        synthesizeWorldHeritageStructure(bp, cell, x0, y0, z0, cellSizeXZ, storyHeight, ck);
      }
    }

    // 11. Automatic Style-Adaptive Support Columns for elevated structures requiring support below
    for (const cell of Object.values(doc.cells)) {
      if (cell.cy <= 0) continue;
      const def = getStructureDefinition(cell.type, doc.customStructures);
      if (!def?.constraints.requiresSupportBelow) continue;
      const belowKey = cellKey(cell.cx, cell.cy - 1, cell.cz);
      if (allLookup.has(belowKey)) continue;

      // Trace downward through empty air until hitting ground (y=0) or a solid cell
      let groundLevelY = 0;
      for (let checkCy = cell.cy - 1; checkCy >= 0; checkCy--) {
        if (allLookup.has(cellKey(cell.cx, checkCy, cell.cz))) {
          groundLevelY = checkCy + 1;
          break;
        }
      }

      const ck = cellKey(cell.cx, cell.cy, cell.cz);
      const baseY = getColumnBaseY(cell.cx, cell.cz);
      const x0 = cell.cx * strideXZ;
      const x1 = x0 + cellSizeXZ - 1;
      const z0 = cell.cz * strideXZ;
      const z1 = z0 + cellSizeXZ - 1;
      const yBottom = baseY + groundLevelY * strideY;
      const yTop = baseY + cell.cy * strideY - 1;
      if (yTop < yBottom) continue;

      const supportProfile = getStyleArchitectureProfile(getEffectiveStyleId(doc, ck));
      const midX = x0 + Math.floor(cellSizeXZ / 2);
      const midZ = z0 + Math.floor(cellSizeXZ / 2);
      const corners: Array<[number, number]> = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]];

      if (supportProfile.supportStyle === "east_asian_stilts") {
        // Stone plinth footings + red/timber corner pillars + mid-height tie beams + top bracket & lantern
        for (const [px, pz] of corners) {
          bp.set(px, yBottom, pz, "foundation", undefined, undefined, ck, "bottom");
          for (let y = yBottom + 1; y <= yTop; y++) {
            bp.set(px, y, pz, "pillar", undefined, undefined, ck, "bottom");
          }
        }
        const midY = Math.floor((yBottom + yTop) / 2);
        for (let i = x0 + 1; i < x1; i++) {
          bp.set(i, yTop, z0, "beam", undefined, undefined, ck, "north");
          bp.set(i, yTop, z1, "beam", undefined, undefined, ck, "south");
          if (yTop - yBottom >= 4) {
            bp.set(i, midY, z0, "fence", undefined, undefined, ck, "north");
            bp.set(i, midY, z1, "fence", undefined, undefined, ck, "south");
          }
        }
        for (let i = z0 + 1; i < z1; i++) {
          bp.set(x0, yTop, i, "beam", undefined, undefined, ck, "west");
          bp.set(x1, yTop, i, "beam", undefined, undefined, ck, "east");
        }
        bp.set(midX, yTop, midZ, "light", { hanging: "true" }, undefined, ck, "bottom");
      } else if (supportProfile.supportStyle === "stone_arch_piers") {
        // Heavy stone piers + arched stone lintels
        for (const [px, pz] of corners) {
          for (let y = yBottom; y <= yTop; y++) {
            bp.set(px, y, pz, y <= yBottom + 1 ? "foundation" : "pillar", undefined, undefined, ck, "bottom");
          }
        }
        for (let i = x0 + 1; i < x1; i++) {
          bp.set(i, yTop, z0, "foundation_alt", undefined, undefined, ck, "north");
          bp.set(i, yTop, z1, "foundation_alt", undefined, undefined, ck, "south");
        }
        for (let i = z0 + 1; i < z1; i++) {
          bp.set(x0, yTop, i, "foundation_alt", undefined, undefined, ck, "west");
          bp.set(x1, yTop, i, "foundation_alt", undefined, undefined, ck, "east");
        }
        bp.set(x0 + 1, yTop - 1, z0, "foundation_alt", undefined, undefined, ck, "north");
        bp.set(x1 - 1, yTop - 1, z0, "foundation_alt", undefined, undefined, ck, "north");
        bp.set(x0 + 1, yTop - 1, z1, "foundation_alt", undefined, undefined, ck, "south");
        bp.set(x1 - 1, yTop - 1, z1, "foundation_alt", undefined, undefined, ck, "south");
      } else if (supportProfile.supportStyle === "colonnade_arches") {
        // Sandstone/calcite colonnade pillars + stepped capitals + lantern
        for (const [px, pz] of corners) {
          for (let y = yBottom; y <= yTop; y++) {
            bp.set(px, y, pz, "pillar", undefined, undefined, ck, "bottom");
          }
        }
        for (let i = x0 + 1; i < x1; i++) {
          bp.set(i, yTop, z0, "beam", undefined, undefined, ck, "north");
          bp.set(i, yTop, z1, "beam", undefined, undefined, ck, "south");
        }
        bp.set(midX, yTop, midZ, "light", { hanging: "true" }, undefined, ck, "bottom");
      } else if (supportProfile.supportStyle === "truss_struts") {
        // Industrial/Nordic corner posts + diagonal X-brace struts
        for (const [px, pz] of corners) {
          bp.set(px, yBottom, pz, "foundation", undefined, undefined, ck, "bottom");
          for (let y = yBottom + 1; y <= yTop; y++) {
            bp.set(px, y, pz, "pillar", undefined, undefined, ck, "bottom");
          }
        }
        for (let step = 1; step <= Math.min(3, yTop - yBottom); step++) {
          bp.set(x0 + step, yTop - step + 1, z0, "fence", undefined, undefined, ck, "north");
          bp.set(x1 - step, yTop - step + 1, z1, "fence", undefined, undefined, ck, "south");
        }
      } else {
        // Default 'timber_stilts': stone footings + timber stilts + corner knee-braces + lantern
        for (const [px, pz] of corners) {
          bp.set(px, yBottom, pz, "foundation", undefined, undefined, ck, "bottom");
          for (let y = yBottom + 1; y <= yTop; y++) {
            bp.set(px, y, pz, "pillar", undefined, undefined, ck, "bottom");
          }
        }
        for (const [bx, bz] of [[x0 + 1, z0], [x1 - 1, z0], [x0 + 1, z1], [x1 - 1, z1]]) {
          bp.set(bx, yTop, bz, "fence", undefined, undefined, ck, "bottom");
        }
        bp.set(midX, yTop, midZ, "light", { hanging: "true" }, undefined, ck, "bottom");
      }
    }

    // 12. Emergent Shared Air-Cell Decorations (decorations evolve where multiple structure faces meet the same air cell)
    synthesizeEmergentAirDecor(
      doc,
      analysis,
      getColumnBaseY,
      cellSizeXZ,
      strideXZ,
      strideY,
      bp
    );

    return bp.toBlueprint(cellBaseY);
  },
};

const GENERATOR_REGISTRY = new Map<string, StructureGenerator>();
GENERATOR_REGISTRY.set(defaultStructureGenerator.id, defaultStructureGenerator);

let activeStructureGenerator: StructureGenerator = defaultStructureGenerator;

export function registerStructureGenerator(gen: StructureGenerator): void {
  GENERATOR_REGISTRY.set(gen.id, gen);
}

export function setStructureGenerator(gen: StructureGenerator): void {
  GENERATOR_REGISTRY.set(gen.id, gen);
  activeStructureGenerator = gen;
}

export function getStructureGenerator(id?: string): StructureGenerator {
  if (id && GENERATOR_REGISTRY.has(id)) {
    return GENERATOR_REGISTRY.get(id)!;
  }
  return activeStructureGenerator;
}

export function listStructureGenerators(): StructureGenerator[] {
  return Array.from(GENERATOR_REGISTRY.values());
}
