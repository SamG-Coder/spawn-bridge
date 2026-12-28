// The pictures on the floor, the rug and the walls, painted by sums.

const SIDE = 512;

/** The same chance each time, for whole numbers. */
function chance(x, y, salt = 0) {
  let it = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 2147483647);
  it = Math.imul(it ^ (it >>> 13), 1274126177);
  return ((it ^ (it >>> 16)) >>> 0) / 2 ** 32;
}

/** Smooth hills of chance that go on over the edges. `across` and `down` count them. */
function hills(x, y, across, down, salt) {
  const [u, v] = [x * across, y * down];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const soft = (it) => it * it * (3 - 2 * it);
  const [a, b] = [soft(u - i), soft(v - j)];
  const at = (di, dj) => chance((i + di) % across, (j + dj) % down, salt);
  return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
}

/** Paints a picture: `colour(x, y)` returns red, green and blue between 0 and 1 for a place between 0 and 1. */
function painted(colour) {
  const data = new Uint8Array(SIDE * SIDE * 4).fill(255);
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      colour(x / SIDE, y / SIDE).forEach((it, i) => {
        data[4 * (y * SIDE + x) + i] = 255 * Math.min(Math.max(it, 0), 1);
      });
    }
  }
  return { width: SIDE, height: SIDE, data };
}

/** Boards side by side, each cut from another piece of wood. */
export const boards = () =>
  painted((x, y) => {
    const count = 8;
    const board = Math.floor(y * count);
    const along = (x + chance(board, 1)) % 1;
    const inside = (y * count) % 1;
    const isGap = inside < 0.02 || inside > 0.98 || along < 0.003;
    const grain = hills(along, y, 6, 128, 2) * 0.5 + hills(along, y, 24, 256, 3) * 0.3;
    const tone = (0.62 + 0.2 * chance(board, 4) - 0.22 * grain) * (isGap ? 0.35 : 1);
    return [tone, tone * 0.72, tone * 0.47];
  });

/** Stripes and squares of wool. */
export const rug = () =>
  painted((x, y) => {
    const wool = 0.86 + 0.14 * chance(Math.floor(x * 256), Math.floor(y * 256), 5);
    const [far, step] = [Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) * 2, Math.floor(x * 16) + Math.floor(y * 16)];
    const colours = [[0.56, 0.16, 0.13], [0.85, 0.76, 0.6], [0.16, 0.23, 0.33]];
    const which = far > 0.9 ? 2 : far > 0.82 ? 1 : step % 2 === 0 ? 0 : (step >> 1) % 2 === 0 ? 2 : 0;
    return colours[which].map((it) => it * wool);
  });

/** Plaster that somebody has painted by hand. */
export const plaster = () =>
  painted((x, y) => {
    const tone = 0.86 + 0.05 * hills(x, y, 6, 6, 6) + 0.03 * hills(x, y, 40, 40, 7);
    return [tone, tone * 0.965, tone * 0.9];
  });
