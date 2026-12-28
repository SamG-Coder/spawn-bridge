// The pictures of materials. Spawn wants to know beforehand which textures there are, so all of a game's lie in two
// that have many layers of the same size: one for colours, one for everything that only means numbers.

import { size as SIDE } from "./settings.js";
import { asBytes, flipped, levelsOf, resized } from "../gpu/texels.js";

const empty = (format) => ({
  source: new Uint8Array(0),
  size: [4, 4, 1],
  dimension: "2d-array",
  format,
  mipLevelCount: 1,
});

export const textures = { threeColors: empty("rgba8unorm-srgb"), threeValues: empty("rgba8unorm") };

const LEVELS = Math.log2(SIDE) + 1;

/** Milliseconds of a frame after which no further picture is begun. Spawn stops whoever takes too long. */
const LONG = 40;
let since = 0;

/** Sends whatever pictures are new: many of them take several frames. */
export function send() {
  since = Date.now();
  colors.send();
  values.send();
}

/** Whether all pictures that the game has are where the shaders look for them. */
export const areThere = () => colors.isFinished && values.isFinished;

// The game stands still until all of them are there, so nobody else goes on with it.
on("frame", () => {
  if (!areThere()) send();
});

class Shelf {
  /** The layer of each texture, and the version of it that lies there. */
  #known = new Map();
  #room = 0;
  /** Whether the array has to be made anew. The engine only looks again when its source is of another type. */
  #isClosing = false;
  /** Whether everything that has arrived was sent. */
  isFinished = true;

  constructor(array, isColor) {
    this.array = array;
    this.isColor = isColor;
  }

  /** The layer that belongs to a texture, or -1 if there is none. */
  layerOf(texture) {
    if (!texture?.image && !texture?.mipmaps?.length) return -1;
    if (!this.#known.has(texture)) {
      const used = new Set([...this.#known.values()].map(({ layer }) => layer));
      let layer = 0;
      while (used.has(layer)) layer += 1;
      this.#known.set(texture, { layer, version: -1 });
      texture.addEventListener?.("dispose", () => this.#known.delete(texture));
    }
    return this.#known.get(texture).layer;
  }

  /** Sends what is new. */
  send() {
    this.isFinished = false;
    const layers = Math.max(-1, ...[...this.#known.values()].map(({ layer }) => layer)) + 1;
    if (layers > this.#room && this.#room > 0 && !this.#isClosing) {
      // For this frame there are no pictures. The next one has them all, and more room.
      Object.assign(this.array, { size: [4, 4, 1], mipLevelCount: 1, source: new Uint8Array(0) });
      this.#isClosing = true;
      return;
    }
    if (layers > this.#room) {
      this.#room = Math.max(8, Math.ceil(layers * 1.5));
      this.#isClosing = false;
      // The engine keeps no copy of what is written to a view of bytes, for clips of the last half minute.
      const source = new DataView(new ArrayBuffer(0));
      Object.assign(this.array, { size: [SIDE, SIDE, this.#room], mipLevelCount: LEVELS, source });
      for (const known of this.#known.values()) known.version = -1;
    }
    for (const [texture, known] of this.#known) {
      if (known.version === texture.version) continue;
      if (Date.now() - since > LONG) return;
      const levels = read(texture, this.isColor);
      if (!levels) continue;
      known.version = texture.version;
      levels.forEach((bytes, level) => {
        const side = SIDE >> level;
        gpu.writeTexture(this.array.source, [0, 0, known.layer, level], [side, side, 1], bytes);
      });
    }
    this.isFinished = true;
  }
}

export const colors = new Shelf(textures.threeColors, true);
export const values = new Shelf(textures.threeValues, false);

/** A texture in every size, or null if its picture has not been loaded yet. */
function read(texture, isColor) {
  const { image, flipY, mipmaps } = texture;
  // Whoever has made the smaller copies themselves had a reason to.
  if (mipmaps?.length === LEVELS && mipmaps[0].width === SIDE && mipmaps[0].height === SIDE && !flipY) {
    return mipmaps.map(({ data }) => new Uint8Array(data));
  }
  const { width, height } = image ?? mipmaps[0];
  if (!width || !height) return null;
  let bytes = image?.data ? asBytes(image.data, width * height) : paintedBy(image, width, height);
  if (!bytes) return null;
  if (flipY) bytes = flipped(bytes, width, height);
  return levelsOf(resized(bytes, width, height, SIDE), SIDE, isColor);
}

/** What can be seen on an image, a canvas or a bitmap. */
function paintedBy(image, width, height) {
  const picture = image.surface ?? image.bitmap ?? image;
  if (image.complete === false) return null;
  const pen = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  pen.drawImage(picture, 0, 0, width, height);
  return new Uint8Array(pen.getImageData(0, 0, width, height).data.buffer);
}
