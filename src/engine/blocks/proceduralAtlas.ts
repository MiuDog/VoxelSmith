import { hashCoords } from "@/engine/core/rng";
import { ProceduralAtlasData } from "@/engine/core/types";

export interface AtlasProvider {
  id: string;
  name: string;
  getAtlas(): ProceduralAtlasData;
}

const TILE_SIZE = 16;
const GRID_COLS = 16; // 16 * 16 = 256px width (supports 256 tiles!)
const ATLAS_WIDTH = TILE_SIZE * GRID_COLS; // 256
const ATLAS_HEIGHT = TILE_SIZE * GRID_COLS; // 256

type RGB = [number, number, number];
type RGBA = [number, number, number, number];

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function jitter(base: RGB, seed: number, x: number, y: number, spread: number): RGBA {
  const h = (hashCoords(seed, x, y, 0) & 255) / 255 - 0.5;
  const d = h * spread;
  return [
    clampByte(base[0] + d),
    clampByte(base[1] + d),
    clampByte(base[2] + d),
    255,
  ];
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

type TilePainter = (x: number, y: number) => RGBA;

function makePlanks(base: RGB, dark: RGB, light: RGB, seed: number): TilePainter {
  return (x, y) => {
    const row = Math.floor(y / 4);
    const localY = y % 4;
    const stagger = (row % 2) * 8;
    const isSeam = localY === 0 || (x + stagger) % 16 === 0;
    if (isSeam) return [...dark, 255];
    const grain = ((hashCoords(seed, x >> 1, y, row) & 31) / 31 - 0.5) * 14;
    const tint = localY === 1 ? mixRgb(base, light, 0.22) : base;
    return [
      clampByte(tint[0] + grain),
      clampByte(tint[1] + grain),
      clampByte(tint[2] + grain),
      255,
    ];
  };
}

function makeLogSide(bark: RGB, groove: RGB, seed: number): TilePainter {
  return (x, y) => {
    const streak = hashCoords(seed, x, y >> 1, 1) % 7;
    const col = streak < 2 ? groove : bark;
    return jitter(col, seed + 13, x, y, 16);
  };
}

function makeLogTop(ringA: RGB, ringB: RGB, bark: RGB, seed: number): TilePainter {
  return (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) {
      return jitter(bark, seed, x, y, 12);
    }
    const dx = Math.abs(x - 7.5);
    const dy = Math.abs(y - 7.5);
    const dist = Math.max(dx, dy);
    const ring = Math.floor(dist) % 2 === 0 ? ringA : ringB;
    return jitter(ring, seed + 3, x, y, 10);
  };
}

function makeStoneBricks(base: RGB, mortar: RGB, highlight: RGB, seed: number, mossy = false, cracked = false): TilePainter {
  return (x, y) => {
    const row = Math.floor(y / 4);
    const ly = y % 4;
    const offset = row % 2 === 0 ? 0 : 4;
    const lx = (x + offset) % 8;
    if (ly === 0 || lx === 0) {
      if (mossy && (hashCoords(seed, x, y, 9) % 5) === 0) {
        return [88, 124, 58, 255];
      }
      return jitter(mortar, seed, x, y, 10);
    }
    if (cracked && ((x === y && x > 3 && x < 12) || (x + y === 15 && x > 5 && x < 11))) {
      return jitter(mortar, seed + 2, x, y, 8);
    }
    if (mossy && (hashCoords(seed, x >> 1, y >> 1, 7) % 6) === 0) {
      return jitter([96, 134, 62], seed, x, y, 18);
    }
    const c = ly === 1 ? mixRgb(base, highlight, 0.25) : base;
    return jitter(c, seed, x, y, 16);
  };
}

function makeCobble(base: RGB, dark: RGB, light: RGB, seed: number): TilePainter {
  return (x, y) => {
    const cellX = Math.floor(x / 4);
    const cellY = Math.floor(y / 4);
    const lx = x % 4;
    const ly = y % 4;
    if (lx === 0 || ly === 0) return jitter(dark, seed, x, y, 10);
    const variant = hashCoords(seed, cellX, cellY, 3) % 3;
    const col = variant === 0 ? base : variant === 1 ? light : mixRgb(base, dark, 0.35);
    return jitter(col, seed, x, y, 16);
  };
}

