import { isBlockOpaque } from "@/engine/blocks/blockRegistry";
import { hashCoords } from "@/engine/core/rng";
import { BakeResult, BakeStage, MeshData, VoxelGrid } from "@/engine/core/types";
import { getVoxelAt } from "@/engine/voxel/voxelGridBuilder";

// Matches VoxelDreamer's warm afternoon sun direction
const SUN_DIR: [number, number, number] = [
  0.64616234,
  0.57436653,
  0.50257071,
];

interface StageConfig {
  sunSamples: number;
  hemiSamples: number;
  aoSamples: number;
  contactRange: number;
}

const STAGE_CONFIGS: Record<Exclude<BakeStage, "none">, StageConfig> = {
  draft: { sunSamples: 2, hemiSamples: 4, aoSamples: 4, contactRange: 1.5 },
  quick: { sunSamples: 8, hemiSamples: 12, aoSamples: 8, contactRange: 2.0 },
  refined: { sunSamples: 24, hemiSamples: 24, aoSamples: 14, contactRange: 3.5 },
};

function normalize(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function buildOrthonormalBasis(
  nx: number,
  ny: number,
  nz: number
): [[number, number, number], [number, number, number]] {
  const up: [number, number, number] = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const tx = up[1] * nz - up[2] * ny;
  const ty = up[2] * nx - up[0] * nz;
  const tz = up[0] * ny - up[1] * nx;
  const t = normalize(tx, ty, tz);
  const bx = ny * t[2] - nz * t[1];
  const by = nz * t[0] - nx * t[2];
  const bz = nx * t[1] - ny * t[0];
  return [t, normalize(bx, by, bz)];
}

/**
 * Fast Amanatides-Woo 3D DDA voxel raytracer against opaque VoxelGrid blocks.
 * Returns distance to first hit, or -1 if unobstructed up to maxDist.
 */
function traceVoxelRay(
  grid: VoxelGrid,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number
): number {
  const [minX, minY, minZ] = grid.min;
  const [sx, sy, sz] = grid.size;

  // Transform origin into local grid coordinates
  const lx = ox - minX;
  const ly = oy - minY;
  const lz = oz - minZ;

  let vx = Math.floor(lx);
  let vy = Math.floor(ly);
  let vz = Math.floor(lz);

  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;
  const stepZ = dz >= 0 ? 1 : -1;

  const invX = Math.abs(dx) > 1e-6 ? Math.abs(1 / dx) : 1e9;
  const invY = Math.abs(dy) > 1e-6 ? Math.abs(1 / dy) : 1e9;
  const invZ = Math.abs(dz) > 1e-6 ? Math.abs(1 / dz) : 1e9;

  let tMaxX = (dx >= 0 ? vx + 1 - lx : lx - vx) * invX;
  let tMaxY = (dy >= 0 ? vy + 1 - ly : ly - vy) * invY;
  let tMaxZ = (dz >= 0 ? vz + 1 - lz : lz - vz) * invZ;

  let t = 0;
  const maxSteps = Math.ceil(maxDist * 3) + 4;

  for (let step = 0; step < maxSteps; step++) {
    if (t > maxDist) return -1;

    // Ground plane blocks downward rays below y = 0
    if (vy < 0 && dy < 0) return t;

    if (vx >= 0 && vx < sx && vy >= 0 && vy < sy && vz >= 0 && vz < sz) {
      if (step > 0 && isBlockOpaque(getVoxelAt(grid, vx, vy, vz))) {
        return t;
      }
    } else if (
      (vx < 0 && stepX < 0) ||
      (vx >= sx && stepX > 0) ||
      (vy < 0 && stepY < 0) ||
      (vy >= sy && stepY > 0) ||
      (vz < 0 && stepZ < 0) ||
      (vz >= sz && stepZ > 0)
    ) {
      // Outside grid bounds and moving away
      return -1;
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        t = tMaxX;
        vx += stepX;
        tMaxX += invX;
      } else {
        t = tMaxZ;
        vz += stepZ;
        tMaxZ += invZ;
      }
    } else {
      if (tMaxY < tMaxZ) {
        t = tMaxY;
        vy += stepY;
        tMaxY += invY;
      } else {
        t = tMaxZ;
        vz += stepZ;
        tMaxZ += invZ;
      }
    }
  }
  return -1;
}

