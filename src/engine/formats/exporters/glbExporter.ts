import { encodeRgbaToPng } from "@/engine/blocks/pngEncoder";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";
import { meshVoxelGrid } from "@/engine/meshing/voxelMesher";
import { ExporterContext, ExporterPlugin } from "@/engine/core/types";

function pad4(n: number): number {
  return (n + 3) & ~3;
}

/**
 * Exports standard glTF 2.0 Binary (.glb) with meshed geometry and embedded nearest-filtered PNG atlas.
 */
export function exportGlb(ctx: ExporterContext): Uint8Array {
  const atlas = ctx.atlasData ?? buildProceduralAtlas();
  const mesh = meshVoxelGrid(ctx.grid, atlas.tileMap);
  const pngBytes = encodeRgbaToPng(atlas.rgba, atlas.width, atlas.height);

  // Center X/Z around 0 and keep Y >= 0 for convenient 3D viewer import
  const cx = ctx.grid.min[0] + ctx.grid.size[0] / 2;
  const cz = ctx.grid.min[2] + ctx.grid.size[2] / 2;
  const cy = ctx.grid.min[1];

  const posCount = mesh.positions.length / 3;
  const positions = new Float32Array(mesh.positions.length);
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < posCount; i++) {
    const px = mesh.positions[i * 3] - cx;
    const py = mesh.positions[i * 3 + 1] - cy;
    const pz = mesh.positions[i * 3 + 2] - cz;
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (pz < minZ) minZ = pz;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
    if (pz > maxZ) maxZ = pz;
  }

  if (posCount === 0) {
    minX = minY = minZ = 0;
    maxX = maxY = maxZ = 0;
  }

  // Flip V in UV for glTF (top-left origin)
  const uvs = new Float32Array(mesh.uvs.length);
  for (let i = 0; i < mesh.uvs.length; i += 2) {
    uvs[i] = mesh.uvs[i];
    uvs[i + 1] = 1 - mesh.uvs[i + 1];
  }

  const posBytes = new Uint8Array(positions.buffer);
  const normBytes = new Uint8Array(mesh.normals.buffer);
  const uvBytes = new Uint8Array(uvs.buffer);
  const idxBytes = new Uint8Array(mesh.indices.buffer);

  const posOffset = 0;
  const normOffset = pad4(posOffset + posBytes.byteLength);
  const uvOffset = pad4(normOffset + normBytes.byteLength);
  const idxOffset = pad4(uvOffset + uvBytes.byteLength);
  const imgOffset = pad4(idxOffset + idxBytes.byteLength);
  const binLen = pad4(imgOffset + pngBytes.byteLength);

  const binBuf = new Uint8Array(binLen);
  binBuf.set(posBytes, posOffset);
  binBuf.set(normBytes, normOffset);
  binBuf.set(uvBytes, uvOffset);
  binBuf.set(idxBytes, idxOffset);
  binBuf.set(pngBytes, imgOffset);

  const gltfJson = {
    asset: {
      version: "2.0",
      generator: "VoxelSmith glTF Exporter",
    },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: ctx.townName }],
    meshes: [
      {
        name: ctx.townName,
        primitives: [
          {
            attributes: {
              POSITION: 0,
              NORMAL: 1,
              TEXCOORD_0: 2,
            },
            indices: 3,
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name: "VoxelAtlas",
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicFactor: 0.0,
          roughnessFactor: 0.92,
        },
        alphaMode: "MASK",
        alphaCutoff: 0.5,
      },
    ],
    textures: [{ sampler: 0, source: 0 }],
    samplers: [
      {
        magFilter: 9728, // NEAREST
        minFilter: 9728, // NEAREST
        wrapS: 33071,
        wrapT: 33071,
      },
    ],
    images: [
      {
        bufferView: 4,
        mimeType: "image/png",
      },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: posOffset, byteLength: posBytes.byteLength, target: 34962 },
      { buffer: 0, byteOffset: normOffset, byteLength: normBytes.byteLength, target: 34962 },
      { buffer: 0, byteOffset: uvOffset, byteLength: uvBytes.byteLength, target: 34962 },
      { buffer: 0, byteOffset: idxOffset, byteLength: idxBytes.byteLength, target: 34963 },
      { buffer: 0, byteOffset: imgOffset, byteLength: pngBytes.byteLength },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126, // FLOAT
        count: posCount,
        type: "VEC3",
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
      },
      {
        bufferView: 1,
        componentType: 5126,
        count: posCount,
        type: "VEC3",
      },
      {
        bufferView: 2,
        componentType: 5126,
        count: posCount,
        type: "VEC2",
      },
      {
        bufferView: 3,
        componentType: 5125, // UNSIGNED_INT
        count: mesh.indices.length,
        type: "SCALAR",
      },
    ],
    buffers: [{ byteLength: binLen }],
  };

  const jsonRaw = new TextEncoder().encode(JSON.stringify(gltfJson));
  const jsonLen = pad4(jsonRaw.byteLength);
  const jsonPadded = new Uint8Array(jsonLen);
  jsonPadded.fill(0x20); // space pad per glTF spec
  jsonPadded.set(jsonRaw);

  const totalLength = 12 + 8 + jsonLen + 8 + binLen;
  const out = new Uint8Array(totalLength);
  const dv = new DataView(out.buffer);

  // Header
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true); // version 2
  dv.setUint32(8, totalLength, true);

  // JSON chunk
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
  out.set(jsonPadded, 20);

  // BIN chunk
  const binChunkOffset = 20 + jsonLen;
  dv.setUint32(binChunkOffset, binLen, true);
  dv.setUint32(binChunkOffset + 4, 0x004e4942, true); // 'BIN\0'
  out.set(binBuf, binChunkOffset + 8);

  return out;
}

export const glbExporterPlugin: ExporterPlugin = {
  id: "glb",
  label: "GLB",
  subtitle: ".glb 3D model",
  extension: "glb",
  mimeType: "model/gltf-binary",
  export: exportGlb,
};
