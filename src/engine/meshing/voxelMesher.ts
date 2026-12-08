import { BlockDefinition, getBlockDef, isBlockOpaque } from "@/engine/blocks/blockRegistry";
import { BlockState, Facing, MeshData, QuadRecord, VoxelGrid } from "@/engine/core/types";
import { getVoxelAt } from "@/engine/voxel/voxelGridBuilder";

interface BoxBounds {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  texOverride?: string;
}

function getStairBoxes(facing: Facing, half: string, shape: string): BoxBounds[] {
  const isTop = half === "top";
  const baseY0 = isTop ? 0.5 : 0;
  const baseY1 = isTop ? 1.0 : 0.5;
  const stepY0 = isTop ? 0 : 0.5;
  const stepY1 = isTop ? 0.5 : 1.0;

  const boxes: BoxBounds[] = [{ x0: 0, y0: baseY0, z0: 0, x1: 1, y1: baseY1, z1: 1 }];

  // Straight back-step
  const straightBox = (f: Facing): BoxBounds => {
    switch (f) {
      case "north":
        return { x0: 0, y0: stepY0, z0: 0, x1: 1, y1: stepY1, z1: 0.5 };
      case "south":
        return { x0: 0, y0: stepY0, z0: 0.5, x1: 1, y1: stepY1, z1: 1 };
      case "east":
        return { x0: 0.5, y0: stepY0, z0: 0, x1: 1, y1: stepY1, z1: 1 };
      case "west":
        return { x0: 0, y0: stepY0, z0: 0, x1: 0.5, y1: stepY1, z1: 1 };
    }
  };

  if (shape === "straight" || !shape) {
    boxes.push(straightBox(facing));
  } else if (shape === "outer_left" || shape === "outer_right") {
    // Quarter-block upper step
    const leftMap: Record<Facing, BoxBounds> = {
      north: { x0: 0, y0: stepY0, z0: 0, x1: 0.5, y1: stepY1, z1: 0.5 },
      south: { x0: 0.5, y0: stepY0, z0: 0.5, x1: 1, y1: stepY1, z1: 1 },
      east: { x0: 0.5, y0: stepY0, z0: 0, x1: 1, y1: stepY1, z1: 0.5 },
      west: { x0: 0, y0: stepY0, z0: 0.5, x1: 0.5, y1: stepY1, z1: 1 },
    };
    const rightMap: Record<Facing, BoxBounds> = {
      north: { x0: 0.5, y0: stepY0, z0: 0, x1: 1, y1: stepY1, z1: 0.5 },
      south: { x0: 0, y0: stepY0, z0: 0.5, x1: 0.5, y1: stepY1, z1: 1 },
      east: { x0: 0.5, y0: stepY0, z0: 0.5, x1: 1, y1: stepY1, z1: 1 },
      west: { x0: 0, y0: stepY0, z0: 0, x1: 0.5, y1: stepY1, z1: 0.5 },
    };
    boxes.push(shape === "outer_left" ? leftMap[facing] : rightMap[facing]);
  } else {
    // Inner corner: full straight + side extension
    boxes.push(straightBox(facing));
    const sideFacing: Facing =
      shape === "inner_left"
        ? facing === "north"
          ? "west"
          : facing === "west"
          ? "south"
          : facing === "south"
          ? "east"
          : "north"
        : facing === "north"
        ? "east"
        : facing === "east"
        ? "south"
        : facing === "south"
        ? "west"
        : "north";
    boxes.push(straightBox(sideFacing));
  }
  return boxes;
}

