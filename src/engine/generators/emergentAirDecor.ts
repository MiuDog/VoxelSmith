import { cellKey } from "@/engine/core/grid";
import { SeededRng } from "@/engine/core/rng";
import { MacroCell, MacroGridAnalysis, TownDocument } from "@/engine/core/types";
import { BlueprintWriter } from "@/engine/primitives/blueprintWriter";

const WALL_STRUCTURE_TYPES = new Set<string>([
  "building",
  "tower",
  "cliff_house",
  "atelier_loft",
  "courtyard_pavilion",
  "rampart_wall",
  "gothic_rose_facade",
  "tudor_gabled_house",
  "chinese_dougong_hall",
  "chinese_pagoda_tier",
  "japanese_tenshu_roof",
  "timber_frame",
  "steel_truss",
]);

function isWallStructure(cell?: MacroCell): boolean {
  return Boolean(cell && WALL_STRUCTURE_TYPES.has(cell.type));
}

/**
 * Emergent Shared Air-Cell Decoration Solver:
 * Inspects every empty air macro-coordinate (cx, cy, cz) that borders one or more placed
 * structure faces. When multiple structure faces converge on the same air coordinate
 * (alleys, L-corners, U-alcoves, enclosed lightwells, overhangs, roof terraces),
 * decorations emerge and transform dynamically based on the surrounding environment.
 */
