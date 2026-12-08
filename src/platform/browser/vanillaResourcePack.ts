import { unzipSync } from "fflate";
import { buildProceduralAtlas, MinecraftVersion } from "@/engine";

const TILE_SIZE = 16;

const ATLAS_TO_MC_TEXTURE: Record<string, string> = {
  stone_bricks: "stone_bricks",
  cracked_stone_bricks: "cracked_stone_bricks",
  mossy_stone_bricks: "mossy_stone_bricks",
  cobblestone: "cobblestone",
  andesite: "andesite",
  bricks: "bricks",
  terracotta: "terracotta",
  white_terracotta: "white_terracotta",
  white_concrete: "white_concrete",
  white_concrete_powder: "white_concrete_powder",
  light_gray_concrete: "light_gray_concrete",
  gray_concrete: "gray_concrete",
  lime_concrete: "lime_concrete",
  smooth_stone: "smooth_stone",
  calcite: "calcite",
  deepslate_bricks: "deepslate_bricks",
  deepslate_tiles: "deepslate_tiles",
  mud_bricks: "mud_bricks",
  tuff_bricks: "tuff_bricks",
  resin_bricks: "resin_bricks",
  sandstone_top: "sandstone_top",
  sandstone_side: "sandstone",
  cut_sandstone: "cut_sandstone",
  chiseled_sandstone: "chiseled_sandstone",
  oak_log_side: "oak_log",
  oak_log_top: "oak_log_top",
  stripped_oak_log_side: "stripped_oak_log",
  stripped_oak_log_top: "stripped_oak_log_top",
  spruce_log_side: "spruce_log",
  spruce_log_top: "spruce_log_top",
  stripped_spruce_log_side: "stripped_spruce_log",
  stripped_spruce_log_top: "stripped_spruce_log_top",
  dark_oak_log_side: "dark_oak_log",
  dark_oak_log_top: "dark_oak_log_top",
  stripped_dark_oak_log_side: "stripped_dark_oak_log",
  stripped_dark_oak_log_top: "stripped_dark_oak_log_top",
  mangrove_log_side: "mangrove_log",
  mangrove_log_top: "mangrove_log_top",
  cherry_log_side: "cherry_log",
  cherry_log_top: "cherry_log_top",
  pale_oak_log_side: "pale_oak_log",
  pale_oak_log_top: "pale_oak_log_top",
  oak_planks: "oak_planks",
  spruce_planks: "spruce_planks",
  dark_oak_planks: "dark_oak_planks",
  birch_planks: "birch_planks",
  mangrove_planks: "mangrove_planks",
  cherry_planks: "cherry_planks",
  bamboo_planks: "bamboo_planks",
  pale_oak_planks: "pale_oak_planks",
  white_wool: "white_wool",
  light_gray_wool: "light_gray_wool",
  red_wool: "red_wool",
  blue_wool: "blue_wool",
  yellow_wool: "yellow_wool",
  green_wool: "green_wool",
  orange_wool: "orange_wool",
  oak_trapdoor: "oak_trapdoor",
  spruce_trapdoor: "spruce_trapdoor",
  dark_oak_trapdoor: "dark_oak_trapdoor",
  birch_trapdoor: "birch_trapdoor",
  mangrove_trapdoor: "mangrove_trapdoor",
  cherry_trapdoor: "cherry_trapdoor",
  pale_oak_trapdoor: "pale_oak_trapdoor",
  oak_door: "oak_door_top",
  spruce_door: "spruce_door_top",
  dark_oak_door: "dark_oak_door_top",
  birch_door: "birch_door_top",
  mangrove_door: "mangrove_door_top",
  cherry_door: "cherry_door_top",
  pale_oak_door: "pale_oak_door_top",
  glass_pane: "glass",
  brown_stained_glass_pane: "brown_stained_glass",
  lantern: "lantern",
  torch: "torch",
  barrel_top: "barrel_top",
  barrel_bottom: "barrel_bottom",
  barrel_side: "barrel_side",
  hay_top: "hay_block_top",
  hay_side: "hay_block_side",
  bookshelf: "bookshelf",
  oak_leaves: "oak_leaves",
  stone: "stone",
  dirt: "dirt",
  sand: "sand",
  gravel: "gravel",
  snow_block: "snow",
};

