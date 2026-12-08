/**
 * Tiny software renderer for scenario screenshots: draws a VoxelGrid region in isometric
 * projection with a z-buffer, flat colours (the average of each block's atlas tile) and
 * thin voxel outlines. No browser or GPU needed, so it runs in CI and in plain Node.
 *
 * Shapes are approximated by boxes: full blocks and stairs as cubes, slabs as half cubes,
 * fences / walls / panes as a post with arms toward their neighbours, doors and trapdoors
 * as thin plates, small decorations as small cubes.
 */
import type { BlockState, VoxelGrid } from "@/engine/core/types";
import { getBlockDef } from "@/engine/blocks/blockRegistry";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";

export type RGB = [number, number, number];

export interface Canvas {
  w: number;
  h: number;
  rgba: Uint8ClampedArray;
}

export function makeCanvas(w: number, h: number, bg: RGB = [246, 244, 239]): Canvas {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = bg[0];
    rgba[i * 4 + 1] = bg[1];
    rgba[i * 4 + 2] = bg[2];
    rgba[i * 4 + 3] = 255;
  }
  return { w, h, rgba };
}

export function blit(dst: Canvas, src: Canvas, ox: number, oy: number): void {
  for (let y = 0; y < src.h; y++) {
    const ty = oy + y;
    if (ty < 0 || ty >= dst.h) continue;
    for (let x = 0; x < src.w; x++) {
      const tx = ox + x;
      if (tx < 0 || tx >= dst.w) continue;
      const si = (y * src.w + x) * 4;
      const di = (ty * dst.w + tx) * 4;
      dst.rgba[di] = src.rgba[si];
      dst.rgba[di + 1] = src.rgba[si + 1];
      dst.rgba[di + 2] = src.rgba[si + 2];
      dst.rgba[di + 3] = 255;
    }
  }
}

export function fillRect(c: Canvas, x0: number, y0: number, w: number, h: number, col: RGB): void {
  for (let y = Math.max(0, y0); y < Math.min(c.h, y0 + h); y++)
    for (let x = Math.max(0, x0); x < Math.min(c.w, x0 + w); x++) {
      const i = (y * c.w + x) * 4;
      c.rgba[i] = col[0];
      c.rgba[i + 1] = col[1];
      c.rgba[i + 2] = col[2];
    }
}

export function frame(c: Canvas, x0: number, y0: number, w: number, h: number, t: number, col: RGB): void {
  fillRect(c, x0, y0, w, t, col);
  fillRect(c, x0, y0 + h - t, w, t, col);
  fillRect(c, x0, y0, t, h, col);
  fillRect(c, x0 + w - t, y0, t, h, col);
}

// ---------------------------------------------------------------------------
// 5×7 bitmap font (ASCII subset) for labels
// ---------------------------------------------------------------------------

const FONT: Record<string, string> = {
  "0": "01110 10001 10011 10101 11001 10001 01110",
  "1": "00100 01100 00100 00100 00100 00100 01110",
  "2": "01110 10001 00001 00010 00100 01000 11111",
  "3": "11110 00001 00001 01110 00001 00001 11110",
  "4": "00010 00110 01010 10010 11111 00010 00010",
  "5": "11111 10000 11110 00001 00001 10001 01110",
  "6": "00110 01000 10000 11110 10001 10001 01110",
  "7": "11111 00001 00010 00100 01000 01000 01000",
  "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00010 01100",
  A: "01110 10001 10001 11111 10001 10001 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11100 10010 10001 10001 10001 10010 11100",
  E: "11111 10000 10000 11110 10000 10000 11111",
  F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111",
  H: "10001 10001 10001 11111 10001 10001 10001",
  I: "01110 00100 00100 00100 00100 00100 01110",
  J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001",
  L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001",
  N: "10001 10001 11001 10101 10011 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101",
  R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110",
  T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 10101 01010",
  X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100",
  Z: "11111 00001 00010 00100 01000 10000 11111",
  "-": "00000 00000 00000 11111 00000 00000 00000",
  _: "00000 00000 00000 00000 00000 00000 11111",
  ".": "00000 00000 00000 00000 00000 01100 01100",
  ":": "00000 01100 01100 00000 01100 01100 00000",
  "/": "00001 00010 00010 00100 01000 01000 10000",
  "?": "01110 10001 00001 00010 00100 00000 00100",
  "!": "00100 00100 00100 00100 00100 00000 00100",
  "(": "00010 00100 01000 01000 01000 00100 00010",
  ")": "01000 00100 00010 00010 00010 00100 01000",
  "=": "00000 00000 11111 00000 11111 00000 00000",
  "#": "01010 01010 11111 01010 11111 01010 01010",
  " ": "00000 00000 00000 00000 00000 00000 00000",
};

