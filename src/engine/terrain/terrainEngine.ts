import { hashCoords } from "@/engine/core/rng";
import { TerrainBrushSettings, TerrainConfig, TerrainSurfaceType, VoxelGridBuilderLike } from "@/engine/core/types";

export const DEFAULT_TERRAIN_SIZE = 48;
export type TerrainPresetId = "meadow" | "alpine" | "desert_dunes" | "flat";

const PRESET_DEFAULTS: Record<
  TerrainPresetId,
  {
    baseHeight: number;
    amplitude: number;
    frequency: number;
    octaves: number;
    waterLevel: number;
    defaultSurface: TerrainSurfaceType;
  }
> = {
  meadow: {
    baseHeight: 3,
    amplitude: 5,
    frequency: 0.055,
    octaves: 3,
    waterLevel: 2,
    defaultSurface: "grass",
  },
  alpine: {
    baseHeight: 4,
    amplitude: 14,
    frequency: 0.065,
    octaves: 4,
    waterLevel: 3,
    defaultSurface: "grass",
  },
  desert_dunes: {
    baseHeight: 3,
    amplitude: 6,
    frequency: 0.05,
    octaves: 2,
    waterLevel: 0,
    defaultSurface: "sand",
  },
  flat: {
    baseHeight: 3,
    amplitude: 0,
    frequency: 0.05,
    octaves: 1,
    waterLevel: 0,
    defaultSurface: "grass",
  },
};

function hash2D(ix: number, iz: number, seed: number): number {
  const h = hashCoords(seed, ix, 0, iz, 97);
  return (h & 0xffff) / 0xffff;
}

function smoothNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  const ab = a + (b - a) * ux;
  const cd = c + (d - c) * ux;
  return ab + (cd - ab) * uz;
}

function fbm2D(x: number, z: number, seed: number, octaves: number): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;

  const count = Math.max(1, Math.min(6, Math.round(octaves)));
  for (let i = 0; i < count; i++) {
    value += smoothNoise2D(x * freq, z * freq, seed + i * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }

  return norm > 0 ? value / norm : 0.5;
}

function clampHeight(h: number): number {
  return Math.max(1, Math.min(256, h));
}

function computeProceduralColumn(
  wx: number,
  wz: number,
  params: {
    baseHeight: number;
    seed: number;
    amplitude: number;
    frequency: number;
    octaves: number;
    waterLevel: number;
    defaultSurface: TerrainSurfaceType;
  }
): { height: number; surface: TerrainSurfaceType } {
  let height: number;
  if (params.amplitude <= 0) {
    height = clampHeight(params.baseHeight);
  } else {
    const n = fbm2D(
      wx * params.frequency,
      wz * params.frequency,
      params.seed,
      params.octaves
    );
    const raw = params.baseHeight + (n - 0.35) * params.amplitude * 1.45;
    height = clampHeight(Math.round(raw * 100) / 100);
  }

  let surface: TerrainSurfaceType = params.defaultSurface;
  if (params.defaultSurface === "sand") {
    surface = "sand";
  } else if (params.waterLevel > 0 && height <= params.waterLevel + 0.6) {
    surface = height < params.waterLevel - 0.5 ? "gravel" : "sand";
  } else if (height >= params.baseHeight + Math.max(8, params.amplitude * 0.72)) {
    surface = "snow";
  }

  return { height, surface };
}

function surfaceToBlockId(surface: TerrainSurfaceType): string {
  switch (surface) {
    case "grass":
      return "minecraft:grass_block";
    case "dirt":
      return "minecraft:dirt";
    case "stone":
      return "minecraft:stone";
    case "sand":
      return "minecraft:sand";
    case "snow":
      return "minecraft:snow_block";
    case "gravel":
      return "minecraft:gravel";
  }
}

function subsurfaceBlockId(surface: TerrainSurfaceType): string {
  switch (surface) {
    case "sand":
      return "minecraft:sandstone";
    case "stone":
    case "gravel":
      return "minecraft:stone";
    case "grass":
    case "dirt":
    case "snow":
    default:
      return "minecraft:dirt";
  }
}

