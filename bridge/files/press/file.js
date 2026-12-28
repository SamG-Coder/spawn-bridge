// What a pressed file consists of: a short head in words, and behind it the parts, which are bytes.
//
// It begins with four letters and the length of the head. The head says for each mesh and each picture where its part
// lies, counted from the end of the head, and how long it is. docs/press.md describes all of it.

const LETTERS = "SBP1";
const BEGIN = 8;

/** Bytes of a block, and texels along its side. */
export const BLOCK = 16;
export const SIDE = 4;

/** What the texels of a picture are, by the numbers that the core has for it, and what a card calls them. */
export const USES = {
  color: { number: 0, blocks: "bc7-rgba-unorm-srgb", plain: "rgba8unorm-srgb" },
  data: { number: 1, blocks: "bc7-rgba-unorm", plain: "rgba8unorm" },
  normal: { number: 2, blocks: "bc5-rg-unorm", plain: "rgba8unorm" },
};

/** Puts a file together. `head` has lists of things with a `part`, which are bytes here and become places. */
export function written({ meshes, pictures, ...others }) {
  const parts = [];
  let end = 0;
  const placed = ({ part, ...facts }) => {
    parts.push(part);
    end += part.length;
    return { ...facts, part: [end - part.length, part.length] };
  };
  const head = { meshes: meshes.map(placed), pictures: pictures.map(placed), ...others };
  const words = new TextEncoder().encode(JSON.stringify(head));
  const file = new Uint8Array(BEGIN + words.length + end);
  file.set(new TextEncoder().encode(LETTERS));
  new DataView(file.buffer).setUint32(LETTERS.length, words.length, true);
  file.set(words, BEGIN);
  let at = BEGIN + words.length;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}

/** The head of a file, with bytes for each `part` again. */
export function opened(file) {
  const bytes = ArrayBuffer.isView(file)
    ? new Uint8Array(file.buffer, file.byteOffset, file.byteLength)
    : new Uint8Array(file);
  const letters = String.fromCharCode(...bytes.subarray(0, LETTERS.length));
  if (letters !== LETTERS) throw new Error("this file was not pressed, or by another version of spawn-bridge");
  const from = BEGIN + new DataView(bytes.buffer, bytes.byteOffset).getUint32(LETTERS.length, true);
  const { meshes, pictures, ...others } = JSON.parse(new TextDecoder().decode(bytes.subarray(BEGIN, from)));
  const whole = ({ part: [at, length], ...facts }) => {
    if (from + at + length > bytes.length) throw new Error("this pressed file is not complete");
    return { ...facts, part: bytes.subarray(from + at, from + at + length) };
  };
  return { meshes: meshes.map(whole), pictures: pictures.map(whole), ...others };
}

/** All levels of a picture from the largest to a single texel, and where the blocks of each are. */
export function levelsOf(width, height) {
  const levels = [];
  for (let [w, h, at] = [width, height, 0]; ; [w, h] = [Math.max(w >> 1, 1), Math.max(h >> 1, 1)]) {
    const [across, rows] = [Math.ceil(w / SIDE), Math.ceil(h / SIDE)];
    levels.push({ width: w, height: h, rows, bytesPerRow: across * BLOCK, at });
    at += across * rows * BLOCK;
    if (w === 1 && h === 1) return levels;
  }
}
