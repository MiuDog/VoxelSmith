import { gunzipSync } from "fflate";
import { BlockState } from "@/engine/core/types";

export interface ParsedStructureNbt {
  size: [number, number, number];
  palette: BlockState[];
  blocks: Array<{ pos: [number, number, number]; state: number }>;
  dataVersion?: number;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

class BigEndianReader {
  private view: DataView;
  private bytes: Uint8Array;
  public offset = 0;
  private decoder = new TextDecoder();

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  readByte(): number {
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }

  readUByte(): number {
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  readShort(): number {
    const v = this.view.getInt16(this.offset, false);
    this.offset += 2;
    return v;
  }

  readUShort(): number {
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  readInt(): number {
    const v = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return v;
  }

  readLong(): bigint {
    const v = this.view.getBigInt64(this.offset, false);
    this.offset += 8;
    return v;
  }

  readFloat(): number {
    const v = this.view.getFloat32(this.offset, false);
    this.offset += 4;
    return v;
  }

  readDouble(): number {
    const v = this.view.getFloat64(this.offset, false);
    this.offset += 8;
    return v;
  }

  readString(): string {
    const len = this.readUShort();
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return this.decoder.decode(slice);
  }

  readPayload(tagType: number): unknown {
    switch (tagType) {
      case 0:
        return null;
      case 1:
        return this.readByte();
      case 2:
        return this.readShort();
      case 3:
        return this.readInt();
      case 4:
        return this.readLong();
      case 5:
        return this.readFloat();
      case 6:
        return this.readDouble();
      case 7: {
        const len = this.readInt();
        const arr = this.bytes.slice(this.offset, this.offset + len);
        this.offset += len;
        return arr;
      }
      case 8:
        return this.readString();
      case 9: {
        const elemType = this.readUByte();
        const len = this.readInt();
        const list: unknown[] = [];
        for (let i = 0; i < len; i++) {
          list.push(this.readPayload(elemType));
        }
        return list;
      }
      case 10: {
        const obj: Record<string, unknown> = {};
        while (this.offset < this.bytes.length) {
          const t = this.readUByte();
          if (t === 0) break;
          const name = this.readString();
          obj[name] = this.readPayload(t);
        }
        return obj;
      }
      case 11: {
        const len = this.readInt();
        const arr: number[] = [];
        for (let i = 0; i < len; i++) arr.push(this.readInt());
        return arr;
      }
      case 12: {
        const len = this.readInt();
        const arr: bigint[] = [];
        for (let i = 0; i < len; i++) arr.push(this.readLong());
        return arr;
      }
      default:
        throw new Error(`Unsupported NBT tag type: ${tagType}`);
    }
  }
}

export function parseStructureNbt(rawBytes: Uint8Array): ParsedStructureNbt {
  const isGzip = rawBytes.length >= 2 && rawBytes[0] === 0x1f && rawBytes[1] === 0x8b;
  const uncompressed = isGzip ? gunzipSync(rawBytes) : rawBytes;
  const reader = new BigEndianReader(uncompressed);

  const rootType = reader.readUByte();
  if (rootType !== 10) {
    throw new Error(`Invalid NBT root tag: ${rootType}`);
  }
  reader.readString(); // root name
  const root = reader.readPayload(10) as Record<string, unknown>;

  const sizeArr = Array.isArray(root.size) ? (root.size as number[]) : [7, 7, 7];
  const size: [number, number, number] = [
    Number(sizeArr[0] ?? 7),
    Number(sizeArr[1] ?? 7),
    Number(sizeArr[2] ?? 7),
  ];

  const rawPalette = Array.isArray(root.palette)
    ? (root.palette as Array<Record<string, unknown>>)
    : [];
  const palette: BlockState[] = rawPalette.map((entry) => {
    const id = typeof entry.Name === "string" ? entry.Name : "minecraft:air";
    const rawProps = entry.Properties as Record<string, unknown> | undefined;
    let props: Record<string, string> | undefined;
    if (rawProps && typeof rawProps === "object") {
      props = {};
      for (const [k, v] of Object.entries(rawProps)) {
        props[k] = String(v);
      }
    }
    return props ? { id, props } : { id };
  });

  const rawBlocks = Array.isArray(root.blocks)
    ? (root.blocks as Array<Record<string, unknown>>)
    : [];
  const blocks: Array<{ pos: [number, number, number]; state: number }> = [];
  for (const b of rawBlocks) {
    const pos = Array.isArray(b.pos) ? (b.pos as number[]) : null;
    if (!pos || pos.length < 3) continue;
    blocks.push({
      pos: [Number(pos[0]), Number(pos[1]), Number(pos[2])],
      state: Number(b.state ?? 0),
    });
  }

  return {
    size,
    palette,
    blocks,
    dataVersion: typeof root.DataVersion === "number" ? root.DataVersion : undefined,
  };
}