export function synthesizeEmergentAirDecor(
  doc: TownDocument,
  analysis: MacroGridAnalysis,
  getColumnBaseY: (cx: number, cz: number) => number,
  cellSizeXZ: number,
  strideXZ: number,
  strideY: number,
  bp: BlueprintWriter
): void {
  const allLookup = analysis.allLookup;
  if (allLookup.size === 0) return;

  // Collect all unique empty air macro-coordinates adjacent to any placed cell
  const candidateKeys = new Set<string>();
  const offsets: Array<[number, number, number]> = [
    [0, 0, -1],
    [0, 0, 1],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ];

  for (const cell of allLookup.values()) {
    for (const [dx, dy, dz] of offsets) {
      const ax = cell.cx + dx;
      const ay = cell.cy + dy;
      const az = cell.cz + dz;
      if (ay < 0) continue;
      const ak = cellKey(ax, ay, az);
      if (!allLookup.has(ak)) {
        candidateKeys.add(ak);
      }
    }
  }

  for (const ak of candidateKeys) {
    const [cx, cy, cz] = ak.split(",").map(Number);
    const nCell = allLookup.get(cellKey(cx, cy, cz - 1));
    const sCell = allLookup.get(cellKey(cx, cy, cz + 1));
    const eCell = allLookup.get(cellKey(cx + 1, cy, cz));
    const wCell = allLookup.get(cellKey(cx - 1, cy, cz));
    const belowCell = cy > 0 ? allLookup.get(cellKey(cx, cy - 1, cz)) : undefined;
    const aboveCell = allLookup.get(cellKey(cx, cy + 1, cz));

    const hasN = isWallStructure(nCell);
    const hasS = isWallStructure(sCell);
    const hasE = isWallStructure(eCell);
    const hasW = isWallStructure(wCell);
    const wallCount = [hasN, hasS, hasE, hasW].filter(Boolean).length;

    const baseY = getColumnBaseY(cx, cz);
    const x0 = cx * strideXZ;
    const x1 = x0 + cellSizeXZ - 1;
    const z0 = cz * strideXZ;
    const z1 = z0 + cellSizeXZ - 1;
    const y0 = baseY + cy * strideY;
    const topBeamY = y0 + strideY - 1;
    const midX = x0 + Math.floor(cellSizeXZ / 2);
    const midZ = z0 + Math.floor(cellSizeXZ / 2);

    const rng = new SeededRng(doc.seed ^ (cx * 73856093) ^ (cy * 19349663) ^ (cz * 83492791));

    // Case A: 4 Surrounding Walls — Enclosed Courtyard / Lightwell
    if (wallCount === 4) {
      if (cy === 0) {
        for (let z = z0 + 1; z <= z1 - 1; z++) {
          for (let x = x0 + 1; x <= x1 - 1; x++) {
            bp.set(
              x,
              y0,
              z,
              (x + z) % 2 === 0 ? "foundation" : "foundation_alt",
              undefined,
              undefined,
              ak,
              "bottom"
            );
          }
        }
        // Central courtyard tree/foliage planter
        bp.set(midX, y0 + 1, midZ, "pillar", undefined, undefined, ak, "bottom");
        bp.set(midX, y0 + 2, midZ, "pillar", undefined, undefined, ak, "bottom");
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            bp.set(midX + dx, y0 + 3, midZ + dz, "foliage", undefined, undefined, ak, "top");
          }
        }
        bp.set(midX, y0 + 4, midZ, "foliage", undefined, undefined, ak, "top");
        bp.set(x0 + 1, y0 + 1, z0 + 1, "light", { hanging: "false" }, undefined, ak, "bottom");
        bp.set(x1 - 1, y0 + 1, z1 - 1, "light", { hanging: "false" }, undefined, ak, "bottom");
      } else {
        bp.set(midX, topBeamY, midZ, "beam", undefined, undefined, ak, "top");
        bp.set(midX, topBeamY - 1, midZ, "light", { hanging: "true" }, undefined, ak, "top");
      }
      continue;
    }

    // Case B: 3 Surrounding Walls — U-Shaped Recessed Alcove
    if (wallCount === 3) {
      const spanX = hasE && hasW;
      for (let u = (spanX ? x0 : z0) + 1; u <= (spanX ? x1 : z1) - 1; u++) {
        bp.set(
          spanX ? u : midX,
          topBeamY,
          spanX ? midZ : u,
          "beam",
          undefined,
          undefined,
          ak,
          "top"
        );
      }
      bp.set(midX, topBeamY - 1, midZ, "light", { hanging: "true" }, undefined, ak, "top");

      // Awning valance on the open side
      const openDir = !hasN ? "north" : !hasS ? "south" : !hasE ? "east" : "west";
      const isZOpen = openDir === "north" || openDir === "south";
      const fixed =
        openDir === "north"
          ? z0 + 1
          : openDir === "south"
            ? z1 - 1
            : openDir === "west"
              ? x0 + 1
              : x1 - 1;
      for (let u = (isZOpen ? x0 : z0) + 1; u <= (isZOpen ? x1 : z1) - 1; u++) {
        bp.set(
          isZOpen ? u : fixed,
          topBeamY,
          isZOpen ? fixed : u,
          u % 2 === 0 ? "awning_a" : "awning_b",
          undefined,
          undefined,
          ak,
          "top"
        );
      }

      if (cy === 0) {
        for (let z = z0 + 1; z <= z1 - 1; z++) {
          for (let x = x0 + 1; x <= x1 - 1; x++) {
            bp.set(x, y0, z, "floor", undefined, undefined, ak, "bottom");
          }
        }
        bp.set(midX, y0 + 1, midZ, "prop_flower", undefined, undefined, ak, "bottom");
        bp.set(midX + 1, y0 + 1, midZ, "prop_barrel", undefined, undefined, ak, "bottom");
      }
      continue;
    }

    // Case C: 2 Opposite Walls — Narrow Alleyway / Overhead Span
    if ((hasN && hasS) || (hasE && hasW)) {
      const spanAcrossZ = hasN && hasS;
      // Overhead cross-beam + hanging street lantern + festive alley bunting
      for (let u = (spanAcrossZ ? z0 : x0) + 1; u <= (spanAcrossZ ? z1 : x1) - 1; u++) {
        bp.set(
          spanAcrossZ ? midX : u,
          topBeamY,
          spanAcrossZ ? u : midZ,
          "beam",
          undefined,
          undefined,
          ak,
          "top"
        );
      }
      bp.set(midX, topBeamY - 1, midZ, "light", { hanging: "true" }, undefined, ak, "top");

      // Side striped awning banner tucked near one wall
      const sideOffset = rng.chance(0.5) ? 1 : -1;
      for (let u = (spanAcrossZ ? x0 : z0) + 2; u <= (spanAcrossZ ? x1 : z1) - 2; u++) {
        bp.set(
          spanAcrossZ ? u : midX + sideOffset,
          topBeamY - 1,
          spanAcrossZ ? midZ + sideOffset : u,
          u % 2 === 0 ? "awning_a" : "awning_b",
          undefined,
          undefined,
          ak,
          "top"
        );
      }

      if (cy === 0) {
        // Alley stepping stones & barrel/flower props
        for (let u = (spanAcrossZ ? x0 : z0) + 1; u <= (spanAcrossZ ? x1 : z1) - 1; u++) {
          bp.set(
            spanAcrossZ ? u : midX,
            y0,
            spanAcrossZ ? midZ : u,
            "foundation_alt",
            undefined,
            undefined,
            ak,
            "bottom"
          );
        }
        bp.set(
          spanAcrossZ ? x0 + 1 : midX - 1,
          y0 + 1,
          spanAcrossZ ? z0 + 1 : z0 + 1,
          "prop_barrel",
          undefined,
          undefined,
          ak,
          "bottom"
        );
        bp.set(
          spanAcrossZ ? x1 - 1 : midX + 1,
          y0 + 1,
          spanAcrossZ ? z1 - 1 : z1 - 1,
          "prop_flower",
          undefined,
          undefined,
          ak,
          "bottom"
        );
      }
      continue;
    }

    // Case D: 2 Perpendicular Walls — L-Shaped Inner Corner Nook
    if (wallCount === 2) {
      const cornerX = hasW ? x0 + 1 : x1 - 1;
      const cornerZ = hasN ? z0 + 1 : z1 - 1;
      const dxIn = hasW ? 1 : -1;
      const dzIn = hasN ? 1 : -1;

      // Diagonal corner pergola bracket + hanging corner lantern
      bp.set(cornerX, topBeamY, cornerZ, "beam", undefined, undefined, ak, "top");
      bp.set(cornerX + dxIn, topBeamY, cornerZ, "fence", undefined, undefined, ak, "top");
      bp.set(cornerX, topBeamY, cornerZ + dzIn, "fence", undefined, undefined, ak, "top");
      bp.set(
        cornerX + dxIn,
        topBeamY - 1,
        cornerZ + dzIn,
        "light",
        { hanging: "true" },
        undefined,
        ak,
        "top"
      );

      // Climbing ivy/foliage along the inner corner seam
      bp.set(cornerX, y0 + 2, cornerZ, "foliage", undefined, undefined, ak, "bottom");
      bp.set(cornerX, y0 + 3, cornerZ, "foliage", undefined, undefined, ak, "bottom");

      if (cy === 0) {
        bp.set(cornerX, y0 + 1, cornerZ, "prop_barrel", undefined, undefined, ak, "bottom");
        bp.set(cornerX + dxIn, y0 + 1, cornerZ, "prop_flower", undefined, undefined, ak, "bottom");
        bp.set(cornerX, y0 + 1, cornerZ + dzIn, "prop_pot", undefined, undefined, ak, "bottom");
      }
      continue;
    }

    // Case E: Overhang Above (e.g. cantilevered building or bridge overhead)
    if (aboveCell && isWallStructure(aboveCell) && !belowCell) {
      bp.set(midX, y0 + strideY - 1, midZ, "light", { hanging: "true" }, undefined, ak, "top");
      if (hasN) bp.set(midX, y0 + strideY - 1, z0 + 1, "fence", undefined, undefined, ak, "north");
      if (hasS) bp.set(midX, y0 + strideY - 1, z1 - 1, "fence", undefined, undefined, ak, "south");
      if (hasE) bp.set(x1 - 1, y0 + strideY - 1, midZ, "fence", undefined, undefined, ak, "east");
      if (hasW) bp.set(x0 + 1, y0 + strideY - 1, midZ, "fence", undefined, undefined, ak, "west");
      continue;
    }

    // Case F: Upper Roof Terrace (empty air cell directly above a building, next to an upper wall)
    if (cy >= 1 && belowCell && isWallStructure(belowCell) && wallCount >= 1) {
      const attachZ = hasN ? z0 + 1 : hasS ? z1 - 1 : midZ;
      const attachX = hasW ? x0 + 1 : hasE ? x1 - 1 : midX;
      if (hasN || hasS) {
        for (let x = x0 + 2; x <= x1 - 2; x++) {
          bp.set(
            x,
            y0 + 3,
            attachZ,
            x % 2 === 0 ? "awning_a" : "awning_b",
            undefined,
            undefined,
            ak,
            "top"
          );
        }
      } else {
        for (let z = z0 + 2; z <= z1 - 2; z++) {
          bp.set(
            attachX,
            y0 + 3,
            z,
            z % 2 === 0 ? "awning_a" : "awning_b",
            undefined,
            undefined,
            ak,
            "top"
          );
        }
      }
      bp.set(midX, y0 + 1, midZ, "prop_flower", undefined, undefined, ak, "bottom");
    }
  }
}
