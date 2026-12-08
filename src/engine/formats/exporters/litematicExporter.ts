import { gzipSync } from "fflate";
import { ExporterContext, ExporterPlugin } from "@/engine/core/types";
import { NbtTagType, nbt, NbtValue, writeNbt } from "@/engine/formats/nbt/nbtWriter";

const MC_1_21_4_DATA_VERSION = 4189;

/**
 * Packs palette indices into Litematica's standard cross-long bit-packed BigInt64Array.
 */
export function packLitematicaBlockStates(
  data: Uint16Array,
  paletteLength: number
): BigInt64Array {
  const bitsPerEntry = Math.max(2, Math.ceil(Math.log2(Math.max(2, paletteLength))));
  const totalBits = BigInt(data.length) * BigInt(bitsPerEntry);
  const longCount = Number((totalBits + 63n) / 64n);
  const longs = new BigInt64Array(longCount);
  const mask = (1n << BigInt(bitsPerEntry)) - 1n;

  for (let i = 0; i < data.length; i++) {
    const val = BigInt(data[i]) & mask;
    const bitIndex = i * bitsPerEntry;
    const startLong = Math.floor(bitIndex / 64);
    const bitOffset = bitIndex % 64;

    longs[startLong] = BigInt.asIntN(
      64,
      BigInt.asUintN(64, longs[startLong]) | (val << BigInt(bitOffset))
    );

    const endOffset = bitOffset + bitsPerEntry;
    if (endOffset > 64 && startLong + 1 < longCount) {
      const spilled = 64 - bitOffset;
      longs[startLong + 1] = BigInt.asIntN(
        64,
        BigInt.asUintN(64, longs[startLong + 1]) | (val >> BigInt(spilled))
      );
    }
  }
  return longs;
}

export function exportLitematic(ctx: ExporterContext): Uint8Array {
  const { grid } = ctx;
  const [sx, sy, sz] = grid.size;
  const now = BigInt(Date.now());

  let totalBlocks = 0;
  for (let i = 0; i < grid.data.length; i++) {
    if (grid.data[i] !== 0) totalBlocks++;
  }

  const blockStatePalette: NbtValue[] = grid.palette.map((state) => {
    const entry: Record<string, NbtValue> = {
      Name: nbt.string(state.id),
    };
    if (state.props && Object.keys(state.props).length > 0) {
      const propComp: Record<string, NbtValue> = {};
      for (const [k, v] of Object.entries(state.props)) {
        propComp[k] = nbt.string(v);
      }
      entry.Properties = nbt.compound(propComp);
    }
    return nbt.compound(entry);
  });

  const packedStates = packLitematicaBlockStates(grid.data, grid.palette.length);

  const root: Record<string, NbtValue> = {
    MinecraftDataVersion: nbt.int(MC_1_21_4_DATA_VERSION),
    Version: nbt.int(7),
    SubVersion: nbt.int(1),
    Metadata: nbt.compound({
      Author: nbt.string("VoxelSmith"),
      Description: nbt.string(`Generated in VoxelSmith (${ctx.styleId})`),
      EnclosingSize: nbt.compound({
        x: nbt.int(sx),
        y: nbt.int(sy),
        z: nbt.int(sz),
      }),
      Name: nbt.string(ctx.townName),
      RegionCount: nbt.int(1),
      TimeCreated: nbt.long(now),
      TimeModified: nbt.long(now),
      TotalBlocks: nbt.int(totalBlocks),
      TotalVolume: nbt.int(sx * sy * sz),
    }),
    Regions: nbt.compound({
      Main: nbt.compound({
        Position: nbt.compound({
          x: nbt.int(0),
          y: nbt.int(0),
          z: nbt.int(0),
        }),
        Size: nbt.compound({
          x: nbt.int(sx),
          y: nbt.int(sy),
          z: nbt.int(sz),
        }),
        BlockStatePalette: nbt.list(NbtTagType.Compound, blockStatePalette),
        BlockStates: nbt.longArray(packedStates),
        Entities: nbt.list(NbtTagType.Compound, []),
        TileEntities: nbt.list(NbtTagType.Compound, []),
        PendingBlockTicks: nbt.list(NbtTagType.Compound, []),
        PendingFluidTicks: nbt.list(NbtTagType.Compound, []),
      }),
    }),
  };

  const nbtBytes = writeNbt("", root, "big");
  return gzipSync(nbtBytes);
}

export const litematicExporterPlugin: ExporterPlugin = {
  id: "litematic",
  label: "Litematic",
  subtitle: ".litematic blueprint",
  extension: "litematic",
  mimeType: "application/octet-stream",
  export: exportLitematic,
};
