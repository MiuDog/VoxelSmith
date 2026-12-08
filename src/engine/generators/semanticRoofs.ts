/** Merged pitched / hipped / stepped roof synthesis over connected building components. */
import { cellKey } from "@/engine/core/grid";
import { SeededRng } from "@/engine/core/rng";
import { Facing, MacroCell, RoofStyle, SemanticRole, TownDocument } from "@/engine/core/types";
import { SemanticBlueprintBuilder } from "@/engine/generators/semanticBlueprintBuilder";
import { getEffectiveStyleId, getStyleArchitectureProfile } from "@/engine/styles/styleAdaptation";

interface WingRect {
  minCx: number;
  maxCx: number;
  minCz: number;
  maxCz: number;
  cy: number;
  axis: "x" | "z";
}

export function buildSemanticRoofs(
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

