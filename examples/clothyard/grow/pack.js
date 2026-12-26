// Puts the shapes of the forest into one small file. `game/forest/models.js` reads it again.
//
// Numbers are rounded to what the eye can tell: a place takes six bytes instead of twelve, a direction three.

/** Bytes of a corner: place 3 × 2, direction 3, sway 3, picture 2 × 4, colour 3, and one to spare. */
export const CORNER = 24;

export class Pack {
  #parts = [];
  #size = 0;
  /** What is in the file, as text. */
  contents = {};

  /** `sway(index)` gives how much a corner moves in the wind: `[with the trunk, its beat, on its own]`, each 0 to 1. */
  add(model, level, part, geometry, sway) {
    const { position, normal, uv, color } = geometry.attributes;
    if (position.count === 0) return;
    const reach = geometry.attributes.position.array.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    const corners = Buffer.alloc(position.count * CORNER);
    const byte = (value) => Math.round(Math.min(Math.max(value, 0), 1) * 255);
    for (let index = 0; index < position.count; index += 1) {
      const at = index * CORNER;
      for (let axis = 0; axis < 3; axis += 1) {
        corners.writeInt16LE(Math.round((position.getComponent(index, axis) / reach) * 32767), at + axis * 2);
        corners.writeInt8(Math.round(normal.getComponent(index, axis) * 127), at + 6 + axis);
        corners.writeUInt8(byte(color ? color.getComponent(index, axis) : 1), at + 20 + axis);
      }
      sway(index).forEach((value, axis) => corners.writeUInt8(byte(value), at + 9 + axis));
      corners.writeFloatLE(uv.getX(index), at + 12);
      corners.writeFloatLE(uv.getY(index), at + 16);
    }
    const order = geometry.index
      ? Uint32Array.from(geometry.index.array)
      : Uint32Array.from({ length: position.count }, (_, index) => index);
    const small = position.count < 65536;
    const entry = { part, reach, corners: position.count, order: order.length, small };
    entry.at = this.#put(corners);
    entry.orderAt = this.#put(Buffer.from((small ? Uint16Array.from(order) : order).buffer));
    ((this.contents[model] ??= { levels: [] }).levels[level] ??= []).push(entry);
  }

  /** One file: the length of its contents, the contents, and everything else. */
  finish() {
    const text = Buffer.from(JSON.stringify(this.contents));
    const head = Buffer.alloc(4 + Math.ceil(text.length / 4) * 4, 0x20);
    head.writeUInt32LE(head.length - 4);
    text.copy(head, 4);
    return Buffer.concat([head, ...this.#parts]);
  }

  #put(bytes) {
    const at = this.#size;
    const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
    bytes.copy(padded);
    this.#parts.push(padded);
    this.#size += padded.length;
    return at;
  }
}
