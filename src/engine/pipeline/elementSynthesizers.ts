import { SeededRng } from "@/engine/core/rng";
import { SceneElement, StylePaletteVariant, VoxelGridBuilderLike } from "@/engine/core/types";

export interface ElementSynthContext {
  styleId: string;
  palette: StylePaletteVariant;
  rng: SeededRng;
}

export type ElementSynthesizer = (
  element: SceneElement,
  builder: VoxelGridBuilderLike,
  ctx: ElementSynthContext
) => void;

const SYNTHESIZER_REGISTRY = new Map<string, ElementSynthesizer>();

export function registerElementSynthesizer(kind: string, synth: ElementSynthesizer): void {
  SYNTHESIZER_REGISTRY.set(kind, synth);
}

/**
 * Arbitrary-size hollow box building/structure primitive.
 */
function synthesizeBox(
  element: SceneElement,
  builder: VoxelGridBuilderLike,
  ctx: ElementSynthContext
): void {
  if (element.geometry.kind !== "box") return;
  const [ox, oy, oz] = element.geometry.origin;
  const [sx, sy, sz] = element.geometry.size;
  const { palette } = ctx;
  const maxX = ox + Math.max(1, Math.round(sx)) - 1;
  const maxY = oy + Math.max(1, Math.round(sy)) - 1;
  const maxZ = oz + Math.max(1, Math.round(sz)) - 1;

  // Floor & foundation plinth
  builder.fill(ox, oy, oz, maxX, oy, maxZ, palette.plinth);

  // Hollow walls + timber corner pillars
  for (let y = oy + 1; y < maxY; y++) {
    for (let z = oz; z <= maxZ; z++) {
      for (let x = ox; x <= maxX; x++) {
        const onXEdge = x === ox || x === maxX;
        const onZEdge = z === oz || z === maxZ;
        if (!onXEdge && !onZEdge) continue;
        if (onXEdge && onZEdge) {
          builder.set(x, y, z, palette.pillar);
        } else {
          builder.set(x, y, z, y === oy + 1 ? palette.wallGround : palette.wallUpper);
        }
      }
    }
  }

  // Flat cap / parapet rim
  builder.fill(ox, maxY, oz, maxX, maxY, maxZ, palette.roofBlock);
}

/**
 * Elliptical / circular tower or silo primitive (supports arbitrary radiusX, radiusZ, height).
 */
function synthesizeCylinder(
  element: SceneElement,
  builder: VoxelGridBuilderLike,
  ctx: ElementSynthContext
): void {
  if (element.geometry.kind !== "cylinder") return;
  const [cx, baseY, cz] = element.geometry.center;
  const rx = Math.max(1.5, element.geometry.radiusX);
  const rz = Math.max(1.5, element.geometry.radiusZ);
  const height = Math.max(2, Math.round(element.geometry.height));
  const { palette } = ctx;

  const minX = Math.floor(cx - rx - 1);
  const maxX = Math.ceil(cx + rx + 1);
  const minZ = Math.floor(cz - rz - 1);
  const maxZ = Math.ceil(cz + rz + 1);

  const isInside = (x: number, z: number, scale = 1) => {
    const dx = (x - cx) / (rx * scale);
    const dz = (z - cz) / (rz * scale);
    return dx * dx + dz * dz <= 1.0;
  };

  for (let y = baseY; y < baseY + height; y++) {
    const isFloor = y === baseY;
    const isTop = y === baseY + height - 1;
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        if (!isInside(x, z)) continue;
        const interior =
          isInside(x + 1, z) &&
          isInside(x - 1, z) &&
          isInside(x, z + 1) &&
          isInside(x, z - 1);

        if (isFloor) {
          builder.set(x, y, z, palette.plinth);
        } else if (isTop) {
          if (!interior) {
            // Crenellation merlons on rim
            if ((x + z) % 2 === 0) {
              builder.set(x, y + 1, z, palette.plinth);
            }
          }
          builder.set(x, y, z, palette.porchPlank);
        } else if (!interior) {
          builder.set(x, y, z, y === baseY + 1 ? palette.plinth : palette.wallUpper);
        }
      }
    }
  }
}