function getSubVoxelBoxes(state: BlockState, def: BlockDefinition): BoxBounds[] {
  const props = state.props ?? {};
  switch (def.shape) {
    case "full":
      return [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 }];
    case "stairs":
      return getStairBoxes(
        (props.facing as Facing | undefined) ?? "north",
        props.half ?? "bottom",
        props.shape ?? "straight"
      );
    case "slab":
      if (props.type === "double") {
        return [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 }];
      }
      return props.type === "top"
        ? [{ x0: 0, y0: 0.5, z0: 0, x1: 1, y1: 1, z1: 1 }]
        : [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 0.5, z1: 1 }];
    case "fence": {
      const boxes: BoxBounds[] = [{ x0: 0.375, y0: 0, z0: 0.375, x1: 0.625, y1: 1, z1: 0.625 }];
      const addArm = (x0: number, z0: number, x1: number, z1: number) => {
        boxes.push({ x0, y0: 0.75, z0, x1, y1: 0.9375, z1 });
        boxes.push({ x0, y0: 0.375, z0, x1, y1: 0.5625, z1 });
      };
      if (props.north === "true") addArm(0.4375, 0, 0.5625, 0.375);
      if (props.south === "true") addArm(0.4375, 0.625, 0.5625, 1);
      if (props.west === "true") addArm(0, 0.4375, 0.375, 0.5625);
      if (props.east === "true") addArm(0.625, 0.4375, 1, 0.5625);
      return boxes;
    }
    case "fence_gate": {
      const f = props.facing ?? "north";
      return f === "north" || f === "south"
        ? [
            { x0: 0, y0: 0.3125, z0: 0.4375, x1: 1, y1: 0.9375, z1: 0.5625 },
            { x0: 0, y0: 0, z0: 0.4375, x1: 0.125, y1: 1, z1: 0.5625 },
            { x0: 0.875, y0: 0, z0: 0.4375, x1: 1, y1: 1, z1: 0.5625 },
          ]
        : [
            { x0: 0.4375, y0: 0.3125, z0: 0, x1: 0.5625, y1: 0.9375, z1: 1 },
            { x0: 0.4375, y0: 0, z0: 0, x1: 0.5625, y1: 1, z1: 0.125 },
            { x0: 0.4375, y0: 0, z0: 0.875, x1: 0.5625, y1: 1, z1: 1 },
          ];
    }
    case "wall": {
      const boxes: BoxBounds[] = [{ x0: 0.25, y0: 0, z0: 0.25, x1: 0.75, y1: 1, z1: 0.75 }];
      if (props.north && props.north !== "none") {
        boxes.push({ x0: 0.3125, y0: 0, z0: 0, x1: 0.6875, y1: 0.875, z1: 0.25 });
      }
      if (props.south && props.south !== "none") {
        boxes.push({ x0: 0.3125, y0: 0, z0: 0.75, x1: 0.6875, y1: 0.875, z1: 1 });
      }
      if (props.west && props.west !== "none") {
        boxes.push({ x0: 0, y0: 0, z0: 0.3125, x1: 0.25, y1: 0.875, z1: 0.6875 });
      }
      if (props.east && props.east !== "none") {
        boxes.push({ x0: 0.75, y0: 0, z0: 0.3125, x1: 1, y1: 0.875, z1: 0.6875 });
      }
      return boxes;
    }
    case "trapdoor": {
      const f = props.facing ?? "north";
      const open = props.open === "true";
      if (!open) {
        return props.half === "top"
          ? [{ x0: 0, y0: 0.8125, z0: 0, x1: 1, y1: 1, z1: 1 }]
          : [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 0.1875, z1: 1 }];
      }
      switch (f) {
        case "north":
          return [{ x0: 0, y0: 0, z0: 0.8125, x1: 1, y1: 1, z1: 1 }];
        case "south":
          return [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 0.1875 }];
        case "west":
          return [{ x0: 0.8125, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 }];
        case "east":
        default:
          return [{ x0: 0, y0: 0, z0: 0, x1: 0.1875, y1: 1, z1: 1 }];
      }
    }
    case "door": {
      const f = props.facing ?? "north";
      switch (f) {
        case "north":
          return [{ x0: 0, y0: 0, z0: 0.8125, x1: 1, y1: 1, z1: 1 }];
        case "south":
          return [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 0.1875 }];
        case "west":
          return [{ x0: 0.8125, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 }];
        case "east":
        default:
          return [{ x0: 0, y0: 0, z0: 0, x1: 0.1875, y1: 1, z1: 1 }];
      }
    }
    case "pane": {
      const boxes: BoxBounds[] = [{ x0: 0.4375, y0: 0, z0: 0.4375, x1: 0.5625, y1: 1, z1: 0.5625 }];
      if (props.north === "true") boxes.push({ x0: 0.4375, y0: 0, z0: 0, x1: 0.5625, y1: 1, z1: 0.4375 });
      if (props.south === "true") boxes.push({ x0: 0.4375, y0: 0, z0: 0.5625, x1: 0.5625, y1: 1, z1: 1 });
      if (props.west === "true") boxes.push({ x0: 0, y0: 0, z0: 0.4375, x1: 0.4375, y1: 1, z1: 0.5625 });
      if (props.east === "true") boxes.push({ x0: 0.5625, y0: 0, z0: 0.4375, x1: 1, y1: 1, z1: 0.5625 });
      return boxes;
    }
    case "lantern": {
      const yOff = props.hanging === "true" ? 0.125 : 0;
      return [
        { x0: 0.3125, y0: yOff, z0: 0.3125, x1: 0.6875, y1: yOff + 0.4375, z1: 0.6875 },
        { x0: 0.375, y0: yOff + 0.4375, z0: 0.375, x1: 0.625, y1: yOff + 0.5625, z1: 0.625 },
      ];
    }
    case "torch":
      return [{ x0: 0.4375, y0: 0, z0: 0.4375, x1: 0.5625, y1: 0.625, z1: 0.5625 }];
    case "flower_pot":
      return [
        { x0: 0.3125, y0: 0, z0: 0.3125, x1: 0.6875, y1: 0.375, z1: 0.6875 },
        { x0: 0.40625, y0: 0.375, z0: 0.40625, x1: 0.59375, y1: 0.75, z1: 0.59375 },
      ];
    case "decorated_pot":
      return [
        { x0: 0.125, y0: 0, z0: 0.125, x1: 0.875, y1: 0.75, z1: 0.875 },
        { x0: 0.25, y0: 0.75, z0: 0.25, x1: 0.75, y1: 0.9375, z1: 0.75 },
      ];
    default:
      return [];
  }
}

