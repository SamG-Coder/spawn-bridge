// Pictures as numbers: brought to one size, the right way up, with smaller and smaller copies for what is far away.

const light = Float32Array.from({ length: 256 }, (_, value) => {
  const share = value / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
});

const dark = (share) => 255 * (share <= 0.0031308 ? share * 12.92 : 1.055 * share ** (1 / 2.4) - 0.055);

/** Whatever a `DataTexture` holds as four bytes for each texel. */
export function asBytes(data, texels) {
  const parts = data.length / texels;
  if (parts === 4 && (data instanceof Uint8Array || data instanceof Uint8ClampedArray)) return data;
  const scale = data instanceof Float32Array ? 255 : data instanceof Uint16Array ? 1 / 257 : 1;
  const bytes = new Uint8ClampedArray(texels * 4).fill(255);
  for (let texel = 0; texel < texels; texel += 1) {
    for (let part = 0; part < parts; part += 1) bytes[texel * 4 + part] = data[texel * parts + part] * scale;
  }
  return bytes;
}

/** Turns a picture upside down. */
export function flipped(bytes, width, height) {
  const turned = new Uint8Array(bytes.length);
  const row = width * 4;
  for (let y = 0; y < height; y += 1) turned.set(bytes.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
  return turned;
}

/** A picture in another size. Each new texel lies between the four old ones around it. */
export function resized(bytes, width, height, side) {
  if (width === side && height === side) return bytes;
  // Halve it first, as long as texels would be passed over.
  if (width >= side * 2 && height >= side * 2 && width % 2 === 0 && height % 2 === 0) {
    return resized(smaller(bytes, width, height, false), width / 2, height / 2, side);
  }
  const result = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    const down = ((y + 0.5) * height) / side - 0.5 + height;
    const [top, below] = [Math.floor(down) % height, (Math.floor(down) + 1) % height];
    const low = down % 1;
    for (let x = 0; x < side; x += 1) {
      const across = ((x + 0.5) * width) / side - 0.5 + width;
      const [left, right] = [Math.floor(across) % width, (Math.floor(across) + 1) % width];
      const far = across % 1;
      for (let part = 0; part < 4; part += 1) {
        const at = (row, column) => bytes[(row * width + column) * 4 + part];
        const upper = at(top, left) * (1 - far) + at(top, right) * far;
        const lower = at(below, left) * (1 - far) + at(below, right) * far;
        result[(y * side + x) * 4 + part] = Math.round(upper * (1 - low) + lower * low);
      }
    }
  }
  return result;
}

/** The same picture with half as many texels each way. Colours are mixed as light, as graphics cards do it. */
export function smaller(bytes, width, height, isColor) {
  const [across, down] = [Math.max(width >> 1, 1), Math.max(height >> 1, 1)];
  const result = new Uint8Array(across * down * 4);
  const [right, below] = [width > 1 ? 4 : 0, height > 1 ? width * 4 : 0];
  for (let y = 0, to = 0; y < down; y += 1) {
    for (let x = 0; x < across; x += 1, to += 4) {
      const from = (y * 2 * width + x * 2) * 4;
      for (let part = 0; part < 4; part += 1) {
        const at = from + part;
        const [a, b, c, d] = [bytes[at], bytes[at + right], bytes[at + below], bytes[at + right + below]];
        const mixed = isColor && part < 3 ? dark((light[a] + light[b] + light[c] + light[d]) / 4) : (a + b + c + d) / 4;
        result[to + part] = Math.round(mixed);
      }
    }
  }
  return result;
}

/** A square picture and all smaller ones, down to a single texel. */
export function levelsOf(bytes, side, isColor) {
  const levels = [bytes];
  for (let wide = side; wide > 1; wide >>= 1) levels.push(smaller(levels.at(-1), wide, wide, isColor));
  return levels;
}
