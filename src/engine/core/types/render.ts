/** Mesh, atlas and lightmap bake data passed from the engine to the renderer. */
export type BakeStage = 'none' | 'draft' | 'quick' | 'refined';

export interface ProceduralAtlasData {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  tileMap: Record<string, [number, number, number, number]>; // u0, v0, u1, v1
}

export interface QuadRecord {
  cx: number;
  cy: number;
  cz: number;
  nx: number;
  ny: number;
  nz: number;
  uvRect: [number, number, number, number]; // texel rect [x0, y0, w, h] inside presentationLight
}

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  bakeUvs: Float32Array;
  mcAo: Float32Array;
  faceShade: Float32Array;
  emission: Float32Array;
  voxelCenters: Float32Array;
  popWeights: Float32Array;
  indices: Uint32Array;
  quadCount: number;
  vertexCount: number;
  triangleCount: number;
  lightmapWidth: number;
  lightmapHeight: number;
  quadRecords: QuadRecord[];
}

export interface BakeResult {
  stage: Exclude<BakeStage, 'none'>;
  presentationLight: Uint8ClampedArray;
  lightmapWidth: number;
  lightmapHeight: number;
  groundLight: Uint8ClampedArray;
  groundWidth: number;
  groundHeight: number;
  groundBounds: [number, number, number, number]; // [minX, minZ, maxX, maxZ]
}
