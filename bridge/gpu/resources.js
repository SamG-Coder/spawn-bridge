// What the game makes on its graphics card. Nothing here is on any card: these objects only remember what they are,
// so that whoever hears of them can tell what they are for. The names of their fields and methods are WebGPU's.

/** The bytes that a typed array or a buffer stands for, without copying them. */
export function bytesOf(memory) {
  const { buffer = memory, byteOffset = 0, byteLength } = memory;
  return new Uint8Array(buffer, byteOffset, byteLength);
}

/**
 * Copies bytes out of the game's memory, which may grow and move at any time. `start` and `length` count the items of
 * a typed array, and the bytes of everything else.
 */
export function copied(memory, start = 0, length = undefined) {
  const { buffer = memory, byteOffset = 0, byteLength, BYTES_PER_ELEMENT: size = 1 } = memory;
  const from = byteOffset + start * size;
  // No more than there are.
  const to = Math.min(byteOffset + byteLength, length === undefined ? Infinity : from + length * size);
  return new Uint8Array(buffer.slice(from, to));
}

export class Buffer {
  mapState = "unmapped";
  /** Parts of it that the game is filling right after making it, with where they begin. */
  #ranges = [];

  constructor(card, { label, size, usage, mappedAtCreation = false }) {
    Object.assign(this, { card, label, size, usage });
    if (mappedAtCreation) this.mapState = "filling";
  }

  async mapAsync() {
    this.mapState = "mapped";
  }

  /**
   * A buffer that is filled when it is made is handed to the ear once it is given back. Every other one is read, and
   * the ear says what is in it.
   */
  getMappedRange(offset = 0, size = this.size - offset) {
    if (this.mapState !== "filling") return this.card.ear.times(this.size);
    const range = new ArrayBuffer(size);
    this.#ranges.push([offset, range]);
    return range;
  }

  unmap() {
    for (const [offset, range] of this.#ranges.splice(0)) this.card.ear.wrote(this, offset, new Uint8Array(range));
    this.mapState = "unmapped";
  }

  destroy() {
    this.card.ear.gone(this);
  }
}

export class Texture {
  constructor(card, { label, size, format, usage, mipLevelCount = 1, sampleCount = 1, dimension = "2d" }) {
    const [width, height = 1, depthOrArrayLayers = 1] = Array.isArray(size)
      ? size
      : [size.width, size.height, size.depthOrArrayLayers];
    Object.assign(this, { card, label, format, usage, mipLevelCount, sampleCount, dimension });
    Object.assign(this, { width, height, depthOrArrayLayers });
  }

  createView({ baseMipLevel = 0, mipLevelCount, baseArrayLayer = 0, arrayLayerCount, dimension, format } = {}) {
    return new View(this, { baseMipLevel, mipLevelCount, baseArrayLayer, arrayLayerCount, dimension, format });
  }

  destroy() {
    this.card.ear.gone(this);
  }
}

/** Some levels and layers of a texture. */
class View {
  constructor(texture, range) {
    this.texture = texture;
    Object.assign(this, range);
  }
}

export class Module {
  constructor({ label, code }) {
    this.label = label;
    this.code = code;
  }

  /** Only the compiler could complain, and there is none. */
  async getCompilationInfo() {
    return { messages: [] };
  }
}

/** Resources by the number of their binding. A buffer is always given as a part of one. */
export class Group {
  constructor({ label, entries }) {
    this.label = label;
    /** By the number of the binding. */
    this.at = [];
    for (const { binding, resource } of entries) {
      const isWhole = resource instanceof Buffer;
      this.at[binding] = isWhole ? { buffer: resource, offset: 0, size: resource.size } : resource;
    }
  }
}

/** A pipeline. `module` says which variant of which shader it runs. */
export class Pipeline {
  constructor(desc) {
    this.label = desc.label;
    this.module = (desc.vertex ?? desc.compute).module;
    this.desc = desc;
  }

  /** Layouts mean nothing here: a group knows its resources by their numbers. */
  getBindGroupLayout(index) {
    return { label: `${this.label} ${index}` };
  }
}