export interface LoadedResourceAtlas {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  loadedCount: number;
  totalCount: number;
  source: "procedural" | "cdn" | "zip";
}

function drawTileIntoRgba(
  targetRgba: Uint8ClampedArray,
  atlasWidth: number,
  atlasHeight: number,
  uv: [number, number, number, number],
  bitmap: ImageBitmap | HTMLImageElement
): boolean {
  if (typeof document === "undefined") return false;
  const canvas = document.createElement("canvas");
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
  ctx.drawImage(bitmap, 0, 0, TILE_SIZE, TILE_SIZE);
  const imgData = ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;

  const col = Math.floor(uv[0] * (atlasWidth / TILE_SIZE));
  const rowFromTop = Math.floor((1 - uv[3]) * (atlasHeight / TILE_SIZE));
  const ox = col * TILE_SIZE;
  const oy = rowFromTop * TILE_SIZE;

  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const srcIdx = (y * TILE_SIZE + x) * 4;
      const dstIdx = ((oy + y) * atlasWidth + (ox + x)) * 4;
      targetRgba[dstIdx] = imgData[srcIdx];
      targetRgba[dstIdx + 1] = imgData[srcIdx + 1];
      targetRgba[dstIdx + 2] = imgData[srcIdx + 2];
      targetRgba[dstIdx + 3] = imgData[srcIdx + 3];
    }
  }
  return true;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function loadVanillaAtlasFromCdn(
  version: MinecraftVersion
): Promise<LoadedResourceAtlas> {
  const base = buildProceduralAtlas();
  const rgba = new Uint8ClampedArray(base.rgba);
  const entries = Object.entries(ATLAS_TO_MC_TEXTURE);
  const totalCount = entries.length;

  if (typeof window === "undefined" || typeof Image === "undefined") {
    return {
      rgba,
      width: base.width,
      height: base.height,
      loadedCount: 0,
      totalCount,
      source: "procedural",
    };
  }

  let loadedCount = 0;
  const batchSize = 12;
  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async ([atlasName, mcFile]) => {
        const uv = base.tileMap[atlasName];
        if (!uv) return;
        const url = `https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/${version}/assets/minecraft/textures/block/${mcFile}.png`;
        const img = await loadImage(url);
        if (img) {
          if (drawTileIntoRgba(rgba, base.width, base.height, uv, img)) loadedCount++;
        }
      })
    );
  }

  return {
    rgba,
    width: base.width,
    height: base.height,
    loadedCount,
    totalCount,
    source: loadedCount > 0 ? "cdn" : "procedural",
  };
}

export async function loadVanillaAtlasFromZip(
  zipBytes: Uint8Array
): Promise<LoadedResourceAtlas> {
  const base = buildProceduralAtlas();
  const rgba = new Uint8ClampedArray(base.rgba);
  const entries = Object.entries(ATLAS_TO_MC_TEXTURE);
  const totalCount = entries.length;

  const files = unzipSync(zipBytes);
  const byFileName = new Map<string, Uint8Array>();
  for (const [path, data] of Object.entries(files)) {
    const lower = path.toLowerCase();
    const marker = "assets/minecraft/textures/block/";
    const idx = lower.indexOf(marker);
    if (idx >= 0 && lower.endsWith(".png")) {
      const name = lower.slice(idx + marker.length, -4);
      byFileName.set(name, data);
    }
  }

  let loadedCount = 0;
  for (const [atlasName, mcFile] of entries) {
    const pngBytes = byFileName.get(mcFile);
    const uv = base.tileMap[atlasName];
    if (!pngBytes || !uv || typeof createImageBitmap === "undefined") continue;
    try {
      const copy = new Uint8Array(pngBytes.byteLength);
      copy.set(pngBytes);
      const blob = new Blob([copy.buffer], { type: "image/png" });
      const bitmap = await createImageBitmap(blob);
      const drawn = drawTileIntoRgba(rgba, base.width, base.height, uv, bitmap);
      bitmap.close();
      if (drawn) loadedCount++;
    } catch {
      // skip invalid png entry
    }
  }

  return {
    rgba,
    width: base.width,
    height: base.height,
    loadedCount,
    totalCount,
    source: "zip",
  };
}
