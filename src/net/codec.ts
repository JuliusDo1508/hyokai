// All numbers on the wire are integers. Use centimetres for positions and
// hundredths of a second for timers. Zig-zag varints make flags and empty timers one byte.
export class Writer {
  private data: number[] = [];

  int(value: number) {
    let n = ((Math.round(value) << 1) ^ (Math.round(value) >> 31)) >>> 0;
    while (n >= 128) {
      this.data.push((n & 127) | 128);
      n >>>= 7;
    }
    this.data.push(n);
  }

  numbers(...values: number[]) {
    for (const value of values) this.int(value * 100);
  }

  text(value: string) {
    const bytes = new TextEncoder().encode(value);
    this.int(bytes.length);
    for (const b of bytes) this.data.push(b);
  }

  bytes() {
    return Uint8Array.from(this.data);
  }
}

export class Reader {
  private index = 0;
  private bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  int() {
    let n = 0;
    for (let shift = 0; shift <= 28; shift += 7) {
      const b = this.bytes[this.index++];
      if (b === undefined || (shift === 28 && b > 15)) throw Error('Malformed snapshot');
      n |= (b & 127) << shift;
      if (b < 128) return (n >>> 1) ^ -(n & 1);
    }
    throw Error('Invalid integer');
  }

  count(max: number) {
    const n = this.int();
    if (n < 0 || n > max) throw Error('Invalid count');
    return n;
  }

  num() {
    return this.int() / 100;
  }

  one<T>(values: readonly T[]) {
    return values[this.count(values.length - 1)];
  }

  text() {
    const length = this.count(32768);
    this.index += length;
    if (this.index > this.bytes.length) throw Error('Short string');
    return new TextDecoder().decode(this.bytes.subarray(this.index - length, this.index));
  }

  end() {
    if (this.index !== this.bytes.length) throw Error('Trailing data');
  }
}

export type Pose = { x: number; z: number; yaw: number; hp: number; slot: number };

export function writePose(w: Writer, p: Pose) {
  w.int(p.slot);
  w.numbers(p.x, p.z, p.yaw, p.hp);
}

export function readPose(r: Reader): Pose {
  return { slot: r.count(2), x: r.num(), z: r.num(), yaw: r.num(), hp: r.num() };
}