function makeBricks(brick: RGB, mortar: RGB, seed: number): TilePainter {
  return (x, y) => {
    const row = Math.floor(y / 4);
    const ly = y % 4;
    const off = (row % 2) * 4;
    const lx = (x + off) % 8;
    if (ly === 0 || lx === 0) return jitter(mortar, seed, x, y, 8);
    const shade = ((hashCoords(seed, Math.floor((x + off) / 8), row, 2) % 5) - 2) * 8;
    return jitter([brick[0] + shade, brick[1] + shade * 0.6, brick[2] + shade * 0.5], seed, x, y, 14);
  };
}

function makeSandstoneSide(top: RGB, body: RGB, band: RGB, seed: number): TilePainter {
  return (x, y) => {
    if (y < 3) return jitter(top, seed, x, y, 10);
    if (y === 3 || y === 10) return jitter(band, seed, x, y, 10);
    return jitter(body, seed, x, y, 14);
  };
}

function makeCutSandstone(body: RGB, line: RGB, seed: number): TilePainter {
  return (x, y) => {
    if (y === 0 || y === 8 || x === 0 || x === 8) return jitter(line, seed, x, y, 8);
    return jitter(body, seed, x, y, 10);
  };
}

function makeChiseledSandstone(body: RGB, carve: RGB, seed: number): TilePainter {
  return (x, y) => {
    const border = x === 1 || x === 14 || y === 1 || y === 14;
    const glyph = x >= 5 && x <= 10 && y >= 5 && y <= 10 && (x === 5 || x === 10 || y === 5 || y === 10);
    if (border || glyph) return jitter(carve, seed, x, y, 8);
    return jitter(body, seed, x, y, 10);
  };
}

function makeWool(base: RGB, seed: number): TilePainter {
  return (x, y) => {
    const weave = ((x + y) % 2 === 0 ? 5 : -5) + ((hashCoords(seed, x, y, 4) % 9) - 4);
    return [
      clampByte(base[0] + weave),
      clampByte(base[1] + weave),
      clampByte(base[2] + weave),
      255,
    ];
  };
}

function makeTrapdoor(wood: RGB, dark: RGB, seed: number): TilePainter {
  return (x, y) => {
    if (x <= 1 || x >= 14 || y <= 1 || y >= 14) return jitter(dark, seed, x, y, 10);
    const inHole =
      (x >= 4 && x <= 6 && y >= 4 && y <= 11) ||
      (x >= 9 && x <= 11 && y >= 4 && y <= 11);
    if (inHole) return jitter(mixRgb(dark, [28, 20, 14], 0.5), seed, x, y, 8);
    return jitter(wood, seed, x, y, 12);
  };
}

function makeDoor(wood: RGB, dark: RGB, handle: RGB, seed: number): TilePainter {
  return (x, y) => {
    if (x === 0 || x === 15 || y === 0 || y === 15) return jitter(dark, seed, x, y, 8);
    if (x >= 11 && x <= 12 && y >= 7 && y <= 8) return [...handle, 255];
    if (x >= 3 && x <= 12 && (y === 3 || y === 12 || x === 3 || x === 12)) {
      return jitter(dark, seed, x, y, 8);
    }
    return jitter(wood, seed, x, y, 12);
  };
}

function makeGlassPane(tint: RGB, frame: RGB, alpha = 165): TilePainter {
  return (x, y) => {
    if (x === 0 || x === 15 || y === 0 || y === 15) return [...frame, 255];
    if ((x === y && x >= 3 && x <= 5) || (x === y + 1 && x >= 10 && x <= 12)) {
      return [245, 252, 255, 220];
    }
    return [tint[0], tint[1], tint[2], alpha];
  };
}

function makeLantern(): TilePainter {
  return (x, y) => {
    if (y <= 2 || y >= 13 || x <= 2 || x >= 13) return [52, 56, 62, 255];
    if (x >= 5 && x <= 10 && y >= 4 && y <= 11) {
      const core = x >= 6 && x <= 9 && y >= 6 && y <= 9;
      return core ? [255, 238, 165, 255] : [245, 178, 72, 255];
    }
    return [72, 76, 84, 255];
  };
}

function makePot(clay: RGB, rim: RGB, plant = false): TilePainter {
  return (x, y) => {
    if (plant && y < 6) {
      if (x >= 6 && x <= 9 && y >= 1 && y <= 3) return [214, 62, 48, 255];
      if (x >= 7 && x <= 8 && y >= 4 && y <= 5) return [82, 146, 56, 255];
    }
    if (y <= 7) return jitter(rim, 91, x, y, 10);
    return jitter(clay, 92, x, y, 12);
  };
}