function hemisphereSample(
  nx: number,
  ny: number,
  nz: number,
  t: [number, number, number],
  b: [number, number, number],
  u1: number,
  u2: number
): [number, number, number] {
  const phi = u1 * Math.PI * 2;
  const cosTheta = Math.sqrt(u2);
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
  const lx = Math.cos(phi) * sinTheta;
  const ly = Math.sin(phi) * sinTheta;
  const lz = cosTheta;
  return normalize(
    t[0] * lx + b[0] * ly + nx * lz,
    t[1] * lx + b[1] * ly + ny * lz,
    t[2] * lx + b[2] * ly + nz * lz
  );
}

/**
 * Progressive voxel DDA raytrace baker generating both presentation-light
 * and ground-light RGBA buffers. Checks `isCancelled()` periodically so UI clicks never wait.
 */
export function bakeVoxelLighting(
  grid: VoxelGrid,
  mesh: MeshData,
  stage: Exclude<BakeStage, "none">,
  isCancelled: () => boolean = () => false
): BakeResult | null {
  const cfg = STAGE_CONFIGS[stage];
  const w = mesh.lightmapWidth;
  const h = mesh.lightmapHeight;
  const presentationLight = new Uint8ClampedArray(w * h * 4);
  const maxRayDist = Math.max(grid.size[0], grid.size[1], grid.size[2]) + 12;

  const [sunT, sunB] = buildOrthonormalBasis(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]);

  for (let qi = 0; qi < mesh.quadRecords.length; qi++) {
    if ((qi & 127) === 0 && isCancelled()) return null;

    const q = mesh.quadRecords[qi];
    const ox = q.cx + q.nx * 0.04;
    const oy = q.cy + q.ny * 0.04;
    const oz = q.cz + q.nz * 0.04;

    const sunDot = q.nx * SUN_DIR[0] + q.ny * SUN_DIR[1] + q.nz * SUN_DIR[2];
    let sunVis = 0;
    if (sunDot > 0) {
      let lit = 0;
      for (let s = 0; s < cfg.sunSamples; s++) {
        const j1 = ((hashCoords(s + 11, q.cx * 7, q.cy * 7, q.cz * 7) & 255) / 255 - 0.5) * 0.08;
        const j2 = ((hashCoords(s + 37, q.cx * 7, q.cy * 7, q.cz * 7) & 255) / 255 - 0.5) * 0.08;
        const dir = normalize(
          SUN_DIR[0] + sunT[0] * j1 + sunB[0] * j2,
          SUN_DIR[1] + sunT[1] * j1 + sunB[1] * j2,
          SUN_DIR[2] + sunT[2] * j1 + sunB[2] * j2
        );
        if (traceVoxelRay(grid, ox, oy, oz, dir[0], dir[1], dir[2], maxRayDist) < 0) {
          lit++;
        }
      }
      sunVis = (lit / cfg.sunSamples) * Math.min(1, sunDot * 1.15);
    }

    const [nt, nb] = buildOrthonormalBasis(q.nx, q.ny, q.nz);
    let skyOpen = 0;
    let aoAccum = 0;
    for (let s = 0; s < cfg.hemiSamples; s++) {
      const u1 = ((s + 0.5) / cfg.hemiSamples + (hashCoords(s, qi, 1, 2) & 63) / 4096) % 1;
      const u2 = ((hashCoords(s + 97, qi, 3, 4) & 255) + 0.5) / 256;
      const dir = hemisphereSample(q.nx, q.ny, q.nz, nt, nb, u1, u2);
      const hit = traceVoxelRay(grid, ox, oy, oz, dir[0], dir[1], dir[2], maxRayDist);
      if (hit < 0) {
        skyOpen++;
        aoAccum += 1;
      } else {
        aoAccum += Math.min(1, hit / cfg.contactRange);
      }
    }

    const skyVis = (skyOpen / cfg.hemiSamples) * (q.ny < -0.5 ? 0.35 : 0.72 + 0.28 * Math.max(0, q.ny));
    const contactAo = aoAccum / cfg.hemiSamples;

    const r = Math.round(Math.max(0, Math.min(1, sunVis)) * 255);
    const g = Math.round(Math.max(0, Math.min(1, skyVis)) * 255);
    const b = Math.round(Math.max(0, Math.min(1, contactAo)) * 255);

    const [ux, uy, uw, uh] = q.uvRect;
    // Fill 2x2 inner texels plus 1px gutter ring so bilinear filtering never samples black!
    for (let py = uy - 1; py <= uy + uh; py++) {
      for (let px = ux - 1; px <= ux + uw; px++) {
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const idx = (py * w + px) * 4;
        presentationLight[idx] = r;
        presentationLight[idx + 1] = g;
        presentationLight[idx + 2] = b;
        presentationLight[idx + 3] = 255;
      }
    }
  }

  // Bake meadow ground shadow & AO lightmap
  const pad = 10;
  const gMinX = grid.min[0] - pad;
  const gMinZ = grid.min[2] - pad;
  const gMaxX = grid.max[0] + 1 + pad;
  const gMaxZ = grid.max[2] + 1 + pad;

  const spanX = Math.max(16, gMaxX - gMinX);
  const spanZ = Math.max(16, gMaxZ - gMinZ);
  const res = stage === "draft" ? 1 : 2;
  const groundWidth = Math.min(192, Math.ceil(spanX * res));
  const groundHeight = Math.min(192, Math.ceil(spanZ * res));
  const groundLight = new Uint8ClampedArray(groundWidth * groundHeight * 4);

  const [upT, upB] = buildOrthonormalBasis(0, 1, 0);
  const groundHemiSamples = stage === "draft" ? 4 : stage === "quick" ? 8 : 14;

  for (let gz = 0; gz < groundHeight; gz++) {
    if ((gz & 15) === 0 && isCancelled()) return null;
    const wz = gMinZ + ((gz + 0.5) / groundHeight) * (gMaxZ - gMinZ);
    for (let gx = 0; gx < groundWidth; gx++) {
      const wx = gMinX + ((gx + 0.5) / groundWidth) * (gMaxX - gMinX);
      const oy = 0.08;

      const sunHit = traceVoxelRay(
        grid,
        wx,
        oy,
        wz,
        SUN_DIR[0],
        SUN_DIR[1],
        SUN_DIR[2],
        maxRayDist
      );
      const sunVis = sunHit < 0 ? 1 : 0;

      let ao = 0;
      for (let s = 0; s < groundHemiSamples; s++) {
        const u1 = ((s + 0.5) / groundHemiSamples + (hashCoords(s, gx, gz, 5) & 31) / 256) % 1;
        const u2 = ((hashCoords(s + 17, gx, gz, 9) & 127) + 0.5) / 128;
        const dir = hemisphereSample(0, 1, 0, upT, upB, u1, u2);
        const hit = traceVoxelRay(grid, wx, oy, wz, dir[0], dir[1], dir[2], 3.5);
        ao += hit < 0 ? 1 : Math.min(1, hit / 3.5);
      }
      ao /= groundHemiSamples;

      const idx = (gz * groundWidth + gx) * 4;
      groundLight[idx] = Math.round(sunVis * 255);
      groundLight[idx + 1] = Math.round(ao * 255);
      groundLight[idx + 2] = Math.round(ao * 255);
      groundLight[idx + 3] = 255;
    }
  }

  return {
    stage,
    presentationLight,
    lightmapWidth: w,
    lightmapHeight: h,
    groundLight,
    groundWidth,
    groundHeight,
    groundBounds: [gMinX, gMinZ, gMaxX, gMaxZ],
  };
}