interface FaceSpec {
  dir: [number, number, number];
  corners: (b: BoxBounds) => Array<[number, number, number]>;
  uvFace: "top" | "bottom" | "side";
  faceShade: number;
}

const FACES: FaceSpec[] = [
  {
    // +Y top
    dir: [0, 1, 0],
    uvFace: "top",
    faceShade: 1.0,
    corners: (b) => [
      [b.x0, b.y1, b.z1],
      [b.x1, b.y1, b.z1],
      [b.x1, b.y1, b.z0],
      [b.x0, b.y1, b.z0],
    ],
  },
  {
    // -Y bottom
    dir: [0, -1, 0],
    uvFace: "bottom",
    faceShade: 0.58,
    corners: (b) => [
      [b.x0, b.y0, b.z0],
      [b.x1, b.y0, b.z0],
      [b.x1, b.y0, b.z1],
      [b.x0, b.y0, b.z1],
    ],
  },
  {
    // +X east
    dir: [1, 0, 0],
    uvFace: "side",
    faceShade: 0.76,
    corners: (b) => [
      [b.x1, b.y0, b.z1],
      [b.x1, b.y0, b.z0],
      [b.x1, b.y1, b.z0],
      [b.x1, b.y1, b.z1],
    ],
  },
  {
    // -X west
    dir: [-1, 0, 0],
    uvFace: "side",
    faceShade: 0.72,
    corners: (b) => [
      [b.x0, b.y0, b.z0],
      [b.x0, b.y0, b.z1],
      [b.x0, b.y1, b.z1],
      [b.x0, b.y1, b.z0],
    ],
  },
  {
    // +Z south
    dir: [0, 0, 1],
    uvFace: "side",
    faceShade: 0.86,
    corners: (b) => [
      [b.x0, b.y0, b.z1],
      [b.x1, b.y0, b.z1],
      [b.x1, b.y1, b.z1],
      [b.x0, b.y1, b.z1],
    ],
  },
  {
    // -Z north
    dir: [0, 0, -1],
    uvFace: "side",
    faceShade: 0.82,
    corners: (b) => [
      [b.x1, b.y0, b.z0],
      [b.x0, b.y0, b.z0],
      [b.x0, b.y1, b.z0],
      [b.x1, b.y1, b.z0],
    ],
  },
];

