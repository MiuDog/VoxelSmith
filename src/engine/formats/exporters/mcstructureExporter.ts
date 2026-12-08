import { getBlockDef } from "@/engine/blocks/blockRegistry";
import { ExporterContext, ExporterPlugin } from "@/engine/core/types";
import { NbtTagType, nbt, NbtValue, writeNbt } from "@/engine/formats/nbt/nbtWriter";

const BEDROCK_BLOCK_VERSION = 18163713; // MC 1.21.x Bedrock block state version

/**
 * Exports Minecraft Bedrock .mcstructure (uncompressed Little-Endian NBT).
 */
export function exportMcStructure(ctx: ExporterContext): Uint8Array {
  const { grid } = ctx;
  const [sx, sy, sz] = grid.size;
  const total = sx * sy * sz;

  const blockPalette: NbtValue[] = grid.palette.map((state) => {
    const def = getBlockDef(state.id);
    const mapped = def.toBedrock(state.props);
    const statesComp: Record<string, NbtValue> = {};
    for (const [k, v] of Object.entries(mapped.states)) {
      if (typeof v === "boolean") {
        statesComp[k] = nbt.byte(v ? 1 : 0);
      } else if (typeof v === "number") {
        statesComp[k] = nbt.int(v);
      } else {
        statesComp[k] = nbt.string(v);
      }
    }
    return nbt.compound({
      name: nbt.string(mapped.name),
      states: nbt.compound(statesComp),
      version: nbt.int(BEDROCK_BLOCK_VERSION),
    });
  });

  // Bedrock block_indices uses x-major, then y, then z: (x * sizeY + y) * sizeZ + z
  const layer0: NbtValue[] = new Array(total);
  const layer1: NbtValue[] = new Array(total);
  for (let x = 0; x < sx; x++) {
    for (let y = 0; y < sy; y++) {
      for (let z = 0; z < sz; z++) {
        const srcIdx = (y * sz + z) * sx + x;
        const dstIdx = (x * sy + y) * sz + z;
        const val = grid.data[srcIdx];
        layer0[dstIdx] = nbt.int(val === 0 ? -1 : val);
        layer1[dstIdx] = nbt.int(-1);
      }
    }
  }

  const root: Record<string, NbtValue> = {
    format_version: nbt.int(1),
    size: nbt.list(NbtTagType.Int, [nbt.int(sx), nbt.int(sy), nbt.int(sz)]),
    structure_world_origin: nbt.list(NbtTagType.Int, [
      nbt.int(0),
      nbt.int(0),
      nbt.int(0),
    ]),
    structure: nbt.compound({
      block_indices: nbt.list(NbtTagType.List, [
        nbt.list(NbtTagType.Int, layer0),
        nbt.list(NbtTagType.Int, layer1),
      ]),
      entities: nbt.list(NbtTagType.Compound, []),
      palette: nbt.compound({
        default: nbt.compound({
          block_palette: nbt.list(NbtTagType.Compound, blockPalette),
          block_position_data: nbt.compound({}),
        }),
      }),
    }),
  };

  return writeNbt("", root, "little");
}

export const mcstructureExporterPlugin: ExporterPlugin = {
  id: "mcstructure",
  label: "Bedrock",
  subtitle: ".mcstructure",
  extension: "mcstructure",
  mimeType: "application/octet-stream",
  export: exportMcStructure,
};
