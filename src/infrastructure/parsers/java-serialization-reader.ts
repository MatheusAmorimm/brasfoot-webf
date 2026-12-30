export type JavaValue =
  | null
  | boolean
  | number
  | string
  | Uint8Array
  | JavaValue[]
  | JavaObject;

export interface JavaObject {
  readonly _class: string;
  readonly [key: string]: JavaValue | undefined;
}

interface JavaFieldDesc {
  readonly type: string;
  readonly name: string;
  readonly className: JavaValue;
}

interface JavaClassDesc {
  readonly name: string;
  readonly flags: number;
  readonly fields: readonly JavaFieldDesc[];
  superDesc: JavaClassDesc | null;
}

const STREAM_MAGIC = 0xaced;
const STREAM_VERSION = 0x0005;

const TC_NULL = 0x70;
const TC_REFERENCE = 0x71;
const TC_CLASSDESC = 0x72;
const TC_OBJECT = 0x73;
const TC_STRING = 0x74;
const TC_ARRAY = 0x75;
const TC_BLOCKDATA = 0x77;
const TC_ENDBLOCKDATA = 0x78;
const TC_LONGSTRING = 0x7c;
const TC_BLOCKDATALONG = 0x7a;
const TC_ENUM = 0x7e;

const SC_WRITE_METHOD = 0x01;
const BASE_HANDLE = 0x7e0000;
const END_BLOCK_SENTINEL = Symbol("END_BLOCK");

type HandleEntry = JavaValue | JavaClassDesc;

/**
 * Minimal pure TypeScript reader for Java Object Serialization streams (0xACED0005).
 * Decodes legacy Brasfoot .cfg/.ban/.ces reference files into typed JS structures
 * without executing any Java code.
 */
export class JavaSerializationReader {
  private readonly view: DataView;
  private readonly bytes: Uint8Array;
  private readonly decoder = new TextDecoder("utf-8", { fatal: false });
  private readonly handles: HandleEntry[] = [];
  private offset = 0;

  constructor(buffer: Uint8Array) {
    this.bytes = buffer;
    this.view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }

  public readRoot(): JavaValue {
    const magic = this.readU16();
    const version = this.readU16();
    if (magic !== STREAM_MAGIC || version !== STREAM_VERSION) {
      throw new Error(
        `Invalid Java serialization header: 0x${magic.toString(16)} 0x${version.toString(16)}`,
      );
    }
    const val = this.readContent();
    if (val === END_BLOCK_SENTINEL) {
      throw new Error("Unexpected TC_ENDBLOCKDATA at root");
    }
    return val;
  }

