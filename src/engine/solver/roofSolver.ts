import { SeededRng } from "@/engine/rng";
import { MacroCell, StylePaletteVariant, VoxelGridBuilderLike } from "@/engine/core/types";
import { cellKey } from "@/engine/macro/macroGrid";

interface WingRect {
  minCx: number;
  maxCx: number;
  minCz: number;
  maxCz: number;
  cy: number;
  axis: "x" | "z";
}

/**
 * Merges exposed top-most Medieval building macro-cells into cohesive gabled / cross-gabled / hipped roofs
 * with eave overhangs, timber gable infills, stepped stone parapets (optional), dormers, and chimneys.
 */
export function buildMedievalRoofs(
  topCells: MacroCell[],
  buildingLookup: Map<string, MacroCell>,
  cellSizeXZ: number,
  storyHeight: number,
  palette: StylePaletteVariant,
  builder: VoxelGridBuilderLike,
  rng: SeededRng
): void {
  if (topCells.length === 0) return;

  // Group topCells by cy level
  const byLevel = new Map<number, MacroCell[]>();
  for (const c of topCells) {
    const list = byLevel.get(c.cy) ?? [];
    list.push(c);
    byLevel.set(c.cy, list);
  }

  for (const [cy, levelCells] of byLevel.entries()) {
    const levelSet = new Set(levelCells.map((c) => `${c.cx},${c.cz}`));

    // Decompose level cells into maximal horizontal/vertical strips to form clean wings
    // First find connected 2D components at this roof level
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

      // Compute bounding box of component to choose main ridge axis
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

      // Decompose component into wing rectangles along primaryAxis (or cross wings)
      const wings: WingRect[] = [];
      if (palette.hippedRoof && spanX === 1 && spanZ === 1) {
        wings.push({ minCx, maxCx, minCz, maxCz, cy, axis: primaryAxis });
      } else {
        // Group contiguous runs along primary axis, then merge perpendicular runs if needed
        const compSet = new Set(comp.map((c) => `${c.cx},${c.cz}`));
        const used = new Set<string>();

        // Greedy rectangle covering: prefer longest strips
        for (const cell of comp) {
          const k = `${cell.cx},${cell.cz}`;
          if (used.has(k)) continue;

          // Measure X run vs Z run passing through cell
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
      }

      // Compute roof height field (highest stair/block y wins so L/T-junctions fuse seamlessly!)
      const roofBaseY = (cy + 1) * storyHeight;
      const halfSpan = Math.floor(cellSizeXZ / 2); // 3 for 7x7

      interface RoofCellSample {
        y: number;
        id: string;
        props?: Record<string, string>;
      }
      const roofMap = new Map<string, { x: number; z: number; sample: RoofCellSample }>();

      const putRoof = (x: number, y: number, z: number, id: string, props?: Record<string, string>) => {
        const k = `${x},${y},${z}`;
        // Allow stairs to overwrite planks/fill, or higher precedence
        const existing = roofMap.get(k);
        if (!existing || id.endsWith("_stairs") || id.endsWith("_slab")) {
          roofMap.set(k, { x, z, sample: { y, id, props } });
        }
      };

      for (const wing of wings) {
        const wx0 = wing.minCx * cellSizeXZ;
        const wx1 = (wing.maxCx + 1) * cellSizeXZ - 1;
        const wz0 = wing.minCz * cellSizeXZ;
        const wz1 = (wing.maxCz + 1) * cellSizeXZ - 1;

        if (palette.hippedRoof) {
          // 4-sided pitched hipped roof
          const centerX = (wx0 + wx1) / 2;
          const centerZ = (wz0 + wz1) / 2;
          const maxDist = Math.max(wx1 - wx0, wz1 - wz0) / 2 + 1;
          for (let step = 0; step <= Math.ceil(maxDist); step++) {
            const y = roofBaseY + step;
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
                  putRoof(x, y, z, palette.roofSlab, { type: "bottom" });
                } else {
                  const dx = x - centerX;
                  const dz = z - centerZ;
                  const facing =
                    Math.abs(dx) >= Math.abs(dz)
                      ? dx < 0
                        ? "east"
                        : "west"
                      : dz < 0
                      ? "south"
                      : "north";
                  putRoof(x, y, z, palette.roofStair, { facing, half: "bottom" });
                }
              }
            }
          }
          continue;
        }

        // Gable roof with 1-block overhang on eaves and gable ends
        if (wing.axis === "x") {
          const midZ = Math.floor((wz0 + wz1) / 2); // 3 inside 0..6
          const hasEastWing = comp.some((c) => c.cx === wing.maxCx + 1 && c.cz === wing.minCz);
          const hasWestWing = comp.some((c) => c.cx === wing.minCx - 1 && c.cz === wing.minCz);
          const xStart = hasWestWing ? wx0 : wx0 - 1;
          const xEnd = hasEastWing ? wx1 : wx1 + 1;

          // Slope spans from dz = -(halfSpan + 1) to +(halfSpan + 1)
          const eaveOffset = halfSpan + 1; // 4
          for (let offset = eaveOffset; offset >= 0; offset--) {
            const y = roofBaseY + (eaveOffset - offset);
            const zNorth = midZ - offset;
            const zSouth = midZ + offset;

            for (let x = xStart; x <= xEnd; x++) {
              if (offset === 0) {
                // Crisp ridge cap flush with offset=1 roof stairs
                putRoof(x, y - 1, midZ, palette.roofBlock);
                putRoof(x, y, midZ, palette.roofSlab, { type: "bottom" });
              } else {
                const isGableEnd = (!hasWestWing && x === wx0) || (!hasEastWing && x === wx1);
                const isOverhang = (!hasWestWing && x === wx0 - 1) || (!hasEastWing && x === wx1 + 1);
                const stairMat =
                  (isOverhang || isGableEnd) && palette.roofTrimStair
                    ? palette.roofTrimStair
                    : palette.roofStair;
                putRoof(x, y, zNorth, stairMat, { facing: "south", half: "bottom" });
                putRoof(x, y, zSouth, stairMat, { facing: "north", half: "bottom" });

                // Solidify underside stair backing at roofBaseY+1..ridge to prevent light leaks
                if (offset > 1 && !isOverhang) {
                  putRoof(x, y - 1, zNorth + 1, palette.roofBlock);
                  putRoof(x, y - 1, zSouth - 1, palette.roofBlock);
                }
              }
            }
          }

          // Fill gable triangular walls at open ends (x = wx0 if !hasWestWing, x = wx1 if !hasEastWing)
          const gableEnds: number[] = [];
          if (!hasWestWing) gableEnds.push(wx0);
          if (!hasEastWing) gableEnds.push(wx1);

          for (const gx of gableEnds) {
            for (let offset = halfSpan - 1; offset >= 0; offset--) {
              const topY = roofBaseY + (eaveOffset - offset) - 1;
              for (let y = roofBaseY; y <= topY; y++) {
                for (let z = midZ - offset; z <= midZ + offset; z++) {
                  const isCenterBeam = z === midZ || y === roofBaseY;
                  builder.set(gx, y, z, isCenterBeam ? palette.pillar : palette.wallUpper);
                }
              }
            }
            if (palette.steppedGable) {
              // Stepped stone gable parapet on gable outer edge
              for (let offset = halfSpan; offset >= 0; offset--) {
                const py = roofBaseY + (eaveOffset - offset) + 1;
                builder.set(gx, py, midZ - offset, palette.plinth);
                builder.set(gx, py, midZ + offset, palette.plinth);
              }
            }
            // Small attic gable window
            builder.set(gx, roofBaseY + 1, midZ, palette.windowPane);
            builder.set(gx, roofBaseY + 2, midZ, palette.windowPane);
          }

          // Optional dormer on 2-story roofs or wide wings
          if (cy >= 1 && spanX >= 1 && rng.chance(0.75)) {
            const dormX = Math.floor((wx0 + wx1) / 2);
            const dormSide = rng.chance(0.5) ? -1 : 1;
            const dormZ = midZ + dormSide * 2;
            const dormY = roofBaseY + 2;
            builder.set(dormX - 1, dormY, dormZ, palette.pillar);
            builder.set(dormX + 1, dormY, dormZ, palette.pillar);
            builder.set(dormX, dormY, dormZ, palette.windowPane);
            builder.set(dormX - 1, dormY + 1, dormZ, palette.roofSlab, { type: "bottom" });
            builder.set(dormX, dormY + 1, dormZ, palette.roofBlock);
            builder.set(dormX + 1, dormY + 1, dormZ, palette.roofSlab, { type: "bottom" });
          }
        } else {
          // Ridge along Z axis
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
                putRoof(midX, y - 1, z, palette.roofBlock);
                putRoof(midX, y, z, palette.roofSlab, { type: "bottom" });
              } else {
                const isGableEnd = (!hasNorthWing && z === wz0) || (!hasSouthWing && z === wz1);
                const isOverhang = (!hasNorthWing && z === wz0 - 1) || (!hasSouthWing && z === wz1 + 1);
                const stairMat =
                  (isOverhang || isGableEnd) && palette.roofTrimStair
                    ? palette.roofTrimStair
                    : palette.roofStair;
                putRoof(xWest, y, z, stairMat, { facing: "east", half: "bottom" });
                putRoof(xEast, y, z, stairMat, { facing: "west", half: "bottom" });

                if (offset > 1 && !isOverhang) {
                  putRoof(xWest + 1, y - 1, z, palette.roofBlock);
                  putRoof(xEast - 1, y - 1, z, palette.roofBlock);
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
                  builder.set(x, y, gz, isCenterBeam ? palette.pillar : palette.wallUpper);
                }
              }
            }
            if (palette.steppedGable) {
              for (let offset = halfSpan; offset >= 0; offset--) {
                const py = roofBaseY + (eaveOffset - offset) + 1;
                builder.set(midX - offset, py, gz, palette.plinth);
                builder.set(midX + offset, py, gz, palette.plinth);
              }
            }
            builder.set(midX, roofBaseY + 1, gz, palette.windowPane);
            builder.set(midX, roofBaseY + 2, gz, palette.windowPane);
          }
        }
      }

      // Commit merged roof tiles to builder
      for (const [k, item] of roofMap.entries()) {
        const [, yStr] = k.split(",");
        const y = Number(yStr);
        builder.set(item.x, y, item.z, item.sample.id, item.sample.props);
      }

      // Stone-brick chimney on first wing
      if (wings.length > 0 && rng.chance(0.85)) {
        const w = wings[0];
        const chX = w.minCx * cellSizeXZ + 2;
        const chZ = w.minCz * cellSizeXZ + 2;
        for (let y = roofBaseY; y <= roofBaseY + halfSpan + 3; y++) {
          builder.set(chX, y, chZ, "minecraft:stone_bricks");
        }
        builder.set(chX, roofBaseY + halfSpan + 4, chZ, "minecraft:stone_brick_wall");
      }
    }
  }
}