export function generateProceduralTerrain(
  params: Partial<Omit<TerrainConfig, "heights" | "surfaces">> & {
    preset?: TerrainPresetId;
  } = {}
): TerrainConfig {
  const preset = params.preset ?? "meadow";
  const defaults = PRESET_DEFAULTS[preset];

  const sizeX = params.sizeX ?? DEFAULT_TERRAIN_SIZE;
  const sizeZ = params.sizeZ ?? DEFAULT_TERRAIN_SIZE;
  const originX = params.originX ?? -Math.floor(sizeX / 2);
  const originZ = params.originZ ?? -Math.floor(sizeZ / 2);
  const baseHeight = params.baseHeight ?? defaults.baseHeight;
  const seed = params.seed ?? 42197;
  const amplitude = params.amplitude ?? defaults.amplitude;
  const frequency = params.frequency ?? defaults.frequency;
  const octaves = params.octaves ?? defaults.octaves;
  const waterLevel = params.waterLevel ?? defaults.waterLevel;
  const defaultSurface = params.defaultSurface ?? defaults.defaultSurface;

  const total = sizeX * sizeZ;
  const heights = new Array<number>(total);
  const surfaces = new Array<TerrainSurfaceType>(total);

  for (let lz = 0; lz < sizeZ; lz++) {
    const wz = originZ + lz;
    for (let lx = 0; lx < sizeX; lx++) {
      const wx = originX + lx;
      const idx = lz * sizeX + lx;

      if (amplitude <= 0) {
        heights[idx] = clampHeight(baseHeight);
      } else {
        const n = fbm2D(wx * frequency, wz * frequency, seed, octaves);
        const raw = baseHeight + (n - 0.35) * amplitude * 1.45;
        heights[idx] = clampHeight(Math.round(raw * 100) / 100);
      }
    }
  }

  for (let lz = 0; lz < sizeZ; lz++) {
    for (let lx = 0; lx < sizeX; lx++) {
      const idx = lz * sizeX + lx;
      const h = heights[idx];

      if (preset === "desert_dunes" || defaultSurface === "sand") {
        surfaces[idx] = "sand";
        continue;
      }

      const hL = heights[lz * sizeX + Math.max(0, lx - 1)];
      const hR = heights[lz * sizeX + Math.min(sizeX - 1, lx + 1)];
      const hD = heights[Math.max(0, lz - 1) * sizeX + lx];
      const hU = heights[Math.min(sizeZ - 1, lz + 1) * sizeX + lx];
      const slope = Math.max(Math.abs(hR - hL), Math.abs(hU - hD)) * 0.5;

      if (waterLevel > 0 && h <= waterLevel + 0.6) {
        surfaces[idx] = h < waterLevel - 0.5 ? "gravel" : "sand";
      } else if (h >= baseHeight + Math.max(8, amplitude * 0.72)) {
        surfaces[idx] = "snow";
      } else if (slope >= 1.6) {
        surfaces[idx] = "stone";
      } else {
        surfaces[idx] = defaultSurface;
      }
    }
  }

  return {
    enabled: params.enabled ?? true,
    sizeX,
    sizeZ,
    originX,
    originZ,
    baseHeight,
    seed,
    amplitude,
    frequency,
    octaves,
    waterLevel,
    defaultSurface,
    heights,
    surfaces,
  };
}

export function createFlatTerrain(
  baseHeight = 3,
  defaultSurface: TerrainSurfaceType = "grass",
  size = DEFAULT_TERRAIN_SIZE
): TerrainConfig {
  return generateProceduralTerrain({
    preset: "flat",
    sizeX: size,
    sizeZ: size,
    baseHeight,
    amplitude: 0,
    waterLevel: 0,
    defaultSurface,
  });
}

export function sampleTerrainHeight(
  terrain: TerrainConfig | undefined,
  worldX: number,
  worldZ: number
): number {
  if (!terrain || !terrain.enabled) return 0;
  const lx = Math.floor(worldX) - terrain.originX;
  const lz = Math.floor(worldZ) - terrain.originZ;
  if (lx < 0 || lz < 0 || lx >= terrain.sizeX || lz >= terrain.sizeZ) {
    return 0;
  }
  const h = terrain.heights[lz * terrain.sizeX + lx] ?? terrain.baseHeight;
  return Math.max(1, Math.round(h));
}

