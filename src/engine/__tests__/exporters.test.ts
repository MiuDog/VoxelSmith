import { gunzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { formatBlockStateKey } from "@/engine/blocks/blockRegistry";
import { exportGlb } from "@/engine/formats/exporters/glbExporter";
import { exportLitematic } from "@/engine/formats/exporters/litematicExporter";
import { exportMcStructure } from "@/engine/formats/exporters/mcstructureExporter";
import { NbtTagType, readNbt } from "@/engine/formats/nbt/nbtWriter";
import { exportSchem } from "@/engine/formats/exporters/schemExporter";
import { exportStructureNbt } from "@/engine/formats/exporters/structureNbtExporter";
import { getExamplePreset } from "@/engine/presets/exampleTowns";
import { solveTown } from "@/engine/pipeline/solveTown";
import { ExporterContext } from "@/engine/core/types";

function decodeVarInts(bytes: Uint8Array, expectedCount: number): number[] {
  const out: number[] = [];
  let pos = 0;
  while (out.length < expectedCount && pos < bytes.length) {
    let val = 0;
    let shift = 0;
    while (true) {
      const b = bytes[pos++];
      val |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    out.push(val);
  }
  return out;
}

function unpackLitematica(
  longs: BigInt64Array,
  total: number,
  paletteLen: number
): number[] {
  const bitsPerEntry = Math.max(2, Math.ceil(Math.log2(Math.max(2, paletteLen))));
  const mask = (1n << BigInt(bitsPerEntry)) - 1n;
  const out = new Array<number>(total);
  for (let i = 0; i < total; i++) {
    const bitIndex = i * bitsPerEntry;
    const startLong = Math.floor(bitIndex / 64);
    const bitOffset = bitIndex % 64;
    let v = BigInt.asUintN(64, longs[startLong]) >> BigInt(bitOffset);
    if (bitOffset + bitsPerEntry > 64) {
      const spilled = 64 - bitOffset;
      v |= BigInt.asUintN(64, longs[startLong + 1]) << BigInt(spilled);
    }
    out[i] = Number(v & mask);
  }
  return out;
}

describe("Binary Exporters Round-Trip Validation", () => {
  const preset = getExamplePreset("woodland-house")!;
  const { grid } = solveTown(preset.document);
  const ctx: ExporterContext = {
    grid,
    townName: preset.title,
    styleId: preset.document.styleId,
    minecraftVersion: "1.21.4",
  };

  it("round-trips .schem (Sponge v2) with 100% block equality", () => {
    const gz = exportSchem(ctx);
    const nbtBytes = gunzipSync(gz);
    const parsed = readNbt(nbtBytes, "big");
    expect(parsed.name).toBe("Schematic");

    const width = parsed.value.Width;
    const height = parsed.value.Height;
    const length = parsed.value.Length;
    expect(width.type === NbtTagType.Short && width.value).toBe(grid.size[0]);
    expect(height.type === NbtTagType.Short && height.value).toBe(grid.size[1]);
    expect(length.type === NbtTagType.Short && length.value).toBe(grid.size[2]);

    const paletteTag = parsed.value.Palette;
    expect(paletteTag.type).toBe(NbtTagType.Compound);
    if (paletteTag.type !== NbtTagType.Compound) return;

    const reversePalette = new Map<number, string>();
    for (const [key, val] of Object.entries(paletteTag.value)) {
      if (val.type === NbtTagType.Int) reversePalette.set(val.value, key);
    }

    const blockDataTag = parsed.value.BlockData;
    expect(blockDataTag.type).toBe(NbtTagType.ByteArray);
    if (blockDataTag.type !== NbtTagType.ByteArray) return;

    const decoded = decodeVarInts(
      new Uint8Array(blockDataTag.value),
      grid.data.length
    );
    expect(decoded.length).toBe(grid.data.length);
    for (let i = 0; i < grid.data.length; i++) {
      expect(reversePalette.get(decoded[i])).toBe(
        formatBlockStateKey(grid.palette[grid.data[i]])
      );
    }
  });

  it("round-trips .litematic bit-packed LongArray with 100% block equality", () => {
    const gz = exportLitematic(ctx);
    const parsed = readNbt(gunzipSync(gz), "big");
    const regions = parsed.value.Regions;
    expect(regions.type).toBe(NbtTagType.Compound);
    if (regions.type !== NbtTagType.Compound) return;
    const main = regions.value.Main;
    expect(main.type).toBe(NbtTagType.Compound);
    if (main.type !== NbtTagType.Compound) return;

    const palList = main.value.BlockStatePalette;
    const statesTag = main.value.BlockStates;
    expect(palList.type).toBe(NbtTagType.List);
    expect(statesTag.type).toBe(NbtTagType.LongArray);
    if (palList.type !== NbtTagType.List || statesTag.type !== NbtTagType.LongArray) return;

    const unpacked = unpackLitematica(
      statesTag.value as BigInt64Array,
      grid.data.length,
      palList.value.length
    );
    for (let i = 0; i < grid.data.length; i++) {
      expect(unpacked[i]).toBe(grid.data[i]);
    }
  });

  it("round-trips Vanilla Java .nbt structure", () => {
    const gz = exportStructureNbt(ctx);
    const parsed = readNbt(gunzipSync(gz), "big");
    const size = parsed.value.size;
    const blocks = parsed.value.blocks;
    expect(size.type).toBe(NbtTagType.List);
    expect(blocks.type).toBe(NbtTagType.List);

    let nonAirCount = 0;
    for (let i = 0; i < grid.data.length; i++) {
      if (grid.data[i] !== 0) nonAirCount++;
    }
    if (blocks.type === NbtTagType.List) {
      expect(blocks.value.length).toBe(nonAirCount);
    }
  });

  it("round-trips Bedrock .mcstructure (Little-Endian NBT)", () => {
    const raw = exportMcStructure(ctx);
    const parsed = readNbt(raw, "little");
    const fv = parsed.value.format_version;
    expect(fv.type === NbtTagType.Int && fv.value).toBe(1);

    const structure = parsed.value.structure;
    expect(structure.type).toBe(NbtTagType.Compound);
    if (structure.type !== NbtTagType.Compound) return;

    const indices = structure.value.block_indices;
    expect(indices.type).toBe(NbtTagType.List);
    if (indices.type !== NbtTagType.List) return;
    const layer0 = indices.value[0];
    expect(layer0.type).toBe(NbtTagType.List);
    if (layer0.type === NbtTagType.List) {
      expect(layer0.value.length).toBe(grid.data.length);
    }
  });

  it("generates a valid glTF 2.0 .glb binary with embedded PNG atlas", () => {
    const glb = exportGlb(ctx);
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    expect(dv.getUint32(0, true)).toBe(0x46546c67); // 'glTF'
    expect(dv.getUint32(4, true)).toBe(2);
    expect(dv.getUint32(8, true)).toBe(glb.byteLength);

    const jsonLen = dv.getUint32(12, true);
    expect(dv.getUint32(16, true)).toBe(0x4e4f534a); // 'JSON'
    const jsonStr = new TextDecoder().decode(glb.subarray(20, 20 + jsonLen));
    const json = JSON.parse(jsonStr);
    expect(json.asset.version).toBe("2.0");
    expect(json.meshes[0].primitives[0].indices).toBe(3);

    const binChunkStart = 20 + jsonLen;
    expect(dv.getUint32(binChunkStart + 4, true)).toBe(0x004e4942); // 'BIN\0'
    const imgView = json.bufferViews[4];
    const pngOffset = binChunkStart + 8 + imgView.byteOffset;
    // Check PNG magic header 89 50 4E 47
    expect(glb[pngOffset]).toBe(0x89);
    expect(glb[pngOffset + 1]).toBe(0x50);
    expect(glb[pngOffset + 2]).toBe(0x4e);
    expect(glb[pngOffset + 3]).toBe(0x47);
  });
});