function computeVertexAo(
  grid: VoxelGrid,
  lx: number,
  ly: number,
  lz: number,
  nx: number,
  ny: number,
  nz: number,
  cx: number,
  cy: number,
  cz: number
): number {
  const sx = cx > 0.5 ? 1 : -1;
  const sy = cy > 0.5 ? 1 : -1;
  const sz = cz > 0.5 ? 1 : -1;

  const solid = (x: number, y: number, z: number) =>
    isBlockOpaque(getVoxelAt(grid, x, y, z)) ? 1 : 0;

  let side1 = 0;
  let side2 = 0;
  let corner = 0;

  if (ny !== 0) {
    side1 = solid(lx + sx, ly + ny, lz);
    side2 = solid(lx, ly + ny, lz + sz);
    corner = solid(lx + sx, ly + ny, lz + sz);
  } else if (nx !== 0) {
    side1 = solid(lx + nx, ly + sy, lz);
    side2 = solid(lx + nx, ly, lz + sz);
    corner = solid(lx + nx, ly + sy, lz + sz);
  } else {
    side1 = solid(lx + sx, ly, lz + nz);
    side2 = solid(lx, ly + sy, lz + nz);
    corner = solid(lx + sx, ly + sy, lz + nz);
  }

  const occ = side1 && side2 ? 3 : side1 + side2 + corner;
  return [1.0, 0.84, 0.68, 0.52][occ];
}

function nextPowerOfTwo(n: number): number {
  let p = 64;
  while (p < n) p *= 2;
  return p;
}

