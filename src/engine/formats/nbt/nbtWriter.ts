export const enum NbtTagType {
  End = 0,
  Byte = 1,
  Short = 2,
  Int = 3,
  Long = 4,
  Float = 5,
  Double = 6,
  ByteArray = 7,
  String = 8,
  List = 9,
  Compound = 10,
  IntArray = 11,
  LongArray = 12,
}

export type NbtValue =
  | { type: NbtTagType.Byte; value: number }
  | { type: NbtTagType.Short; value: number }
  | { type: NbtTagType.Int; value: number }
  | { type: NbtTagType.Long; value: bigint }
  | { type: NbtTagType.Float; value: number }
  | { type: NbtTagType.Double; value: number }
  | { type: NbtTagType.ByteArray; value: Int8Array | Uint8Array }
  | { type: NbtTagType.String; value: string }
  | { type: NbtTagType.List; elementType: NbtTagType; value: NbtValue[] }
  | { type: NbtTagType.Compound; value: Record<string, NbtValue> }
  | { type: NbtTagType.IntArray; value: Int32Array | number[] }
  | { type: NbtTagType.LongArray; value: BigInt64Array | bigint[] };

export const nbt = {
  byte: (value: number): NbtValue => ({ type: NbtTagType.Byte, value }),
  short: (value: number): NbtValue => ({ type: NbtTagType.Short, value }),
  int: (value: number): NbtValue => ({ type: NbtTagType.Int, value }),
  long: (value: bigint): NbtValue => ({ type: NbtTagType.Long, value }),
  float: (value: number): NbtValue => ({ type: NbtTagType.Float, value }),
  double: (value: number): NbtValue => ({ type: NbtTagType.Double, value }),
  byteArray: (value: Int8Array | Uint8Array): NbtValue => ({
    type: NbtTagType.ByteArray,
    value,
  }),
  string: (value: string): NbtValue => ({ type: NbtTagType.String, value }),
  list: (elementType: NbtTagType, value: NbtValue[]): NbtValue => ({
    type: NbtTagType.List,
    elementType,
    value,
  }),
  compound: (value: Record<string, NbtValue>): NbtValue => ({
    type: NbtTagType.Compound,
    value,
  }),
  intArray: (value: Int32Array | number[]): NbtValue => ({
    type: NbtTagType.IntArray,
    value,
  }),
  longArray: (value: BigInt64Array | bigint[]): NbtValue => ({
    type: NbtTagType.LongArray,
    value,
  }),
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

class BinaryWriter {
  private buf: Uint8Array;
  private view: DataView;
  private pos = 0;
  private littleEndian: boolean;

  constructor(endian: "big" | "little", initialCapacity = 4096) {
    this.littleEndian = endian === "little";
    this.buf = new Uint8Array(initialCapacity);
    this.view = new DataView(this.buf.buffer);
  }

  private ensure(extra: number) {
    if (this.pos + extra <= this.buf.length) return;
    let newLen = this.buf.length * 2;
    while (newLen < this.pos + extra) newLen *= 2;
    const next = new Uint8Array(newLen);
    next.set(this.buf);
    this.buf = next;
    this.view = new DataView(this.buf.buffer);
  }

  writeByte(v: number) {
    this.ensure(1);
    this.view.setInt8(this.pos, v);
    this.pos += 1;
  }

  writeUByte(v: number) {
    this.ensure(1);
    this.view.setUint8(this.pos, v);
    this.pos += 1;
  }

  writeShort(v: number) {
    this.ensure(2);
    this.view.setInt16(this.pos, v, this.littleEndian);
    this.pos += 2;
  }

  writeUShort(v: number) {
    this.ensure(2);
    this.view.setUint16(this.pos, v, this.littleEndian);
    this.pos += 2;
  }

  writeInt(v: number) {
    this.ensure(4);
    this.view.setInt32(this.pos, v, this.littleEndian);
    this.pos += 4;
  }

  writeLong(v: bigint) {
    this.ensure(8);
    this.view.setBigInt64(this.pos, v, this.littleEndian);
    this.pos += 8;
  }

  writeFloat(v: number) {
    this.ensure(4);
    this.view.setFloat32(this.pos, v, this.littleEndian);
    this.pos += 4;
  }

  writeDouble(v: number) {
    this.ensure(8);
    this.view.setFloat64(this.pos, v, this.littleEndian);
    this.pos += 8;
  }

  writeString(s: string) {
    const bytes = textEncoder.encode(s);
    this.writeUShort(bytes.length);
    this.ensure(bytes.length);
    this.buf.set(bytes, this.pos);
    this.pos += bytes.length;
  }

  writeBytes(bytes: Int8Array | Uint8Array) {
    this.ensure(bytes.length);
    const u8 =
      bytes instanceof Uint8Array
        ? bytes
        : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.buf.set(u8, this.pos);
    this.pos += u8.length;
  }

  finish(): Uint8Array {
    return this.buf.slice(0, this.pos);
  }
}

function writePayload(w: BinaryWriter, val: NbtValue): void {
  switch (val.type) {
    case NbtTagType.Byte:
      w.writeByte(val.value);
      break;
    case NbtTagType.Short:
      w.writeShort(val.value);
      break;
    case NbtTagType.Int:
      w.writeInt(val.value);
      break;
    case NbtTagType.Long:
      w.writeLong(val.value);
      break;
    case NbtTagType.Float:
      w.writeFloat(val.value);
      break;
    case NbtTagType.Double:
      w.writeDouble(val.value);
      break;
    case NbtTagType.ByteArray:
      w.writeInt(val.value.length);
      w.writeBytes(val.value);
      break;
    case NbtTagType.String:
      w.writeString(val.value);
      break;
    case NbtTagType.List:
      w.writeUByte(val.elementType);
      w.writeInt(val.value.length);
      for (const item of val.value) {
        writePayload(w, item);
      }
      break;
    case NbtTagType.Compound:
      for (const [k, v] of Object.entries(val.value)) {
        w.writeUByte(v.type);
        w.writeString(k);
        writePayload(w, v);
      }
      w.writeUByte(NbtTagType.End);
      break;
    case NbtTagType.IntArray:
      w.writeInt(val.value.length);
      for (let i = 0; i < val.value.length; i++) {
        w.writeInt(val.value[i]);
      }
      break;
    case NbtTagType.LongArray:
      w.writeInt(val.value.length);
      for (let i = 0; i < val.value.length; i++) {
        w.writeLong(val.value[i]);
      }
      break;
  }
}

export function writeNbt(
  rootName: string,
  rootCompound: Record<string, NbtValue>,
  endian: "big" | "little" = "big"
): Uint8Array {
  const w = new BinaryWriter(endian);
  w.writeUByte(NbtTagType.Compound);
  w.writeString(rootName);
  writePayload(w, nbt.compound(rootCompound));
  return w.finish();
}

class BinaryReader {
  private view: DataView;
  private bytes: Uint8Array;
  private pos = 0;
  private littleEndian: boolean;

  constructor(bytes: Uint8Array, endian: "big" | "little") {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.littleEndian = endian === "little";
  }

  readByte(): number {
    const v = this.view.getInt8(this.pos);
    this.pos += 1;
    return v;
  }

  readUByte(): number {
    const v = this.view.getUint8(this.pos);
    this.pos += 1;
    return v;
  }

  readShort(): number {
    const v = this.view.getInt16(this.pos, this.littleEndian);
    this.pos += 2;
    return v;
  }

  readUShort(): number {
    const v = this.view.getUint16(this.pos, this.littleEndian);
    this.pos += 2;
    return v;
  }

  readInt(): number {
    const v = this.view.getInt32(this.pos, this.littleEndian);
    this.pos += 4;
    return v;
  }

  readLong(): bigint {
    const v = this.view.getBigInt64(this.pos, this.littleEndian);
    this.pos += 8;
    return v;
  }

  readFloat(): number {
    const v = this.view.getFloat32(this.pos, this.littleEndian);
    this.pos += 4;
    return v;
  }

  readDouble(): number {
    const v = this.view.getFloat64(this.pos, this.littleEndian);
    this.pos += 8;
    return v;
  }

  readString(): string {
    const len = this.readUShort();
    const slice = this.bytes.subarray(this.pos, this.pos + len);
    this.pos += len;
    return textDecoder.decode(slice);
  }

  readBytes(len: number): Uint8Array {
    const slice = this.bytes.slice(this.pos, this.pos + len);
    this.pos += len;
    return slice;
  }
}

function readPayload(r: BinaryReader, type: NbtTagType): NbtValue {
  switch (type) {
    case NbtTagType.Byte:
      return nbt.byte(r.readByte());
    case NbtTagType.Short:
      return nbt.short(r.readShort());
    case NbtTagType.Int:
      return nbt.int(r.readInt());
    case NbtTagType.Long:
      return nbt.long(r.readLong());
    case NbtTagType.Float:
      return nbt.float(r.readFloat());
    case NbtTagType.Double:
      return nbt.double(r.readDouble());
    case NbtTagType.ByteArray: {
      const len = r.readInt();
      return nbt.byteArray(r.readBytes(len));
    }
    case NbtTagType.String:
      return nbt.string(r.readString());
    case NbtTagType.List: {
      const elementType = r.readUByte() as NbtTagType;
      const len = r.readInt();
      const items: NbtValue[] = [];
      for (let i = 0; i < len; i++) {
        items.push(readPayload(r, elementType));
      }
      return nbt.list(elementType, items);
    }
    case NbtTagType.Compound: {
      const map: Record<string, NbtValue> = {};
      while (true) {
        const tag = r.readUByte() as NbtTagType;
        if (tag === NbtTagType.End) break;
        const name = r.readString();
        map[name] = readPayload(r, tag);
      }
      return nbt.compound(map);
    }
    case NbtTagType.IntArray: {
      const len = r.readInt();
      const arr = new Int32Array(len);
      for (let i = 0; i < len; i++) arr[i] = r.readInt();
      return nbt.intArray(arr);
    }
    case NbtTagType.LongArray: {
      const len = r.readInt();
      const arr = new BigInt64Array(len);
      for (let i = 0; i < len; i++) arr[i] = r.readLong();
      return nbt.longArray(arr);
    }
    default:
      throw new Error(`Unsupported NBT tag type: ${type}`);
  }
}

export function readNbt(
  bytes: Uint8Array,
  endian: "big" | "little" = "big"
): { name: string; value: Record<string, NbtValue> } {
  const r = new BinaryReader(bytes, endian);
  const rootTag = r.readUByte() as NbtTagType;
  if (rootTag !== NbtTagType.Compound) {
    throw new Error(`Expected Compound root tag, got ${rootTag}`);
  }
  const name = r.readString();
  const payload = readPayload(r, NbtTagType.Compound);
  if (payload.type !== NbtTagType.Compound) {
    throw new Error("Root payload is not Compound");
  }
  return { name, value: payload.value };
}
