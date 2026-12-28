// Reads pictures in PNG, so that nothing has to be installed for them.

import { inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from("\x89PNG\r\n\x1a\n", "latin1");
/** Numbers of a texel, by the kind of the picture: grey, colours, a palette, and the first two with alpha. */
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export const isPng = (bytes) => SIGNATURE.equals(bytes.subarray(0, SIGNATURE.length));

/** Returns `width`, `height` and `texels` with four bytes for each. Of 16 bits the upper eight are kept. */
export function readPng(bytes) {
  if (!isPng(bytes)) throw new Error("this is not a PNG");
  const chunks = {};
  for (let at = SIGNATURE.length; at + 8 <= bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const name = bytes.toString("latin1", at + 4, at + 8);
    (chunks[name] ??= []).push(bytes.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const [head] = chunks.IHDR;
  const [width, height] = [head.readUInt32BE(0), head.readUInt32BE(4)];
  const [bits, kind, , , interlace] = head.subarray(8);
  if (interlace) throw new Error("this PNG comes in passes (Adam7). Save it without");
  const channels = CHANNELS[kind];
  const rows = unfiltered(inflateSync(Buffer.concat(chunks.IDAT)), width, height, bits * channels);

  const sample = samplesOf(rows, Math.ceil((width * bits * channels) / 8), bits);
  const [palette, clear] = [chunks.PLTE?.[0], chunks.tRNS?.[0]];
  // Numbers with fewer than eight bits go up to the whole byte.
  const full = 255 / (2 ** Math.min(bits, 8) - 1);
  const texels = new Uint8Array(4 * width * height);
  const isClear = (own) => own.every((v, k) => v === clear.readUInt16BE(2 * k) >> Math.max(bits - 8, 0));
  const texelOf = {
    0: ([v]) => [v * full, v * full, v * full, clear && isClear([v]) ? 0 : 255],
    2: (own) => [...own, clear && isClear(own) ? 0 : 255],
    3: ([v]) => [...palette.subarray(3 * v, 3 * v + 3), clear?.[v] ?? 255],
    4: ([v, alpha]) => [v, v, v, alpha],
    6: (own) => own,
  }[kind];
  const own = new Array(channels);
  for (let at = 0; at < width * height; at += 1) {
    const [x, y] = [at % width, Math.floor(at / width)];
    for (let k = 0; k < channels; k += 1) own[k] = sample(x * channels + k, y);
    texels.set(texelOf(own), 4 * at);
  }
  return { width, height, texels };
}

/** How to read the number `x` of a row. */
function samplesOf(rows, length, bits) {
  if (bits >= 8) return (x, y) => rows[y * length + (x * bits) / 8];
  return (x, y) => (rows[y * length + ((x * bits) >> 3)] >> (8 - bits - ((x * bits) & 7))) & (2 ** bits - 1);
}

/** Every row is written as the difference from its neighbours to the left and above. Its first byte says how. */
function unfiltered(packed, width, height, bitsOfTexel) {
  const [length, back] = [Math.ceil((width * bitsOfTexel) / 8), Math.max(bitsOfTexel >> 3, 1)];
  const rows = Buffer.alloc(length * height);
  for (let y = 0; y < height; y += 1) {
    const filter = packed[y * (length + 1)];
    for (let x = 0; x < length; x += 1) {
      const at = y * length + x;
      const left = x >= back ? rows[at - back] : 0;
      const above = y > 0 ? rows[at - length] : 0;
      const corner = x >= back && y > 0 ? rows[at - length - back] : 0;
      const guess = [0, left, above, (left + above) >> 1, nearest(left, above, corner)][filter];
      rows[at] = packed[y * (length + 1) + 1 + x] + guess;
    }
  }
  return rows;
}

/** Which of three neighbours is closest to where all of them point. */
function nearest(left, above, corner) {
  const [a, b, c] = [Math.abs(above - corner), Math.abs(left - corner), Math.abs(left + above - 2 * corner)];
  if (a <= b && a <= c) return left;
  return b <= c ? above : corner;
}
