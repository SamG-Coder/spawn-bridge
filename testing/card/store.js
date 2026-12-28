// The buffers and textures of the plain card (plain.js), by the names that a game's files give them.

const ALIGN = 4;
/** What a buffer may be used for. */
const BUFFER_USES = () => {
  const { STORAGE, UNIFORM, COPY_DST, COPY_SRC, INDEX } = GPUBufferUsage;
  return STORAGE | UNIFORM | COPY_DST | COPY_SRC | INDEX;
};
/** Bytes of a texel. */
const TEXEL = {
  ...{ r8unorm: 1, rg8unorm: 2, rgba8unorm: 4, bgra8unorm: 4, "rgba8unorm-srgb": 4, "bgra8unorm-srgb": 4 },
  ...{ r16float: 2, rg16float: 4, rgba16float: 8, rgba16uint: 8, rg11b10ufloat: 4, rgb10a2unorm: 4 },
  ...{ r32uint: 4, r32float: 4, depth32float: 4, rg32uint: 8, rg32float: 8, rgba32uint: 16, rgba32float: 16 },
};
/** Copies to the processor have rows of so many bytes. */
const ROW = 256;

export const isDepth = (format) => format.startsWith("depth");
export const isCompressed = (format) => /^(bc|astc|etc|eac)/.test(format);
export const grown = (value) => (typeof value === "function" ? value(1) : value);

export class Store {
  #device;
  #buffers = new Map();
  #textures = new Map();
  #byArray = new Map();
  #early = [];

  constructor(device) {
    this.#device = device;
  }

  buffer(name) {
    const it = this.#buffers.get(name);
    if (!it) throw new Error(`nobody declares the buffer ${name}`);
    return it;
  }

  texture(name) {
    const it = this.#textures.get(name);
    if (!it) throw new Error(`nobody declares the texture ${name}`);
    return it;
  }

  /** What the shaders have to know of the textures: { name: { format, dimension } }. */
  get textures() {
    return Object.fromEntries([...this.#textures].map(([name, { desc }]) => [name, desc]));
  }

  // Buffers

  addBuffer(name, value) {
    if (this.#buffers.has(name)) throw new Error(`there are two buffers ${name}`);
    const entry = { name, value, buffer: null, bytes: 0, version: 0 };
    this.#buffers.set(name, entry);
    if (typeof value === "function") return this.#room(entry, value(1));
    this.#byArray.set(value, entry);
    this.#room(entry, value.byteLength);
    if (value.byteLength) this.#send(entry, 0, value);
  }

  /** Makes a buffer at least this large and keeps what it held. */
  #room(entry, bytes) {
    const need = Math.max(Math.ceil(bytes / 16) * 16, 16);
    if (entry.buffer && entry.bytes >= need) return;
    const buffer = this.#device.createBuffer({ label: entry.name, size: need, usage: BUFFER_USES() });
    if (entry.buffer) {
      this.#once((encoder) => encoder.copyBufferToBuffer(entry.buffer, 0, buffer, 0, entry.bytes));
      entry.buffer.destroy();
    }
    Object.assign(entry, { buffer, bytes: need, version: entry.version + 1 });
  }

  #once(act) {
    const encoder = this.#device.createCommandEncoder();
    act(encoder);
    this.#device.queue.submit([encoder.finish()]);
  }

  #send(entry, start, { buffer, byteOffset, byteLength }) {
    const whole = byteLength & ~(ALIGN - 1);
    if (whole) this.#device.queue.writeBuffer(entry.buffer, start, buffer, byteOffset, whole);
  }

  /** Offset and size count elements of the array, as in Spawn. With `data` the array itself stays as it is. */
  writeBuffer(array, offset = 0, size = undefined, data = undefined) {
    const entry = this.#byArray.get(array);
    if (!entry) return void this.#early.push(() => this.writeBuffer(array, offset, size, data));
    const unit = array.BYTES_PER_ELEMENT;
    const from = data ?? array.subarray(offset, size === undefined ? undefined : offset + size);
    const bytes = data && size !== undefined ? size * unit : from.byteLength;
    const view = new Uint8Array(from.buffer ?? from, from.byteOffset ?? 0, bytes);
    this.#room(entry, offset * unit + bytes);
    this.#send(entry, offset * unit, view);
  }

  /** Sends bytes straight to a buffer of this name, for large files that never lie in an array. */
  sendBytes(name, start, view) {
    const entry = this.buffer(name);
    this.#room(entry, start + view.byteLength);
    this.#send(entry, start, view);
  }

  /** As in Spawn, the answer is written into the array too, if that is long enough for all of it. */
  async readBuffer(array) {
    const entry = typeof array === "string" ? this.buffer(array) : this.#byArray.get(array);
    const { buffer } = entry;
    const copies = (encoder, copy) => encoder.copyBufferToBuffer(buffer, 0, copy, 0, entry.bytes);
    const bytes = await this.#fetch(entry.bytes, copies);
    if (typeof array === "string") return bytes.buffer;
    const all = new array.constructor(bytes.buffer, 0, Math.floor(bytes.byteLength / array.BYTES_PER_ELEMENT));
    if (all.length < array.length || array.length === 0) return all;
    array.set(all.subarray(0, array.length));
    return array;
  }