function makeBarrelSide(wood: RGB, hoop: RGB, seed: number): TilePainter {
  return (x, y) => {
    if (y === 3 || y === 12) return jitter(hoop, seed, x, y, 8);
    const stave = x % 3 === 0 ? mixRgb(wood, [45, 30, 18], 0.3) : wood;
    return jitter(stave, seed, x, y, 12);
  };
}

function makeLeaves(seed: number): TilePainter {
  return (x, y) => {
    const n = hashCoords(seed, x, y, 5) % 5;
    if (n === 0) return [62, 102, 34, 255];
    if (n === 1) return [82, 132, 44, 255];
    if (n === 2) return [104, 152, 56, 255];
    return [74, 118, 40, 255];
  };
}

function makeHaySide(): TilePainter {
  return (x, y) => {
    if (y === 4 || y === 11) return [168, 56, 44, 255];
    return jitter([202, 172, 76], 33, x, y, 22);
  };
}

let cachedAtlas: ProceduralAtlasData | null = null;

export function buildProceduralAtlas(): ProceduralAtlasData {
  if (cachedAtlas) return cachedAtlas;

  const tiles: Array<[string, TilePainter]> = [
    ["stone_bricks", makeStoneBricks([132, 132, 128], [94, 94, 90], [156, 156, 150], 1)],
    ["cracked_stone_bricks", makeStoneBricks([128, 128, 124], [88, 88, 84], [150, 150, 145], 2, false, true)],
    ["mossy_stone_bricks", makeStoneBricks([126, 130, 122], [90, 94, 86], [148, 152, 144], 3, true, false)],
    ["deepslate_bricks", makeStoneBricks([74, 76, 82], [46, 48, 52], [94, 96, 102], 70)],
    ["deepslate_tiles", makeStoneBricks([60, 62, 68], [38, 40, 44], [78, 80, 86], 71)],
    ["mud_bricks", makeStoneBricks([144, 118, 92], [108, 86, 66], [164, 136, 108], 72)],
    ["tuff_bricks", makeStoneBricks([104, 108, 100], [74, 78, 70], [126, 130, 122], 73)],
    ["resin_bricks", makeBricks([198, 96, 44], [136, 60, 26], 74)],
    ["cobblestone", makeCobble([126, 124, 120], [88, 86, 84], [154, 152, 148], 4)],
    ["andesite", (x, y) => jitter([138, 138, 136], 5, x, y, 20)],
    ["bricks", makeBricks([156, 86, 68], [198, 192, 182], 6)],
    ["terracotta", (x, y) => jitter([154, 94, 68], 7, x, y, 12)],
    ["white_terracotta", (x, y) => jitter([214, 182, 166], 8, x, y, 10)],
    ["white_concrete", (x, y) => jitter([236, 232, 224], 9, x, y, 6)],
    ["white_concrete_powder", (x, y) => jitter([232, 227, 216], 10, x, y, 14)],
    ["light_gray_concrete", (x, y) => jitter([186, 188, 186], 52, x, y, 6)],
    ["gray_concrete", (x, y) => jitter([116, 120, 122], 53, x, y, 6)],
    ["lime_concrete", (x, y) => jitter([118, 180, 46], 156, x, y, 6)],
    ["smooth_stone", (x, y) => (y === 0 || x === 0 ? jitter([140, 142, 142], 54, x, y, 6) : jitter([168, 170, 168], 55, x, y, 10))],
    ["calcite", (x, y) => jitter([226, 224, 218], 11, x, y, 12)],

    ["grass_top", (x, y) => jitter([106, 158, 56], 56, x, y, 18)],
    ["grass_side", (x, y) => {
      const grassDepth = 3 + ((x * 5 + 3) % 3);
      return y < grassDepth ? jitter([106, 158, 56], 57, x, y, 16) : jitter([136, 98, 66], 58, x, y, 18);
    }],
    ["dirt", (x, y) => jitter([136, 98, 66], 59, x, y, 18)],
    ["stone", (x, y) => jitter([132, 134, 134], 60, x, y, 16)],
    ["sand", (x, y) => jitter([226, 212, 162], 61, x, y, 12)],
    ["gravel", (x, y) => jitter([142, 138, 134], 62, x, y, 26)],
    ["snow_block", (x, y) => jitter([242, 246, 250], 63, x, y, 8)],
    ["water", (x, y) => {
      const c = jitter([64, 124, 206], 64, x, y, 16);
      return [c[0], c[1], c[2], 195];
    }],

    ["sandstone_top", (x, y) => jitter([222, 204, 156], 12, x, y, 14)],
    ["sandstone_side", makeSandstoneSide([222, 204, 156], [212, 192, 142], [194, 170, 120], 13)],
    ["cut_sandstone", makeCutSandstone([216, 196, 148], [186, 164, 118], 14)],
    ["chiseled_sandstone", makeChiseledSandstone([216, 196, 148], [176, 150, 102], 15)],

    ["oak_log_side", makeLogSide([116, 90, 56], [84, 64, 38], 16)],
    ["oak_log_top", makeLogTop([174, 142, 92], [150, 118, 72], [108, 82, 50], 17)],
    ["stripped_oak_log_side", makeLogSide([178, 144, 92], [156, 124, 76], 18)],
    ["stripped_oak_log_top", makeLogTop([182, 148, 96], [160, 128, 80], [166, 134, 84], 19)],

    ["spruce_log_side", makeLogSide([72, 52, 34], [52, 36, 22], 20)],
    ["spruce_log_top", makeLogTop([126, 92, 58], [108, 76, 46], [68, 48, 30], 21)],
    ["stripped_spruce_log_side", makeLogSide([122, 88, 56], [104, 74, 46], 22)],
    ["stripped_spruce_log_top", makeLogTop([128, 94, 60], [112, 80, 50], [116, 84, 52], 23)],

    ["dark_oak_log_side", makeLogSide([62, 46, 30], [42, 30, 18], 24)],
    ["dark_oak_log_top", makeLogTop([94, 68, 42], [78, 56, 34], [54, 40, 26], 25)],
    ["stripped_dark_oak_log_side", makeLogSide([96, 70, 44], [78, 56, 34], 26)],
    ["stripped_dark_oak_log_top", makeLogTop([98, 72, 46], [82, 58, 36], [86, 62, 38], 27)],

    ["oak_planks", makePlanks([172, 136, 86], [126, 96, 56], [192, 156, 104], 28)],
    ["spruce_planks", makePlanks([122, 88, 54], [86, 58, 34], [142, 104, 66], 29)],
    ["dark_oak_planks", makePlanks([78, 52, 32], [52, 34, 20], [96, 66, 42], 30)],
    ["birch_planks", makePlanks([212, 198, 156], [174, 158, 118], [226, 214, 174], 65)],
    ["mangrove_log_side", makeLogSide([86, 56, 46], [58, 36, 28], 75)],
    ["mangrove_log_top", makeLogTop([126, 64, 52], [106, 52, 42], [80, 50, 40], 76)],
    ["mangrove_planks", makePlanks([122, 58, 48], [84, 38, 30], [142, 72, 60], 77)],
    ["mangrove_trapdoor", makeTrapdoor([120, 56, 46], [82, 36, 28], 78)],
    ["mangrove_door", makeDoor([120, 56, 46], [82, 36, 28], [66, 68, 72], 79)],
    ["cherry_log_side", makeLogSide([66, 46, 54], [46, 30, 36], 80)],
    ["cherry_log_top", makeLogTop([218, 168, 166], [192, 142, 140], [64, 44, 52], 81)],
    ["cherry_planks", makePlanks([226, 176, 172], [188, 138, 134], [240, 194, 190], 82)],
    ["cherry_trapdoor", makeTrapdoor([222, 172, 168], [182, 134, 130], 83)],
    ["cherry_door", makeDoor([222, 172, 168], [182, 134, 130], [74, 76, 80], 84)],
    ["bamboo_planks", makePlanks([198, 176, 86], [156, 136, 58], [216, 196, 108], 85)],
    ["pale_oak_log_side", makeLogSide([96, 94, 98], [66, 64, 68], 86)],
    ["pale_oak_log_top", makeLogTop([220, 214, 210], [196, 190, 186], [92, 90, 94], 87)],
    ["pale_oak_planks", makePlanks([226, 220, 216], [188, 182, 178], [238, 234, 230], 88)],
    ["pale_oak_trapdoor", makeTrapdoor([222, 216, 212], [184, 178, 174], 89)],
    ["pale_oak_door", makeDoor([222, 216, 212], [184, 178, 174], [84, 86, 90], 90)],

    ["white_wool", makeWool([236, 234, 228], 31)],
    ["light_gray_wool", makeWool([190, 190, 186], 66)],
    ["red_wool", makeWool([176, 56, 48], 32)],
    ["blue_wool", makeWool([62, 86, 162], 33)],
    ["yellow_wool", makeWool([222, 182, 62], 34)],
    ["green_wool", makeWool([84, 128, 52], 35)],
    ["orange_wool", makeWool([216, 122, 48], 36)],

    ["oak_trapdoor", makeTrapdoor([168, 132, 82], [118, 88, 50], 37)],
    ["spruce_trapdoor", makeTrapdoor([116, 82, 48], [76, 52, 28], 38)],
    ["dark_oak_trapdoor", makeTrapdoor([78, 52, 32], [48, 32, 18], 39)],
    ["birch_trapdoor", makeTrapdoor([208, 194, 152], [168, 152, 114], 67)],

    ["oak_door", makeDoor([166, 130, 80], [118, 88, 50], [66, 68, 72], 40)],
    ["spruce_door", makeDoor([114, 80, 48], [76, 52, 28], [66, 68, 72], 41)],
    ["dark_oak_door", makeDoor([76, 50, 30], [46, 30, 18], [202, 174, 94], 42)],
    ["birch_door", makeDoor([208, 194, 152], [168, 152, 114], [96, 98, 102], 68)],

    ["glass_pane", makeGlassPane([192, 224, 236], [136, 164, 176], 150)],
    ["brown_stained_glass_pane", makeGlassPane([122, 92, 66], [88, 66, 48], 180)],

    ["lantern", makeLantern()],
    ["torch", (x, y) => (y < 5 ? [255, 220, 110, 255] : [132, 94, 54, 255])],
    ["potted_poppy", makePot([146, 82, 56], [118, 64, 42], true)],
    ["flower_pot", makePot([146, 82, 56], [118, 64, 42], false)],
    ["decorated_pot", makePot([162, 94, 64], [132, 72, 48], false)],

    ["barrel_top", (x, y) => (x === 7 && y === 7 ? [54, 56, 60, 255] : makePlanks([146, 112, 72], [102, 76, 46], [166, 130, 86], 45)(x, y))],
    ["barrel_bottom", makePlanks([140, 108, 68], [98, 72, 42], [160, 124, 82], 46)],
    ["barrel_side", makeBarrelSide([146, 112, 72], [74, 76, 82], 47)],

    ["hay_top", (x, y) => jitter([204, 174, 78], 48, x, y, 20)],
    ["hay_side", makeHaySide()],
    ["bookshelf", (x, y) => (y === 0 || y === 15 || y === 7 || y === 8 ? makePlanks([172, 136, 86], [126, 96, 56], [192, 156, 104], 49)(x, y) : jitter(x % 3 === 0 ? [156, 64, 52] : x % 3 === 1 ? [68, 108, 146] : [192, 156, 72], 50, x, y, 16))],
    ["oak_leaves", makeLeaves(51)],
    ["air", () => [0, 0, 0, 0]],
  ];

  const rgba = new Uint8ClampedArray(ATLAS_WIDTH * ATLAS_HEIGHT * 4);
  const tileMap: Record<string, [number, number, number, number]> = {};

  // Inset UVs by 0.125 texel to eliminate neighbor tile bleeding
  const padU = 0.15 / ATLAS_WIDTH;
  const padV = 0.15 / ATLAS_HEIGHT;

  tiles.forEach(([name, painter], index) => {
    const col = index % GRID_COLS;
    const row = Math.floor(index / GRID_COLS);
    const ox = col * TILE_SIZE;
    const oy = row * TILE_SIZE;

    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        const [r, g, b, a] = painter(x, y);
        const px = ox + x;
        const py = oy + y;
        const i = (py * ATLAS_WIDTH + px) * 4;
        rgba[i] = r;
        rgba[i + 1] = g;
        rgba[i + 2] = b;
        rgba[i + 3] = a;
      }
    }

    const u0 = ox / ATLAS_WIDTH + padU;
    const u1 = (ox + TILE_SIZE) / ATLAS_WIDTH - padU;
    // Flip V for WebGL/Three.js (v=0 at bottom of image, v=1 at top)
    const vTop = 1 - (oy / ATLAS_HEIGHT + padV);
    const vBottom = 1 - ((oy + TILE_SIZE) / ATLAS_HEIGHT - padV);
    tileMap[name] = [u0, vBottom, u1, vTop];
  });

  cachedAtlas = {
    width: ATLAS_WIDTH,
    height: ATLAS_HEIGHT,
    rgba,
    tileMap,
  };
  return cachedAtlas;
}

export const defaultAtlasProvider: AtlasProvider = {
  id: "voxelsmith-procedural-16",
  name: "VoxelSmith Pastoral 16x16",
  getAtlas: buildProceduralAtlas,
};
