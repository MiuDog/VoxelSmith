import { gunzipSync } from "fflate";
import { NbtTagType, NbtValue, readNbt } from "@/engine/formats/nbt/nbtWriter";
import { createEmptyTownDocument } from "@/engine/document/macroGrid";
import { BlockState, SceneElement, TownDocument } from "@/engine/core/types";

function maybeGunzip(bytes: Uint8Array): Uint8Array {
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return gunzipSync(bytes);
  }
  return bytes;
}

function parseBlockStateKey(key: string): BlockState {
  const bracketIdx = key.indexOf("[");
  if (bracketIdx < 0) return { id: key };
  const id = key.slice(0, bracketIdx);
  const rawProps = key.slice(bracketIdx + 1, key.endsWith("]") ? -1 : undefined);
  const props: Record<string, string> = {};
  for (const part of rawProps.split(",")) {
    const eq = part.indexOf("=");
    if (eq > 0) {
      props[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    }
  }
  return Object.keys(props).length > 0 ? { id, props } : { id };
}

function decodeVarInts(bytes: Uint8Array, expectedCount: number): number[] {
  const out: number[] = [];
  let pos = 0;
  while (out.length < expectedCount && pos < bytes.length) {
    let val = 0;
    let shift = 0;
    while (pos < bytes.length) {
      const b = bytes[pos++];
      val |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    out.push(val);
  }
  return out;
}

function unpackLitematicaStates(
  longs: BigInt64Array,
  total: number,
  paletteLength: number
): number[] {
  const bitsPerEntry = Math.max(2, Math.ceil(Math.log2(Math.max(2, paletteLength))));
  const mask = (1n << BigInt(bitsPerEntry)) - 1n;
  const out = new Array<number>(total);
  for (let i = 0; i < total; i++) {
    const bitIndex = i * bitsPerEntry;
    const startLong = Math.floor(bitIndex / 64);
    const bitOffset = bitIndex % 64;
    if (startLong >= longs.length) {
      out[i] = 0;
      continue;
    }
    let v = BigInt.asUintN(64, longs[startLong]) >> BigInt(bitOffset);
    if (bitOffset + bitsPerEntry > 64 && startLong + 1 < longs.length) {
      const spilled = 64 - bitOffset;
      v |= BigInt.asUintN(64, longs[startLong + 1]) << BigInt(spilled);
    }
    out[i] = Number(v & mask);
  }
  return out;
}

function nbtInt(val: NbtValue | undefined, fallback = 0): number {
  if (!val) return fallback;
  if (val.type === NbtTagType.Int || val.type === NbtTagType.Short || val.type === NbtTagType.Byte) {
    return val.value;
  }
  return fallback;
}

function stripExt(filename: string): string {
  return filename
    .replace(/\.(voxelsmith\.json|json|schem|litematic|nbt)$/i, "")
    .trim() || "Imported Build";
}

function makeProjectId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `import-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function importSchem(baseName: string, nbtRoot: Record<string, NbtValue>): TownDocument {
  const sx = Math.max(1, nbtInt(nbtRoot.Width, 1));
  const sy = Math.max(1, nbtInt(nbtRoot.Height, 1));
  const sz = Math.max(1, nbtInt(nbtRoot.Length, 1));

  const paletteTag = nbtRoot.Palette;
  const blockDataTag = nbtRoot.BlockData;
  if (paletteTag?.type !== NbtTagType.Compound || blockDataTag?.type !== NbtTagType.ByteArray) {
    throw new Error("Invalid .schem file: missing Palette or BlockData.");
  }

  let maxIdx = 0;
  const entries: Array<[number, BlockState]> = [];
  for (const [key, val] of Object.entries(paletteTag.value)) {
    const idx = nbtInt(val, 0);
    if (idx > maxIdx) maxIdx = idx;
    entries.push([idx, parseBlockStateKey(key)]);
  }

  const palette: BlockState[] = Array.from({ length: maxIdx + 1 }, () => ({
    id: "minecraft:air",
  }));
  for (const [idx, state] of entries) {
    palette[idx] = state;
  }

  const rawBytes = new Uint8Array(
    blockDataTag.value.buffer,
    blockDataTag.value.byteOffset,
    blockDataTag.value.byteLength
  );
  const data = decodeVarInts(rawBytes, sx * sy * sz);

  const stamp: SceneElement = {
    id: "imported-schem",
    role: "imported_schematic",
    seed: 1,
    geometry: {
      kind: "voxel_stamp",
      origin: [0, 0, 0],
      size: [sx, sy, sz],
      palette,
      data,
    },
  };

  const doc = createEmptyTownDocument({
    id: makeProjectId(),
    name: baseName,
    styleId: "medieval",
    paletteId: "woodland",
  });
  doc.elements = [stamp];
  return doc;
}

function parsePaletteCompoundList(list: NbtValue[]): BlockState[] {
  return list.map((item) => {
    if (item.type !== NbtTagType.Compound) return { id: "minecraft:air" };
    const nameTag = item.value.Name;
    const id = nameTag?.type === NbtTagType.String ? nameTag.value : "minecraft:air";
    const propsTag = item.value.Properties;
    if (propsTag?.type === NbtTagType.Compound) {
      const props: Record<string, string> = {};
      for (const [k, v] of Object.entries(propsTag.value)) {
        if (v.type === NbtTagType.String) props[k] = v.value;
      }
      return Object.keys(props).length > 0 ? { id, props } : { id };
    }
    return { id };
  });
}

function importStructureNbt(baseName: string, nbtRoot: Record<string, NbtValue>): TownDocument {
  const sizeTag = nbtRoot.size;
  const paletteTag = nbtRoot.palette;
  const blocksTag = nbtRoot.blocks;
  if (
    sizeTag?.type !== NbtTagType.List ||
    sizeTag.value.length < 3 ||
    paletteTag?.type !== NbtTagType.List ||
    blocksTag?.type !== NbtTagType.List
  ) {
    throw new Error("Invalid .nbt structure file: missing size, palette, or blocks.");
  }

  const sx = Math.max(1, nbtInt(sizeTag.value[0], 1));
  const sy = Math.max(1, nbtInt(sizeTag.value[1], 1));
  const sz = Math.max(1, nbtInt(sizeTag.value[2], 1));
  const palette = parsePaletteCompoundList(paletteTag.value);
  const data = new Array<number>(sx * sy * sz).fill(0);

  for (const b of blocksTag.value) {
    if (b.type !== NbtTagType.Compound) continue;
    const pos = b.value.pos;
    const state = nbtInt(b.value.state, 0);
    if (pos?.type === NbtTagType.List && pos.value.length >= 3) {
      const x = nbtInt(pos.value[0], 0);
      const y = nbtInt(pos.value[1], 0);
      const z = nbtInt(pos.value[2], 0);
      if (x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz) {
        data[(y * sz + z) * sx + x] = state;
      }
    }
  }

  const doc = createEmptyTownDocument({
    id: makeProjectId(),
    name: baseName,
    styleId: "medieval",
    paletteId: "woodland",
  });
  doc.elements = [
    {
      id: "imported-nbt",
      role: "imported_structure",
      seed: 1,
      geometry: {
        kind: "voxel_stamp",
        origin: [0, 0, 0],
        size: [sx, sy, sz],
        palette,
        data,
      },
    },
  ];
  return doc;
}

function importLitematic(baseName: string, nbtRoot: Record<string, NbtValue>): TownDocument {
  const regionsTag = nbtRoot.Regions;
  if (regionsTag?.type !== NbtTagType.Compound) {
    throw new Error("Invalid .litematic file: missing Regions.");
  }
  const regionEntries = Object.values(regionsTag.value);
  const firstRegion = regionEntries.find((r) => r.type === NbtTagType.Compound);
  if (!firstRegion || firstRegion.type !== NbtTagType.Compound) {
    throw new Error("Invalid .litematic file: empty Regions.");
  }

  const sizeTag = firstRegion.value.Size;
  const palTag = firstRegion.value.BlockStatePalette;
  const statesTag = firstRegion.value.BlockStates;
  if (
    sizeTag?.type !== NbtTagType.Compound ||
    palTag?.type !== NbtTagType.List ||
    statesTag?.type !== NbtTagType.LongArray
  ) {
    throw new Error("Invalid .litematic region data.");
  }

  const sx = Math.max(1, Math.abs(nbtInt(sizeTag.value.x, 1)));
  const sy = Math.max(1, Math.abs(nbtInt(sizeTag.value.y, 1)));
  const sz = Math.max(1, Math.abs(nbtInt(sizeTag.value.z, 1)));
  const palette = parsePaletteCompoundList(palTag.value);
  const longs =
    statesTag.value instanceof BigInt64Array
      ? statesTag.value
      : BigInt64Array.from(statesTag.value);
  const data = unpackLitematicaStates(longs, sx * sy * sz, palette.length);

  const doc = createEmptyTownDocument({
    id: makeProjectId(),
    name: baseName,
    styleId: "medieval",
    paletteId: "woodland",
  });
  doc.elements = [
    {
      id: "imported-litematic",
      role: "imported_litematic",
      seed: 1,
      geometry: {
        kind: "voxel_stamp",
        origin: [0, 0, 0],
        size: [sx, sy, sz],
        palette,
        data,
      },
    },
  ];
  return doc;
}

/**
 * Imports a .json / .voxelsmith.json project OR a .schem / .litematic / .nbt
 * Minecraft blueprint into a TownDocument ready to edit & re-export in /build.
 */
export function importFileToTownDocument(
  filename: string,
  bytes: Uint8Array
): TownDocument {
  const lower = filename.toLowerCase();
  const baseName = stripExt(filename);

  if (lower.endsWith(".json")) {
    const text = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(text) as Partial<TownDocument>;
    if (!parsed || typeof parsed !== "object" || (!parsed.cells && !parsed.elements && !parsed.terrain)) {
      throw new Error("Invalid VoxelSmith JSON project file.");
    }
    const now = Date.now();
    return {
      id: makeProjectId(),
      name: parsed.name?.trim() || baseName,
      minecraftVersion: parsed.minecraftVersion ?? "1.21.4",
      styleId: parsed.styleId ?? "none",
      paletteId: parsed.paletteId,
      styleOverrides: parsed.styleOverrides,
      seed: typeof parsed.seed === "number" ? parsed.seed : 104729,
      gridConfig: parsed.gridConfig ?? { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
      cells: parsed.cells ?? {},
      elements: Array.isArray(parsed.elements) ? parsed.elements : [],
      terrain: parsed.terrain,
      structureGeneratorId: parsed.structureGeneratorId,
      season:
        parsed.season === "spring" ||
        parsed.season === "summer" ||
        parsed.season === "autumn" ||
        parsed.season === "winter"
          ? parsed.season
          : "summer",
      createdAt: parsed.createdAt ?? now,
      updatedAt: now,
    };
  }

  const raw = maybeGunzip(bytes);
  const parsed = readNbt(raw, "big");

  if (lower.endsWith(".schem") || "BlockData" in parsed.value) {
    return importSchem(baseName, parsed.value);
  }
  if (lower.endsWith(".litematic") || "Regions" in parsed.value) {
    return importLitematic(baseName, parsed.value);
  }
  if (lower.endsWith(".nbt") || "blocks" in parsed.value) {
    return importStructureNbt(baseName, parsed.value);
  }

  throw new Error(
    `Unsupported file format for "${filename}". Supported: .json, .schem, .litematic, .nbt`
  );
}

export function exportTownProjectJson(doc: TownDocument): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(doc, null, 2));
}