  async #fetch(size, act) {
    const copy = this.#device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    this.#once((encoder) => act(encoder, copy));
    await copy.mapAsync(GPUMapMode.READ);
    const bytes = new Uint8Array(copy.getMappedRange()).slice();
    copy.destroy();
    return bytes;
  }

  // Textures

  addTexture(name, desc) {
    if (this.#textures.has(name)) throw new Error(`there are two textures ${name}`);
    const format = desc.format ?? "rgba8unorm";
    this.#textures.set(name, { name, desc, format, all: [], now: 0, version: 0, isTwice: false, isClear: false });
  }

  /**
   * The texture as its declaration says now: size, format, levels and source may change while the game runs, and with
   * them what is in it. One that a pass reads and draws to is there twice.
   */
  sized(entry) {
    const { desc } = entry;
    const [width, height, layers = 1] = grown(desc.size).map((it) => Math.max(Math.round(it), 1));
    const format = desc.format ?? "rgba8unorm";
    const [first] = entry.all;
    const mipLevelCount = desc.mipLevelCount ?? 1;
    const isAsLarge = first?.width === width && first.height === height && first.depthOrArrayLayers === layers;
    const isAsBefore = isAsLarge && entry.format === format && first.mipLevelCount === mipLevelCount;
    if (isAsBefore && entry.source === desc.source) return entry;
    this.#byArray.delete(entry.source);
    Object.assign(entry, { format, source: desc.source });
    if (desc.source && typeof desc.source === "object") this.#byArray.set(desc.source, entry);
    const { TEXTURE_BINDING, COPY_DST, COPY_SRC, RENDER_ATTACHMENT } = GPUTextureUsage;
    const dimension = desc.dimension === "3d" ? "3d" : "2d";
    const canBeTarget = !isCompressed(format) && !desc.source && dimension === "2d";
    const usage = TEXTURE_BINDING | COPY_DST | COPY_SRC | (canBeTarget ? RENDER_ATTACHMENT : 0);
    entry.all.forEach((it) => it.destroy());
    const how = { label: entry.name, size: [width, height, layers], dimension, format, usage, mipLevelCount };
    entry.all = Array.from({ length: entry.isTwice ? 2 : 1 }, () => this.#device.createTexture(how));
    entry.views = entry.all.map((it) => it.createView({ dimension: desc.dimension ?? "2d" }));
    const target = (it, baseArrayLayer) =>
      it.createView({ dimension: "2d", baseMipLevel: 0, mipLevelCount: 1, baseArrayLayer, arrayLayerCount: 1 });
    const targets = (it) => Array.from({ length: layers }, (_, layer) => target(it, layer));
    entry.targets = canBeTarget ? entry.all.map(targets) : [];
    entry.version++;
    return entry;
  }

  writeTexture(source, [x, y, z = 0, level = 0], [width, height, layers = 1], bytes) {
    const byArray = () =>
      this.#byArray.get(source) ?? [...this.#textures.values()].find((it) => it.desc.source === source);
    const entry = typeof source === "string" ? this.texture(source) : byArray();
    if (!entry) {
      this.#early.push(() => this.writeTexture(source, [x, y, z, level], [width, height, layers], bytes));
      return;
    }
    this.sized(entry);
    const { all: [texture], format } = entry;
    const block = isCompressed(format) ? 4 : 1;
    const rows = Math.ceil(height / block);
    const size = [Math.ceil(width / block) * block, rows * block, layers];
    const layout = { bytesPerRow: bytes.byteLength / rows / layers, rowsPerImage: rows };
    this.#device.queue.writeTexture({ texture, mipLevel: level, origin: [x, y, z] }, bytes, layout, size);
  }

  /** The bytes of a texture without gaps: { width, height, format, bytes }. */
  async pixels(texture, layer = 0) {
    const { width, height, format } = texture;
    const row = width * TEXEL[format];
    const bytesPerRow = Math.ceil(row / ROW) * ROW;
    const from = await this.#fetch(bytesPerRow * height, (encoder, buffer) =>
      encoder.copyTextureToBuffer({ texture, origin: [0, 0, layer] }, { buffer, bytesPerRow }, [width, height]));
    const bytes = new Uint8Array(row * height);
    for (let y = 0; y < height; y++) bytes.set(from.subarray(y * bytesPerRow, y * bytesPerRow + row), y * row);
    return { width, height, format, bytes };
  }

  // Both

  /** Sends what files wrote before they were taken over. */
  settle() {
    this.#early.splice(0).forEach((again) => again());
  }

  /** Makes all as large as it has to be in this frame. */
  begin() {
    for (const entry of this.#buffers.values()) {
      if (typeof entry.value === "function") this.#room(entry, entry.value(1));
    }
    for (const entry of this.#textures.values()) {
      this.sized(entry);
      entry.isClear = false;
    }
  }

  /** Bytes on the card. */
  get bytes() {
    const textures = [...this.#textures.values()].flatMap(({ all, format }) => all.map((it) => {
      const texels = it.width * it.height * it.depthOrArrayLayers * (it.mipLevelCount > 1 ? 4 / 3 : 1);
      return texels * (isCompressed(format) ? 1 : TEXEL[format] ?? 4);
    }));
    const buffers = [...this.#buffers.values()].map((it) => it.bytes);
    return [...buffers, ...textures].reduce((sum, it) => sum + it, 0);
  }
}
