/** Building cells (7x7x7 overlapping stride-6 with 6-face pairwise resolution) and merged roofs on top-most buildings. */
import { isFaceErased, resolvePairwiseFace } from "@/engine/core/faceResolver";
import { cellKey } from "@/engine/core/grid";
import { SeededRng } from "@/engine/core/rng";
import { Facing, SemanticRole } from "@/engine/core/types";
import { StructureGenContext } from "./context";
import { DIRS } from "@/engine/generators/semanticBlueprintBuilder";
import { buildFoundationSkirt, buildSemanticDoor, buildSemanticWindow } from "@/engine/generators/semanticParts";
import { buildSemanticRoofs } from "@/engine/generators/semanticRoofs";

export function generateBuildingCells(ctx: StructureGenContext): void {
  const { doc, analysis, bp, rng, cellSizeXZ, storyHeight, strideXZ, strideY, buildingLookup, allLookup, getColumnBaseY } = ctx;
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
}
