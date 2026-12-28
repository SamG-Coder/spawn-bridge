// The little that the renderer has to know of places in space. Matrices have 16 numbers, column by column, as in
// WebGPU and Three.js.

export const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scaled = (a, much) => [a[0] * much, a[1] * much, a[2] * much];
export const unit = (a) => scaled(a, 1 / (Math.hypot(...a) || 1));

/** Three rows of a matrix, twelve numbers: whatever is moved by them needs no fourth. */
export const rowsOf = (m) => [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]];

/** The rows of the matrix that leads back. A thing that is squeezed flat has none: it is as good as gone. */
export function rowsBack(m) {
  const [x, y, z, at] = [0, 4, 8, 12].map((i) => [m[i], m[i + 1], m[i + 2]]);
  const size = dot(x, cross(y, z));
  if (!Number.isFinite(1 / size)) return null;
  const rows = [cross(y, z), cross(z, x), cross(x, y)].map((row) => scaled(row, 1 / size));
  return rows.flatMap((row) => [...row, -dot(row, at)]);
}

/** The box around a box that a matrix has moved. */
export function movedBox(box, m) {
  const moved = [m[12], m[13], m[14], m[12], m[13], m[14]];
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      const [a, b] = [m[4 * column + row] * box[column], m[4 * column + row] * box[column + 3]];
      moved[row] += Math.min(a, b);
      moved[row + 3] += Math.max(a, b);
    }
  }
  return moved;
}

/** A matrix that turns around the upright axis by `turn`, then moves to `at`. `size` stretches before that. */
export function placeAt(at, turn = 0, size = [1, 1, 1]) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [x, y, z] = size;
  return [c * x, 0, -s * x, 0, 0, y, 0, 0, s * z, 0, c * z, 0, ...at, 1];
}
