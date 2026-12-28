// The pictures of materials, in the layers of one texture. Spawn wants to know beforehand which textures there are, so
// this one begins empty and gets its size with the scene.

import { asBytes, levelsOf, resized } from "../gpu/texels.js";

export const textures = {
  tracedPictures: {
    ...{ source: new Uint8Array(0), size: [4, 4, 1], dimension: "2d-array" },
    ...{ format: "rgba8unorm-srgb", mipLevelCount: 1 },
  },
};

/** Brings pictures to the card, each { width, height, data }. All get the same `side` in texels, a power of two. */
export function hang(pictures, side) {
  const levels = Math.log2(side) + 1;
  // The engine looks at a texture again when its source is another one. An empty one is filled by us.
  Object.assign(textures.tracedPictures, {
    size: [side, side, Math.max(pictures.length, 1)],
    mipLevelCount: levels,
    source: new DataView(new ArrayBuffer(0)),
  });
  pictures.forEach(({ width, height, data }, layer) => {
    const bytes = resized(asBytes(data, width * height), width, height, side);
    levelsOf(bytes, side, true).forEach((texels, level) => {
      const wide = side >> level;
      gpu.writeTexture(textures.tracedPictures.source, [0, 0, layer, level], [wide, wide, 1], texels);
    });
  });
}
