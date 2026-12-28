// Pictures as numbers: brought to one size, the right way up, with smaller and smaller copies for what is far away.

const light = Float32Array.from({ length: 256 }, (_, value) => {
  const share = value / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
});

/** The number for an amount of light, in steps so fine that the darkest colours keep apart. */
const STEPS = 2 ** 14;
const dark = Uint8Array.from({ length: STEPS + 1 }, (_, step) => {
  const share = step / STEPS;
  return Math.round(255 * (share <= 0.0031308 ? share * 12.92 : 1.055 * share ** (1 / 2.4) - 0.055));
});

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
  // Spawn stops a game that does too much at once, and phones are slow. So whatever is the same in every row is worked
  // out once.
  const result = new Uint8Array(side * side * 4);
  const [columns, rows] = [neighbours(width, side), neighbours(height, side)];
  for (let y = 0, to = 0; y < side; y += 1) {
    const [top, below, low] = [rows.first[y] * width * 4, rows.second[y] * width * 4, rows.share[y]];
    for (let x = 0; x < side; x += 1, to += 4) {
      const [left, right, far] = [columns.first[x] * 4, columns.second[x] * 4, columns.share[x]];
      const [a, b, c, d] = [(1 - far) * (1 - low), far * (1 - low), (1 - far) * low, far * low];
      const [p, q, r, s] = [top + left, top + right, below + left, below + right];
      result[to] = bytes[p] * a + bytes[q] * b + bytes[r] * c + bytes[s] * d + 0.5;
      result[to + 1] = bytes[p + 1] * a + bytes[q + 1] * b + bytes[r + 1] * c + bytes[s + 1] * d + 0.5;
      result[to + 2] = bytes[p + 2] * a + bytes[q + 2] * b + bytes[r + 2] * c + bytes[s + 2] * d + 0.5;
      result[to + 3] = bytes[p + 3] * a + bytes[q + 3] * b + bytes[r + 3] * c + bytes[s + 3] * d + 0.5;
    }
  }
  return result;
}

/** For each of `to` texels in a row the two of `from` that it lies between, and how much the second one counts. */
function neighbours(from, to) {
  const found = { first: new Uint32Array(to), second: new Uint32Array(to), share: new Float64Array(to) };
  for (let n = 0; n < to; n += 1) {
    const place = ((n + 0.5) * from) / to - 0.5 + from;
    found.first[n] = Math.floor(place) % from;
    found.second[n] = (Math.floor(place) + 1) % from;
    found.share[n] = place % 1;
  }
  return found;
}

/** The same picture with half as many texels each way. Colours are mixed as light, as graphics cards do it. */
export function smaller(bytes, width, height, isColor) {
  const [across, down] = [Math.max(width >> 1, 1), Math.max(height >> 1, 1)];
  const result = new Uint8Array(across * down * 4);
  const [right, below] = [width > 1 ? 4 : 0, height > 1 ? width * 4 : 0];
  const plain = (at) => (bytes[at] + bytes[at + right] + bytes[at + below] + bytes[at + right + below] + 2) >> 2;
  const lit = (at) => {
    const upper = light[bytes[at]] + light[bytes[at + right]];
    const sum = upper + light[bytes[at + below]] + light[bytes[at + right + below]];
    return dark[(sum * (STEPS / 4) + 0.5) | 0];
  };
  const mix = isColor ? lit : plain;
  for (let y = 0, to = 0; y < down; y += 1) {
    for (let x = 0, from = y * 2 * width * 4; x < across; x += 1, to += 4, from += 8) {
      result[to] = mix(from);
      result[to + 1] = mix(from + 1);
      result[to + 2] = mix(from + 2);
      result[to + 3] = plain(from + 3);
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