  private readU8(): number {
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  private readI8(): number {
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }

  private readU16(): number {
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  private readI16(): number {
    const v = this.view.getInt16(this.offset, false);
    this.offset += 2;
    return v;
  }

  private readI32(): number {
    const v = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return v;
  }

  private readI64(): number {
    const v = this.view.getBigInt64(this.offset, false);
    this.offset += 8;
    return Number(v);
  }

  private readF32(): number {
    const v = this.view.getFloat32(this.offset, false);
    this.offset += 4;
    return v;
  }

  private readF64(): number {
    const v = this.view.getFloat64(this.offset, false);
    this.offset += 8;
    return v;
  }

  private readUtf(long = false): string {
    const len = long ? this.readI64() : this.readU16();
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return this.decoder.decode(slice);
  }

  private readContent(): JavaValue | typeof END_BLOCK_SENTINEL {
    const tc = this.readU8();
    switch (tc) {
      case TC_NULL:
        return null;
      case TC_REFERENCE: {
        const idx = this.readI32() - BASE_HANDLE;
        const entry = this.handles[idx];
        return (entry as JavaValue) ?? null;
      }
      case TC_STRING: {
        const str = this.readUtf(false);
        this.handles.push(str);
        return str;
      }
      case TC_LONGSTRING: {
        const str = this.readUtf(true);
        this.handles.push(str);
        return str;
      }
      case TC_CLASSDESC:
        return this.readClassDesc() as unknown as JavaValue;
      case TC_OBJECT:
        return this.readObject();
      case TC_ARRAY:
        return this.readArray();
      case TC_ENUM: {
        this.readContent(); // class desc
        const enumObj: Record<string, JavaValue | undefined> = { _class: "Enum" };
        this.handles.push(enumObj as JavaObject);
        const name = this.readContent();
        enumObj.name = name === END_BLOCK_SENTINEL ? null : name;
        return enumObj as JavaObject;
      }
      case TC_BLOCKDATA: {
        const n = this.readU8();
        const data = this.bytes.subarray(this.offset, this.offset + n);
        this.offset += n;
        return data;
      }
      case TC_BLOCKDATALONG: {
        const n = this.readI32();
        const data = this.bytes.subarray(this.offset, this.offset + n);
        this.offset += n;
        return data;
      }
      case TC_ENDBLOCKDATA:
        return END_BLOCK_SENTINEL;
      default:
        throw new Error(`Unsupported Java TC byte 0x${tc.toString(16)} at offset ${this.offset - 1}`);
    }
  }

  private readClassDesc(): JavaClassDesc {
    const name = this.readUtf(false);
    this.offset += 8; // serialVersionUID
    const flags = this.readU8();
    const fieldCount = this.readU16();
    const fields: JavaFieldDesc[] = [];
    const desc: JavaClassDesc = { name, flags, fields, superDesc: null };
    this.handles.push(desc);

    for (let i = 0; i < fieldCount; i++) {
      const type = String.fromCharCode(this.readU8());
      const fname = this.readUtf(false);
      let className: JavaValue = null;
      if (type === "L" || type === "[") {
        const cn = this.readContent();
        className = cn === END_BLOCK_SENTINEL ? null : cn;
      }
      fields.push({ type, name: fname, className });
    }

    while (this.readContent() !== END_BLOCK_SENTINEL) {
      // skip class annotations
    }
    const superRaw = this.readContent();
    desc.superDesc =
      superRaw && superRaw !== END_BLOCK_SENTINEL
        ? (superRaw as unknown as JavaClassDesc)
        : null;
    return desc;
  }

  private readArray(): JavaValue[] {
    const descRaw = this.readContent();
    const desc = descRaw as unknown as JavaClassDesc;
    const arr: JavaValue[] = [];
    this.handles.push(arr);
    const length = this.readI32();
    const elemType = desc.name[1] ?? "L";

    for (let i = 0; i < length; i++) {
      switch (elemType) {
        case "Z":
          arr.push(this.readU8() !== 0);
          break;
        case "B":
          arr.push(this.readI8());
          break;
        case "S":
          arr.push(this.readI16());
          break;
        case "I":
          arr.push(this.readI32());
          break;
        case "J":
          arr.push(this.readI64());
          break;
        case "F":
          arr.push(this.readF32());
          break;
        case "D":
          arr.push(this.readF64());
          break;
        default: {
          const item = this.readContent();
          arr.push(item === END_BLOCK_SENTINEL ? null : item);
          break;
        }
      }
    }
    return arr;
  }

  private readObject(): JavaValue {
    const descRaw = this.readContent();
    const desc = descRaw as unknown as JavaClassDesc;
    const obj: Record<string, JavaValue | undefined> = { _class: desc.name };
    this.handles.push(obj as JavaObject);

    const chain: JavaClassDesc[] = [];
    for (let d: JavaClassDesc | null = desc; d !== null; d = d.superDesc) {
      chain.unshift(d);
    }

    for (const d of chain) {
      for (const f of d.fields) {
        switch (f.type) {
          case "I":
            obj[f.name] = this.readI32();
            break;
          case "Z":
            obj[f.name] = this.readU8() !== 0;
            break;
          case "B":
            obj[f.name] = this.readI8();
            break;
          case "S":
            obj[f.name] = this.readI16();
            break;
          case "J":
            obj[f.name] = this.readI64();
            break;
          case "F":
            obj[f.name] = this.readF32();
            break;
          case "D":
            obj[f.name] = this.readF64();
            break;
          default: {
            const val = this.readContent();
            obj[f.name] = val === END_BLOCK_SENTINEL ? null : val;
            break;
          }
        }
      }

      if ((d.flags & SC_WRITE_METHOD) !== 0) {
        const items: JavaValue[] = [];
        while (true) {
          const next = this.readContent();
          if (next === END_BLOCK_SENTINEL) break;
          if (!(next instanceof Uint8Array)) {
            items.push(next);
          }
        }
        if (d.name === "java.util.ArrayList") {
          return items;
        }
        obj._extra = items;
      }
    }

    return obj as JavaObject;
  }
}

export function isJavaObject(value: JavaValue | undefined): value is JavaObject {
  return (
    value !== null &&
    value !== undefined &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Uint8Array) &&
    "_class" in value
  );
}

