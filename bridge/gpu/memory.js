// Memory on the graphics card. The engine makes its buffers out of arrays that a file exports as `buffers`, and lets
// them grow when something is written behind their end.

/** Writes bytes to a place in such a buffer. They are the engine's afterwards. */
export function send(array, offset, bytes) {
  gpu.writeBuffer(array, offset / 4, bytes.byteLength / 4, bytes);
}

/** Bytes of one of the game's buffers for reading back, and which of them are news. */
export class Copy {
  constructor(size) {
    this.bytes = new Uint8Array(size);
    this.start = size;
    this.end = 0;
  }

  write(offset, bytes) {
    this.bytes.set(bytes, offset);
    this.start = Math.min(this.start, offset);
    this.end = Math.max(this.end, offset + bytes.length);
  }

  /** Makes news of everything. */
  renew() {
    this.start = 0;
    this.end = this.bytes.length;
  }

  /** Hands over what was written since the last time: where it begins, and a copy of it. */
  news() {
    const { start, end } = this;
    if (start >= end) return null;
    this.start = this.bytes.length;
    this.end = 0;
    return [start, this.bytes.slice(start, end)];
  }
}

/** One of the engine's buffers that many of the game's share. */
export class Pool {
  /** Who has which bytes, from the first to the last. */
  shares = [];

  constructor(array) {
    this.array = array;
  }

  /** The first byte that belongs to a buffer. */
  start(buffer) {
    const known = this.shares.find((share) => share.buffer === buffer);
    if (known) return known.start;
    let start = 0;
    let place = 0;
    for (const share of this.shares) {
      if (share.start - start >= buffer.size) break;
      start = share.end;
      place++;
    }
    this.shares.splice(place, 0, { buffer, start, end: start + buffer.size });
    return start;
  }

  write(buffer, offset, bytes) {
    send(this.array, this.start(buffer) + offset, bytes);
  }

  free(buffer) {
    this.shares = this.shares.filter((share) => share.buffer !== buffer);
  }
}
