import { gzipSync } from "fflate";
import { formatBlockStateKey } from "@/engine/blocks/blockRegistry";
import { ExporterContext, ExporterPlugin } from "@/engine/core/types";
import { NbtTagType, nbt, NbtValue, writeNbt } from "@/engine/formats/nbt/nbtWriter";

const MC_1_21_4_DATA_VERSION = 4189;

function encodeVarInt(value: number, out: number[]) {
  let v = value >>> 0;
  while ((v & ~0x7f) !== 0) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v & 0x7f);
}

/**
 * Exports Sponge Schematic v2 (.schem) compatible with WorldEdit `//schem load`.
 */
export function exportSchem(ctx: ExporterContext): Uint8Array {
  const { grid } = ctx;
  const [sx, sy, sz] = grid.size;

  const paletteCompound: Record<string, NbtValue> = {};
  for (let i = 0; i < grid.palette.length; i++) {
    paletteCompound[formatBlockStateKey(grid.palette[i])] = nbt.int(i);
  }

  // Sponge v2 BlockData order: (y * Length + z) * Width + x — matches grid.data!
  const varInts: number[] = [];
  for (let i = 0; i < grid.data.length; i++) {
    encodeVarInt(grid.data[i], varInts);
  }

  const root: Record<string, NbtValue> = {
    Version: nbt.int(2),
    DataVersion: nbt.int(MC_1_21_4_DATA_VERSION),
    Metadata: nbt.compound({
      WEOffsetX: nbt.int(0),
      WEOffsetY: nbt.int(0),
      WEOffsetZ: nbt.int(0),
      Name: nbt.string(ctx.townName),
      Author: nbt.string("VoxelSmith"),
    }),
    Width: nbt.short(sx),
    Height: nbt.short(sy),
    Length: nbt.short(sz),
    Offset: nbt.intArray([0, 0, 0]),
    PaletteMax: nbt.int(grid.palette.length),
    Palette: nbt.compound(paletteCompound),
    BlockData: nbt.byteArray(new Uint8Array(varInts)),
    BlockEntities: nbt.list(NbtTagType.Compound, []),
  };

  const nbtBytes = writeNbt("Schematic", root, "big");
  return gzipSync(nbtBytes);
}

export const schemExporterPlugin: ExporterPlugin = {
  id: "schem",
  label: "Schem",
  subtitle: ".schem WorldEdit",
  extension: "schem",
  mimeType: "application/octet-stream",
  export: exportSchem,
};