function pointInPolygon(px: number, pz: number, verts: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const [xi, zi] = verts[i];
    const [xj, zj] = verts[j];
    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Arbitrary 2D polygon footprint extruded vertically.
 */
function synthesizePolygon(
  element: SceneElement,
  builder: VoxelGridBuilderLike,
  ctx: ElementSynthContext
): void {
  if (element.geometry.kind !== "polygon") return;
  const { baseY, height, vertices } = element.geometry;
  if (vertices.length < 3) return;
  const { palette } = ctx;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [vx, vz] of vertices) {
    if (vx < minX) minX = vx;
    if (vx > maxX) maxX = vx;
    if (vz < minZ) minZ = vz;
    if (vz > maxZ) maxZ = vz;
  }

  const x0 = Math.floor(minX);
  const x1 = Math.ceil(maxX);
  const z0 = Math.floor(minZ);
  const z1 = Math.ceil(maxZ);
  const h = Math.max(2, Math.round(height));

  for (let y = baseY; y < baseY + h; y++) {
    const isFloor = y === baseY;
    const isRoof = y === baseY + h - 1;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (!pointInPolygon(x + 0.5, z + 0.5, vertices)) continue;
        const onPerimeter =
          !pointInPolygon(x + 1.5, z + 0.5, vertices) ||
          !pointInPolygon(x - 0.5, z + 0.5, vertices) ||
          !pointInPolygon(x + 0.5, z + 1.5, vertices) ||
          !pointInPolygon(x + 0.5, z - 0.5, vertices);

        if (isFloor) {
          builder.set(x, y, z, palette.plinth);
        } else if (isRoof) {
          builder.set(x, y, z, palette.roofBlock);
        } else if (onPerimeter) {
          builder.set(x, y, z, y === baseY + 1 ? palette.plinth : palette.wallUpper);
        }
      }
    }
  }
}

/**
 * Polyline / curved spline wall or raised walkway primitive.
 */
function synthesizeSpline(
  element: SceneElement,
  builder: VoxelGridBuilderLike,
  ctx: ElementSynthContext
): void {
  if (element.geometry.kind !== "spline") return;
  const { points, width, height } = element.geometry;
  if (points.length < 2) return;
  const { palette } = ctx;
  const halfW = Math.max(0.5, width / 2);
  const h = Math.max(1, Math.round(height));

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0, z0] = points[i];
    const [x1, y1, z1] = points[i + 1];
    const dist = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const steps = Math.max(1, Math.ceil(dist * 2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + (x1 - x0) * t;
      const py = Math.round(y0 + (y1 - y0) * t);
      const pz = z0 + (z1 - z0) * t;
      const r = Math.ceil(halfW);
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dz * dz > halfW * halfW + 0.25) continue;
          for (let dy = 0; dy < h; dy++) {
            const block = dy === 0 ? palette.plinth : dy === h - 1 ? palette.roofBlock : palette.wallUpper;
            builder.set(Math.round(px + dx), py + dy, Math.round(pz + dz), block);
          }
        }
      }
    }
  }
}

/**
 * Freeform voxel stamp prefab (arbitrary size + block palette).
 */
function synthesizeVoxelStamp(
  element: SceneElement,
  builder: VoxelGridBuilderLike
): void {
  if (element.geometry.kind !== "voxel_stamp") return;
  const [ox, oy, oz] = element.geometry.origin;
  const [sx, sy, sz] = element.geometry.size;
  const { palette, data } = element.geometry;

  for (let y = 0; y < sy; y++) {
    for (let z = 0; z < sz; z++) {
      for (let x = 0; x < sx; x++) {
        const idx = data[(y * sz + z) * sx + x];
        if (!idx) continue;
        const state = palette[idx];
        if (!state || state.id === "minecraft:air") continue;
        builder.set(ox + x, oy + y, oz + z, state.id, state.props);
      }
    }
  }
}

registerElementSynthesizer("box", synthesizeBox);
registerElementSynthesizer("cylinder", synthesizeCylinder);
registerElementSynthesizer("polygon", synthesizePolygon);
registerElementSynthesizer("spline", synthesizeSpline);
registerElementSynthesizer("voxel_stamp", synthesizeVoxelStamp);

export function synthesizeSceneElements(
  elements: SceneElement[],
  builder: VoxelGridBuilderLike,
  ctx: ElementSynthContext
): void {
  for (const el of elements) {
    const synth = SYNTHESIZER_REGISTRY.get(el.geometry.kind);
    if (synth) {
      synth(el, builder, ctx);
    }
  }
}