export function getCellGroundY(
  terrain: TerrainConfig | undefined,
  cx: number,
  cz: number,
  cellSizeXZ: number
): number {
  if (!terrain || !terrain.enabled) return 0;
  const x0 = cx * cellSizeXZ;
  const z0 = cz * cellSizeXZ;

  let sum = 0;
  let count = 0;
  for (let dz = 0; dz < cellSizeXZ; dz++) {
    for (let dx = 0; dx < cellSizeXZ; dx++) {
      const lx = x0 + dx - terrain.originX;
      const lz = z0 + dz - terrain.originZ;
      if (lx >= 0 && lz >= 0 && lx < terrain.sizeX && lz < terrain.sizeZ) {
        sum += Math.max(1, Math.round(terrain.heights[lz * terrain.sizeX + lx]));
        count++;
      }
    }
  }

  if (count === 0) return 0;
  return Math.max(1, Math.round(sum / count));
}

export function expandTerrainToInclude(
  terrain: TerrainConfig,
  minWx: number,
  maxWx: number,
  minWz: number,
  maxWz: number
): TerrainConfig {
  const oldMaxX = terrain.originX + terrain.sizeX - 1;
  const oldMaxZ = terrain.originZ + terrain.sizeZ - 1;

  if (
    minWx >= terrain.originX &&
    maxWx <= oldMaxX &&
    minWz >= terrain.originZ &&
    maxWz <= oldMaxZ
  ) {
    return terrain;
  }

  const chunkStep = 16;
  const newOriginX =
    minWx < terrain.originX
      ? terrain.originX - Math.ceil((terrain.originX - minWx) / chunkStep) * chunkStep
      : terrain.originX;
  const newOriginZ =
    minWz < terrain.originZ
      ? terrain.originZ - Math.ceil((terrain.originZ - minWz) / chunkStep) * chunkStep
      : terrain.originZ;
  const newMaxX =
    maxWx > oldMaxX
      ? oldMaxX + Math.ceil((maxWx - oldMaxX) / chunkStep) * chunkStep
      : oldMaxX;
  const newMaxZ =
    maxWz > oldMaxZ
      ? oldMaxZ + Math.ceil((maxWz - oldMaxZ) / chunkStep) * chunkStep
      : oldMaxZ;

  const newSizeX = newMaxX - newOriginX + 1;
  const newSizeZ = newMaxZ - newOriginZ + 1;
  const newHeights = new Array<number>(newSizeX * newSizeZ);
  const newSurfaces = new Array<TerrainSurfaceType>(newSizeX * newSizeZ);

  for (let lz = 0; lz < newSizeZ; lz++) {
    const wz = newOriginZ + lz;
    const oldLz = wz - terrain.originZ;
    for (let lx = 0; lx < newSizeX; lx++) {
      const wx = newOriginX + lx;
      const oldLx = wx - terrain.originX;
      const newIdx = lz * newSizeX + lx;

      if (
        oldLx >= 0 &&
        oldLx < terrain.sizeX &&
        oldLz >= 0 &&
        oldLz < terrain.sizeZ
      ) {
        const oldIdx = oldLz * terrain.sizeX + oldLx;
        newHeights[newIdx] = terrain.heights[oldIdx];
        newSurfaces[newIdx] = terrain.surfaces[oldIdx];
      } else {
        const col = computeProceduralColumn(wx, wz, terrain);
        newHeights[newIdx] = col.height;
        newSurfaces[newIdx] = col.surface;
      }
    }
  }

  return {
    ...terrain,
    originX: newOriginX,
    originZ: newOriginZ,
    sizeX: newSizeX,
    sizeZ: newSizeZ,
    heights: newHeights,
    surfaces: newSurfaces,
  };
}