export function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

export function drawText(c: Canvas, x: number, y: number, s: string, scale: number, col: RGB): void {
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const g = FONT[ch] ?? FONT["?"];
    const rows = g.split(" ");
    for (let r = 0; r < 7; r++) for (let k = 0; k < 5; k++) if (rows[r][k] === "1") fillRect(c, cx + k * scale, y + r * scale, scale, scale, col);
    cx += 6 * scale;
  }
}

// ---------------------------------------------------------------------------
// Block colours
// ---------------------------------------------------------------------------

const colourCache = new Map<string, { top: RGB; side: RGB }>();

function tileAverage(name: string | undefined): RGB | null {
  if (!name) return null;
  const atlas = buildProceduralAtlas();
  const uv = atlas.tileMap[name];
  if (!uv) return null;
  const x0 = Math.round(uv[0] * atlas.width);
  const x1 = Math.round(uv[2] * atlas.width);
  const y0 = Math.round((1 - uv[3]) * atlas.height);
  const y1 = Math.round((1 - uv[1]) * atlas.height);
  let r = 0,
    g = 0,
    b = 0,
    n = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * atlas.width + x) * 4;
      if (atlas.rgba[i + 3] < 128) continue;
      r += atlas.rgba[i];
      g += atlas.rgba[i + 1];
      b += atlas.rgba[i + 2];
      n++;
    }
  return n ? [r / n, g / n, b / n] : null;
}

export function blockColours(id: string): { top: RGB; side: RGB } {
  let c = colourCache.get(id);
  if (c) return c;
  const t = getBlockDef(id).textures;
  const side = tileAverage(t.side ?? t.all) ?? tileAverage(t.top) ?? [200, 0, 200];
  const top = tileAverage(t.top ?? t.all) ?? side;
  c = { top, side };
  colourCache.set(id, c);
  return c;
}

// ---------------------------------------------------------------------------
// Isometric z-buffer renderer
// ---------------------------------------------------------------------------

export interface VoxelBox {
  min: [number, number, number];
  max: [number, number, number];
}

export interface RenderOptions {
  /** World voxel region, inclusive. */
  region: VoxelBox;
  /** Pixels per voxel edge. */
  scale: number;
  /** 0: camera at +x +z (south-east); 1: rotated 180° (north-west). */
  view?: 0 | 1;
  /** Draw a ground plane at y = region.min.y − 1 with cell lines every `cellStride` voxels. */
  ground?: { cellStride: number };
  background?: RGB;
  /** Draw thin outlines on voxel faces (default: scale ≥ 4). */
  outlines?: boolean;
}

const C30 = Math.cos(Math.PI / 6);
const SHADE = { top: 1, x: 0.8, z: 0.64 };

type Shape = ReturnType<typeof getBlockDef>["shape"];
const POSTLIKE = new Set<Shape>(["fence", "wall", "pane", "fence_gate"]);

interface Grid {
  get(x: number, y: number, z: number): BlockState | undefined;
}

function gridAccess(grid: VoxelGrid): Grid {
  const [sx, sy, sz] = grid.size;
  const [mx, my, mz] = grid.min;
  return {
    get(x, y, z) {
      const ix = x - mx,
        iy = y - my,
        iz = z - mz;
      if (ix < 0 || iy < 0 || iz < 0 || ix >= sx || iy >= sy || iz >= sz) return undefined;
      const p = grid.data[(iy * sz + iz) * sx + ix];
      return p ? grid.palette[p] : undefined;
    },
  };
}

const isFull = (b: BlockState | undefined) => {
  if (!b) return false;
  const d = getBlockDef(b.id);
  return d.isOpaque && (d.shape === "full" || d.shape === "stairs");
};