function propsEqual(
  a?: Record<string, string>,
  b?: Record<string, string>
): boolean {
  if (a === b) return true;
  if (!a || !b) {
    const ka = a ? Object.keys(a) : [];
    const kb = b ? Object.keys(b) : [];
    return ka.length === 0 && kb.length === 0;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

/**
 * Meshes a VoxelGrid with neighbor face culling, sub-voxel geometry,
 * smooth Minecraft vertex AO, and padded UV2 lightmap rectangles.
 * When `prevGrid` is supplied, only newly added or changed voxels get `popWeight = 1.0`.
 */
export function meshVoxelGrid(
  grid: VoxelGrid,
  tileMap: Record<string, [number, number, number, number]>,
  prevGrid?: VoxelGrid | null
): MeshData {
  const [sx, sy, sz] = grid.size;
  const [ox, oy, oz] = grid.min;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const mcAo: number[] = [];
  const faceShade: number[] = [];
  const emission: number[] = [];
  const voxelCenters: number[] = [];
  const popWeights: number[] = [];
  const indices: number[] = [];
  const quadMeta: Array<{
    cx: number;
    cy: number;
    cz: number;
    nx: number;
    ny: number;
    nz: number;
  }> = [];

  for (let ly = 0; ly < sy; ly++) {
    for (let lz = 0; lz < sz; lz++) {
      for (let lx = 0; lx < sx; lx++) {
        const state = getVoxelAt(grid, lx, ly, lz);
        if (state.id === "minecraft:air") continue;
        const wx = ox + lx;
        const wy = oy + ly;
        const wz = oz + lz;
        let popWeight = 1.0;
        if (prevGrid) {
          const prevState = getVoxelAt(
            prevGrid,
            wx - prevGrid.min[0],
            wy - prevGrid.min[1],
            wz - prevGrid.min[2]
          );
          if (prevState.id === state.id && propsEqual(prevState.props, state.props)) {
            popWeight = 0.0;
          }
        }
        const def = getBlockDef(state.id);
        const boxes = getSubVoxelBoxes(state, def);
        const emit = def.luminance / 15;
        const isFullCube = def.shape === "full" && def.isOpaque;

        for (const box of boxes) {
          for (const face of FACES) {
            const [nx, ny, nz] = face.dir;
            // Cull exterior faces of full opaque cubes touching another full opaque cube
            if (isFullCube) {
              const neighbor = getVoxelAt(grid, lx + nx, ly + ny, lz + nz);
              if (getBlockDef(neighbor.id).isOpaque) continue;
            }

            const texName =
              box.texOverride ??
              (face.uvFace === "top"
                ? def.textures.top ?? def.textures.all
                : face.uvFace === "bottom"
                ? def.textures.bottom ?? def.textures.all
                : def.textures.side ?? def.textures.all) ??
              "stone_bricks";
            const [u0, v0, u1, v1] = tileMap[texName] ?? tileMap["stone_bricks"];

            const corners = face.corners(box);
            const vBase = positions.length / 3;
            const aos: number[] = [];

            const quadUVs: Array<[number, number]> = [
              [u0, v0],
              [u1, v0],
              [u1, v1],
              [u0, v1],
            ];

            for (let ci = 0; ci < 4; ci++) {
              const [cx, cy, cz] = corners[ci];
              positions.push(ox + lx + cx, oy + ly + cy, oz + lz + cz);
              normals.push(nx, ny, nz);
              uvs.push(quadUVs[ci][0], quadUVs[ci][1]);
              const ao = computeVertexAo(grid, lx, ly, lz, nx, ny, nz, cx, cy, cz);
              aos.push(ao);
              mcAo.push(ao);
              faceShade.push(face.faceShade);
              emission.push(emit);
              voxelCenters.push(wx + 0.5, wy + 0.5, wz + 0.5);
              popWeights.push(popWeight);
            }

            // Flip quad diagonal to eliminate AO interpolation anisotropy
            if (aos[0] + aos[2] < aos[1] + aos[3]) {
              indices.push(vBase + 1, vBase + 2, vBase + 3, vBase + 1, vBase + 3, vBase + 0);
            } else {
              indices.push(vBase + 0, vBase + 1, vBase + 2, vBase + 0, vBase + 2, vBase + 3);
            }

            const centerX =
              ox + lx + (corners[0][0] + corners[1][0] + corners[2][0] + corners[3][0]) * 0.25;
            const centerY =
              oy + ly + (corners[0][1] + corners[1][1] + corners[2][1] + corners[3][1]) * 0.25;
            const centerZ =
              oz + lz + (corners[0][2] + corners[1][2] + corners[2][2] + corners[3][2]) * 0.25;
            quadMeta.push({
              cx: centerX,
              cy: centerY,
              cz: centerZ,
              nx,
              ny,
              nz,
            });
          }
        }
      }
    }
  }

  // Pack each quad into a 4x4 texel slot (inner 2x2 sampled, 1px gutter all around)
  const quadCount = quadMeta.length;
  const cols = Math.max(16, Math.ceil(Math.sqrt(Math.max(1, quadCount))));
  const slotSize = 4;
  const lightmapSize = nextPowerOfTwo(cols * slotSize);
  const slotsPerRow = Math.floor(lightmapSize / slotSize);

  const bakeUvs = new Float32Array(quadCount * 4 * 2);
  const quadRecords: QuadRecord[] = new Array(quadCount);

  for (let q = 0; q < quadCount; q++) {
    const sc = q % slotsPerRow;
    const sr = Math.floor(q / slotsPerRow);
    const tx = sc * slotSize + 1;
    const ty = sr * slotSize + 1;

    const bu0 = (tx + 0.25) / lightmapSize;
    const bu1 = (tx + 1.75) / lightmapSize;
    const bv0 = (ty + 0.25) / lightmapSize;
    const bv1 = (ty + 1.75) / lightmapSize;

    const base = q * 8;
    bakeUvs[base + 0] = bu0;
    bakeUvs[base + 1] = bv0;
    bakeUvs[base + 2] = bu1;
    bakeUvs[base + 3] = bv0;
    bakeUvs[base + 4] = bu1;
    bakeUvs[base + 5] = bv1;
    bakeUvs[base + 6] = bu0;
    bakeUvs[base + 7] = bv1;

    const m = quadMeta[q];
    quadRecords[q] = {
      ...m,
      uvRect: [tx, ty, 2, 2],
    };
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    bakeUvs,
    mcAo: new Float32Array(mcAo),
    faceShade: new Float32Array(faceShade),
    emission: new Float32Array(emission),
    voxelCenters: new Float32Array(voxelCenters),
    popWeights: new Float32Array(popWeights),
    indices: new Uint32Array(indices),
    quadCount,
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
    lightmapWidth: lightmapSize,
    lightmapHeight: lightmapSize,
    quadRecords,
  };
}
