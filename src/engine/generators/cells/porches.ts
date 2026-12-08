/** Porch cells: ground_porch, upper_balcony, or skybridge. */
import { isFaceErased } from "@/engine/core/faceResolver";
import { cellKey } from "@/engine/core/grid";
import { SeededRng } from "@/engine/core/rng";
import { StructureGenContext } from "./context";
import { DIRS } from "@/engine/generators/semanticBlueprintBuilder";
import { buildFoundationSkirt, buildSemanticDoor, placeSemanticDeckProps } from "@/engine/generators/semanticParts";

export function generatePorchCells(ctx: StructureGenContext): void {
  const { doc, analysis, bp, cellSizeXZ, strideXZ, strideY, porchLookup, allLookup, porchRoles, getColumnBaseY } = ctx;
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
}