/** Boxes (in unit-voxel local coordinates 0..1) approximating a block. */
function shapeBoxes(b: BlockState, g: Grid, x: number, y: number, z: number): Array<[number, number, number, number, number, number]> {
  const d = getBlockDef(b.id);
  const p = b.props ?? {};
  switch (d.shape) {
    case "slab":
      if (p.type === "double") return [[0, 0, 0, 1, 1, 1]];
      return p.type === "top" ? [[0, 0.5, 0, 1, 1, 1]] : [[0, 0, 0, 1, 0.5, 1]];
    case "trapdoor":
      return p.half === "top" ? [[0, 0.81, 0, 1, 1, 1]] : [[0, 0, 0, 1, 0.19, 1]];
    case "door": {
      const ns = p.facing === "north" || p.facing === "south";
      return ns ? [[0, 0, 0.4, 1, 1, 0.6]] : [[0.4, 0, 0, 0.6, 1, 1]];
    }
    case "lantern":
    case "torch":
    case "flower_pot":
    case "decorated_pot":
      return [[0.3, 0, 0.3, 0.7, 0.6, 0.7]];
    default:
      break;
  }
  if (POSTLIKE.has(d.shape)) {
    const t = d.shape === "pane" ? 0.06 : d.shape === "wall" ? 0.25 : 0.13;
    const out: Array<[number, number, number, number, number, number]> = [[0.5 - t, 0, 0.5 - t, 0.5 + t, 1, 0.5 + t]];
    const joins = (nb: BlockState | undefined) => !!nb && (isFull(nb) || POSTLIKE.has(getBlockDef(nb.id).shape));
    const a = d.shape === "fence" || d.shape === "fence_gate" ? [0.35, 0.9] : [0, d.shape === "wall" ? 0.8 : 1];
    const w = d.shape === "pane" ? t : t * 0.6;
    if (joins(g.get(x + 1, y, z))) out.push([0.5, a[0], 0.5 - w, 1, a[1], 0.5 + w]);
    if (joins(g.get(x - 1, y, z))) out.push([0, a[0], 0.5 - w, 0.5, a[1], 0.5 + w]);
    if (joins(g.get(x, y, z + 1))) out.push([0.5 - w, a[0], 0.5, 0.5 + w, a[1], 1]);
    if (joins(g.get(x, y, z - 1))) out.push([0.5 - w, a[0], 0, 0.5 + w, a[1], 0.5]);
    return out;
  }
  return [[0, 0, 0, 1, 1, 1]];
}