export function applyTerrainBrush(
  terrain: TerrainConfig,
  worldX: number,
  worldZ: number,
  brush: TerrainBrushSettings
): TerrainConfig {
  const radius = Math.max(1, brush.radius);
  const rCeil = Math.ceil(radius);
  const expanded = expandTerrainToInclude(
    terrain,
    Math.round(worldX) - rCeil,
    Math.round(worldX) + rCeil,
    Math.round(worldZ) - rCeil,
    Math.round(worldZ) + rCeil
  );

  const heights = [...expanded.heights];
  const surfaces = [...expanded.surfaces];

  const centerLx = Math.round(worldX) - expanded.originX;
  const centerLz = Math.round(worldZ) - expanded.originZ;
  const clampedCx = Math.max(0, Math.min(expanded.sizeX - 1, centerLx));
  const clampedCz = Math.max(0, Math.min(expanded.sizeZ - 1, centerLz));
  const targetFlatten =
    brush.flattenHeight ?? expanded.heights[clampedCz * expanded.sizeX + clampedCx];

  for (let dz = -rCeil; dz <= rCeil; dz++) {
    const lz = centerLz + dz;
    if (lz < 0 || lz >= expanded.sizeZ) continue;
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      const lx = centerLx + dx;
      if (lx < 0 || lx >= expanded.sizeX) continue;

      const dist = Math.hypot(dx, dz);
      if (dist > radius) continue;

      const t = 1 - dist / radius;
      const falloff = t * t * (3 - 2 * t);
      const idx = lz * expanded.sizeX + lx;

      if (brush.tool === "paint_surface") {
        if (falloff > 0.15) {
          surfaces[idx] = brush.surface;
        }
        continue;
      }

      if (brush.tool === "raise") {
        heights[idx] = clampHeight(heights[idx] + brush.strength * falloff);
      } else if (brush.tool === "lower") {
        heights[idx] = clampHeight(heights[idx] - brush.strength * falloff);
      } else if (brush.tool === "flatten") {
        const blend = Math.min(1, 0.55 * brush.strength * falloff);
        heights[idx] = clampHeight(
          heights[idx] + (targetFlatten - heights[idx]) * blend
        );
      } else if (brush.tool === "smooth") {
        let sum = 0;
        let cnt = 0;
        for (let oz = -1; oz <= 1; oz++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = lx + ox;
            const nz = lz + oz;
            if (nx >= 0 && nx < expanded.sizeX && nz >= 0 && nz < expanded.sizeZ) {
              sum += expanded.heights[nz * expanded.sizeX + nx];
              cnt++;
            }
          }
        }
        const avg = cnt > 0 ? sum / cnt : expanded.heights[idx];
        const blend = Math.min(1, 0.65 * brush.strength * falloff);
        heights[idx] = clampHeight(heights[idx] + (avg - heights[idx]) * blend);
      }
    }
  }

  return {
    ...expanded,
    heights,
    surfaces,
  };
}

export function voxelizeTerrain(
  terrain: TerrainConfig | undefined,
  builder: VoxelGridBuilderLike
): void {
  if (!terrain || !terrain.enabled) return;

  for (let lz = 0; lz < terrain.sizeZ; lz++) {
    const wz = terrain.originZ + lz;
    for (let lx = 0; lx < terrain.sizeX; lx++) {
      const wx = terrain.originX + lx;
      const idx = lz * terrain.sizeX + lx;

      const h = Math.max(1, Math.round(terrain.heights[idx] ?? terrain.baseHeight));
      const topY = h - 1;
      const surface = terrain.surfaces[idx] ?? terrain.defaultSurface;
      const topBlock = surfaceToBlockId(surface);
      const subBlock = subsurfaceBlockId(surface);

      for (let y = 0; y <= topY; y++) {
        if (y === topY) {
          builder.set(wx, y, wz, topBlock);
        } else if (y >= topY - 2) {
          builder.set(wx, y, wz, subBlock);
        } else {
          builder.set(wx, y, wz, "minecraft:stone");
        }
      }

      if (terrain.waterLevel > 0 && topY < terrain.waterLevel - 1) {
        for (let y = topY + 1; y < terrain.waterLevel; y++) {
          builder.set(wx, y, wz, "minecraft:water");
        }
      }
    }
  }
}
