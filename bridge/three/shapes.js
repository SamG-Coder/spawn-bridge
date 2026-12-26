// Turns a `BufferGeometry` into numbers for the graphics card.
//
// Every corner takes the same ten words, whatever the geometry brings, so that one shader can read all of them:
// place (3 floats), normal (1 word), place on the picture (2 floats), colour (2 words), wind (2 words).
//
// Triangles are drawn in pieces of the same length. This way the engine can draw everything there is with one call, in
// which each copy is a piece of something.

export const WORDS = 10;
/** Corners in a piece: 64 triangles. */
export const PIECE = 192;

const float = new Float32Array(1);
const bits = new Uint32Array(float.buffer);

/** A number as a float of 16 bits. */
export function half(value) {
  float[0] = value;
  const [all] = bits;
  const sign = (all >>> 16) & 0x8000;
  const exponent = ((all >>> 23) & 0xff) - 112;
  if (exponent <= 0) return sign;
  if (exponent >= 31) return sign | 0x7bff;
  return sign | (exponent << 10) | ((all >>> 13) & 0x3ff);
}

const halves = (first, second) => (half(first) | (half(second) << 16)) >>> 0;

/** A direction as a place on an unfolded octahedron, in 16 bits for each of the two numbers. */
export function direction(x, y, z) {
  const length = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let [across, up] = [x / length, y / length];
  if (z < 0) {
    [across, up] = [
      (1 - Math.abs(up)) * (across < 0 ? -1 : 1),
      (1 - Math.abs(across)) * (up < 0 ? -1 : 1),
    ];
  }
  const [low, high] = [across, up].map((part) => Math.round(Math.min(Math.max(part, -1), 1) * 32767) & 0xffff);
  return (low | (high << 16)) >>> 0;
}

/**
 * Lays out a geometry. Returns the `corners`, the `indices` of its triangles, counted from its own first corner, and
 * `ranges`: which pieces are to be drawn with which material, each `{ first, pieces, material }`.
 */
export function layOut(geometry) {
  const { position, normal, uv, color, wind } = geometry.attributes;
  const corners = new Uint32Array(position.count * WORDS);
  const floats = new Float32Array(corners.buffer);
  for (let index = 0, at = 0; index < position.count; index += 1, at += WORDS) {
    floats[at] = position.getX(index);
    floats[at + 1] = position.getY(index);
    floats[at + 2] = position.getZ(index);
    corners[at + 3] = normal ? direction(normal.getX(index), normal.getY(index), normal.getZ(index)) : 0;
    if (uv) floats[at + 4] = uv.getX(index);
    if (uv) floats[at + 5] = uv.getY(index);
    corners[at + 6] = color ? halves(color.getX(index), color.getY(index)) : 0x3c003c00;
    corners[at + 7] = color ? halves(color.getZ(index), 1) : 0x3c003c00;
    if (!wind) continue;
    corners[at + 8] = halves(wind.getX(index), wind.getY(index));
    corners[at + 9] = halves(wind.itemSize > 2 ? wind.getZ(index) : 0, wind.itemSize > 3 ? wind.getW(index) : 0);
  }
  return { corners, ...cut(geometry) };
}

/** Cuts the triangles into pieces. What is missing in the last piece of a range is filled up with nothing. */
export function cut({ index, attributes, groups, drawRange }) {
  const all = index?.count ?? attributes.position.count;
  const end = Math.min(all, drawRange.start + drawRange.count);
  const wanted = groups.length > 0 ? groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
  const ranges = [];
  let first = 0;
  for (const { start, count, materialIndex } of wanted) {
    const from = Math.max(start, drawRange.start);
    const length = Math.min(start + count, end) - from;
    if (length <= 0) continue;
    const pieces = Math.ceil(length / PIECE);
    ranges.push({ first, pieces, material: materialIndex ?? 0, from, length });
    first += pieces * PIECE;
  }
  const indices = new Uint32Array(first);
  for (const { first: to, from, length } of ranges) {
    for (let at = 0; at < length; at += 1) indices[to + at] = index ? index.array[from + at] : from + at;
  }
  return { indices, ranges: ranges.map(({ first, pieces, material }) => ({ first, pieces, material })) };
}

/** Changes whenever somebody has said that a geometry is new. */
export function versionOf({ attributes, index }) {
  let version = index?.version ?? 0;
  for (const name of ["position", "normal", "uv", "color", "wind"]) {
    const attribute = attributes[name];
    if (attribute) version += attribute.version ?? attribute.data?.version ?? 0;
  }
  return version;
}