export function renderIso(grid: VoxelGrid, opts: RenderOptions): Canvas {
  const g = gridAccess(grid);
  const s = opts.scale;
  const view = opts.view ?? 0;
  const outlines = opts.outlines ?? s >= 4;
  const { min, max } = opts.region;
  const W = max[0] - min[0] + 1;
  const H = max[1] - min[1] + 1;
  const D = max[2] - min[2] + 1;
  const groundH = opts.ground ? 1 : 0;

  // Local coordinates: origin at region min (ground below at y = -1), view 1 mirrors x and z.
  const toLocalX = (x: number) => (view === 0 ? x - min[0] : max[0] - x);
  const toLocalZ = (z: number) => (view === 0 ? z - min[2] : max[2] - z);
  const sign = view === 0 ? 1 : -1;

  const pad = 4;
  const offX = Math.ceil(D * s * C30) + pad;
  const offY = Math.ceil(H * s) + pad;
  const cw = Math.ceil((W + D) * s * C30) + pad * 2;
  const ch = Math.ceil(((W + D) * s) / 2 + (H + groundH) * s) + pad * 2;
  const canvas = makeCanvas(cw, ch, opts.background);
  const depth = new Float32Array(cw * ch).fill(-Infinity);

  const plot = (px: number, py: number, dep: number, col: RGB, k: number) => {
    const i = py * cw + px;
    if (dep <= depth[i]) return;
    depth[i] = dep;
    const o = i * 4;
    canvas.rgba[o] = col[0] * k;
    canvas.rgba[o + 1] = col[1] * k;
    canvas.rgba[o + 2] = col[2] * k;
  };

  const line = 0.9 / s; // outline width in voxel units (~1 px)

  /** Draws the three camera-facing faces of a local box [x0,x1]×[y0,y1]×[z0,z1]. */
  const drawBox = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, top: RGB, side: RGB, faces: { t: boolean; x: boolean; z: boolean }) => {
    const sx = (x: number, z: number) => (x - z) * s * C30 + offX;
    const sy = (x: number, y: number, z: number) => ((x + z) * s) / 2 - y * s + offY;
    const pxMin = Math.max(0, Math.floor(sx(x0, z1)));
    const pxMax = Math.min(cw - 1, Math.ceil(sx(x1, z0)));
    const pyMin = Math.max(0, Math.floor(sy(x0, y1, z0)));
    const pyMax = Math.min(ch - 1, Math.ceil(sy(x1, y0, z1)));
    const edge = (u: number, u0: number, u1: number) => Math.min(u - u0, u1 - u);
    for (let py = pyMin; py <= pyMax; py++) {
      for (let px = pxMin; px <= pxMax; px++) {
        const a = (px + 0.5 - offX) / (s * C30); // x - z
        const b = (py + 0.5 - offY) / s; // (x+z)/2 - y
        if (faces.t) {
          const x = (a + 2 * (b + y1)) / 2;
          const z = x - a;
          if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
            const k = outlines && Math.min(edge(x, x0, x1), edge(z, z0, z1)) < line ? 0.86 : 1;
            plot(px, py, x + y1 + z, top, SHADE.top * k);
            continue;
          }
        }
        if (faces.x) {
          const z = x1 - a;
          const y = 0.5 * (x1 + z) - b;
          if (z >= z0 && z <= z1 && y >= y0 && y <= y1) {
            const k = outlines && Math.min(edge(z, z0, z1), edge(y, y0, y1)) < line ? 0.86 : 1;
            plot(px, py, x1 + y + z, side, SHADE.x * k);
            continue;
          }
        }
        if (faces.z) {
          const x = a + z1;
          const y = 0.5 * (x + z1) - b;
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
            const k = outlines && Math.min(edge(x, x0, x1), edge(y, y0, y1)) < line ? 0.86 : 1;
            plot(px, py, x + y + z1, side, SHADE.z * k);
          }
        }
      }
    }
  };

  if (opts.ground) {
    const st = opts.ground.cellStride;
    const base: RGB = [205, 211, 190];
    const lineCol: RGB = [168, 178, 150];
    for (let x = min[0]; x <= max[0]; x++)
      for (let z = min[2]; z <= max[2]; z++) {
        const onLine = ((x % st) + st) % st === 0 || ((z % st) + st) % st === 0;
        const col = onLine ? lineCol : base;
        const lx = toLocalX(x);
        const lz = toLocalZ(z);
        drawBox(lx, -1, lz, lx + 1, 0, lz + 1, col, col, { t: true, x: lx === W - 1, z: lz === D - 1 });
      }
  }

  for (let y = min[1]; y <= max[1]; y++)
    for (let z = min[2]; z <= max[2]; z++)
      for (let x = min[0]; x <= max[0]; x++) {
        const b = g.get(x, y, z);
        if (!b || b.id === "minecraft:air") continue;
        const full = isFull(b);
        const faces = full
          ? { t: !isFull(g.get(x, y + 1, z)), x: !isFull(g.get(x + sign, y, z)), z: !isFull(g.get(x, y, z + sign)) }
          : { t: true, x: true, z: true };
        if (!faces.t && !faces.x && !faces.z) continue;
        const { top, side } = blockColours(b.id);
        const lx = toLocalX(x);
        const lz = toLocalZ(z);
        const ly = y - min[1];
        for (const [ax, ay, az, bx, by, bz] of shapeBoxes(b, g, x, y, z)) {
          // Mirror the unit box for view 1.
          const [ux0, ux1] = view === 0 ? [ax, bx] : [1 - bx, 1 - ax];
          const [uz0, uz1] = view === 0 ? [az, bz] : [1 - bz, 1 - az];
          drawBox(lx + ux0, ly + ay, lz + uz0, lx + ux1, ly + by, lz + uz1, top, side, full ? faces : { t: true, x: true, z: true });
        }
      }
  return canvas;
}
