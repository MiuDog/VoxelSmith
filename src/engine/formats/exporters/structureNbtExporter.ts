import { gzipSync } from "fflate";
import { ExporterContext, ExporterPlugin } from "@/engine/core/types";
import { NbtTagType, nbt, NbtValue, writeNbt } from "@/engine/formats/nbt/nbtWriter";

const MC_1_21_4_DATA_VERSION = 4189;

/**
 * Exports Vanilla Minecraft Java Structure Block (.nbt) format.
 */
export function exportStructureNbt(ctx: ExporterContext): Uint8Array {
  const { grid } = ctx;
  const [sx, sy, sz] = grid.size;

  const paletteList: NbtValue[] = grid.palette.map((state) => {
    const entry: Record<string, NbtValue> = {
      Name: nbt.string(state.id),
    };
    if (state.props && Object.keys(state.props).length > 0) {
      const props: Record<string, NbtValue> = {};
      for (const [k, v] of Object.entries(state.props)) {
        props[k] = nbt.string(v);
      }
      entry.Properties = nbt.compound(props);
    }
    return nbt.compound(entry);
  });

  const blocks: NbtValue[] = [];
  for (let y = 0; y < sy; y++) {
    for (let z = 0; z < sz; z++) {
      for (let x = 0; x < sx; x++) {
        const stateIdx = grid.data[(y * sz + z) * sx + x];
        if (stateIdx === 0) continue;
        blocks.push(
          nbt.compound({
            pos: nbt.list(NbtTagType.Int, [nbt.int(x), nbt.int(y), nbt.int(z)]),
            state: nbt.int(stateIdx),
          })
        );
      }
    }
  }

  const root: Record<string, NbtValue> = {
    DataVersion: nbt.int(MC_1_21_4_DATA_VERSION),
    size: nbt.list(NbtTagType.Int, [nbt.int(sx), nbt.int(sy), nbt.int(sz)]),
    palette: nbt.list(NbtTagType.Compound, paletteList),
    blocks: nbt.list(NbtTagType.Compound, blocks),
    entities: nbt.list(NbtTagType.Compound, []),
  };

  return gzipSync(writeNbt("", root, "big"));
}

export const structureNbtExporterPlugin: ExporterPlugin = {
  id: "nbt",
  label: "NBT",
  subtitle: ".nbt structure",
  extension: "nbt",
  mimeType: "application/octet-stream",
  export: exportStructureNbt,
};
