// Models that are made by reckoning, for the tests of the press and for its figures: a ball, a rough land, a knot.

const TAU = 2 * Math.PI;

/** The same numbers every time, from 0 to 1. */
export function dice(seed = 1) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

/** A grid of corners, `at(u, v)` giving the place of each. Normals are worked out from the places around it. */
export function sheet(across, down, at, colorAt = null) {
  const lists = { positions: [], normals: [], uvs: [], colors: [] };
  const STEP = 1e-4;
  for (let row = 0; row <= down; row += 1) {
    for (let column = 0; column <= across; column += 1) {
      const [u, v] = [column / across, row / down];
      const sides = [[STEP, 0], [0, STEP]].map(([a, b]) => minus(at(u + a, v + b), at(u - a, v - b)));
      lists.positions.push(...at(u, v));
      lists.normals.push(...even(cross(...sides), at(u, v)));
      lists.uvs.push(u, v);
      if (colorAt) lists.colors.push(...colorAt(u, v));
    }
  }
  const corner = (column, row) => row * (across + 1) + column;
  const indices = Array.from({ length: across * down }, (_, n) => {
    const [x, y] = [n % across, Math.floor(n / across)];
    const [a, b, c, d] = [corner(x, y), corner(x + 1, y), corner(x, y + 1), corner(x + 1, y + 1)];
    return [a, b, c, b, d, c];
  }).flat();
  const [positions, normals, uvs] = [lists.positions, lists.normals, lists.uvs].map((list) => Float32Array.from(list));
  const colors = colorAt ? Float32Array.from(lists.colors) : null;
  return { positions, normals, uvs, colors, indices: Uint32Array.from(indices) };
}

const minus = (a, b) => a.map((value, k) => value - b[k]);
const cross = (a, b) => [0, 1, 2].map((k) => a[(k + 1) % 3] * b[(k + 2) % 3] - a[(k + 2) % 3] * b[(k + 1) % 3]);

/** Length one, or the direction of `otherwise` where the sheet has no width. */
function even(vector, otherwise) {
  const length = Math.hypot(...vector);
  return length > 1e-12 ? vector.map((value) => value / length) : even(otherwise, [0, 1, 0]);
}

/** A ball of radius one, whose corners meet at its poles. */
export const ball = (count = 64) =>
  sheet(2 * count, count, (u, v) => {
    const [round, high] = [u * TAU, v * Math.PI];
    return [Math.sin(high) * Math.cos(round), Math.cos(high), Math.sin(high) * Math.sin(round)];
  });

/** Hills with rough ground, 100 long and wide. Its colours go with the height. */
export function land(count = 256) {
  const waves = Array.from({ length: 40 }, waveOf(dice(5)));
  const height = (u, v) => waves.reduce((sum, [a, b, c, h]) => sum + h * Math.sin(a * u + b * v + c), 0);
  const colorAt = (u, v) => [0.3, 0.4, 0.2].map((value) => Math.min(Math.max(value + height(u, v) / 30, 0), 1));
  return sheet(count, count, (u, v) => [100 * u, height(u, v), 100 * v], colorAt);
}

const waveOf = (chance) => (_, n) => {
  const [turn, fine] = [chance() * TAU, 4 * 1.12 ** n];
  return [Math.cos(turn) * fine, Math.sin(turn) * fine, chance() * TAU, 12 / fine];
};

/** A tube that goes round itself twice and three times. */
export const knot = (count = 512) =>
  sheet(count, 32, (u, v) => {
    const line = (at) => {
      const [t, r] = [at * TAU, 2 + Math.cos(3 * at * TAU)];
      return [r * Math.cos(2 * t), r * Math.sin(2 * t), Math.sin(3 * t)];
    };
    const along = even(minus(line(u + 1e-3), line(u - 1e-3)));
    const side = even(cross(along, [0, 0, 1]), [1, 0, 0]);
    const up = cross(side, along);
    const [a, b] = [Math.cos(v * TAU), Math.sin(v * TAU)];
    return line(u).map((value, k) => value + 0.4 * (a * side[k] + b * up[k]));
  });

/** Spots of colour with fine grain, and the slopes of the same surface as a picture of normals. */
export function pictures(size = 256) {
  const chance = dice(9);
  const waves = Array.from({ length: 24 }, (_, n) => {
    // Whole numbers of waves, so that the picture goes on at its edges.
    const [a, b] = [0, 1].map(() => Math.round((chance() - 0.5) * 2 ** (2 + n / 4)));
    return [a, b, chance() * TAU, 1 / Math.hypot(a, b, 1)];
  });
  const [color, normal] = [new Uint8Array(4 * size * size), new Uint8Array(4 * size * size)];
  for (let n = 0; n < size * size; n += 1) {
    const [u, v] = [(n % size) / size, Math.floor(n / size) / size];
    let [height, dx, dy] = [0, 0, 0];
    for (const [a, b, c, h] of waves) {
      const at = TAU * (a * u + b * v) + c;
      height += h * Math.sin(at);
      dx += (h * a * Math.cos(at)) / 8;
      dy += (h * b * Math.cos(at)) / 8;
    }
    const grain = 8 * (chance() - 0.5);
    color.set([140 + 40 * height + grain, 110 + 25 * height + grain, 80 - 20 * height + grain, 255].map(byte), 4 * n);
    const [x, y, z] = even([-dx, -dy, 1]);
    normal.set([x, y, z].map((value) => byte(127.5 * (1 + value))).concat(255), 4 * n);
  }
  return [
    { name: "spots", use: "color", width: size, height: size, texels: color },
    { name: "slopes", use: "normal", width: size, height: size, texels: normal },
  ];
}

const byte = (value) => Math.min(Math.max(Math.round(value), 0), 255);

/** Writes a GLB. `meshes` are as above and may have a `material`, `nodes` are as in glTF, `images` finished files. */
export function glb({ meshes, nodes, images = [], ...others }) {
  const [views, accessors, parts] = [[], [], []];
  let end = 0;
  const view = (bytes) => {
    const padded = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
    views.push({ buffer: 0, byteOffset: end, byteLength: bytes.length });
    parts.push(padded);
    end += padded.length;
    return views.length - 1;
  };
  const TYPES = { 1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4" };
  const add = (list, columns) => {
    const bufferView = view(Buffer.from(list.buffer, list.byteOffset, list.byteLength));
    const componentType = list instanceof Uint32Array ? 5125 : 5126;
    return accessors.push({ bufferView, componentType, count: list.length / columns, type: TYPES[columns] }) - 1;
  };
  const json = {
    asset: { version: "2.0" },
    meshes: meshes.map(({ name, material, positions, normals, uvs, colors, indices }) => {
      const lists = { POSITION: [positions, 3], NORMAL: [normals, 3], TEXCOORD_0: [uvs, 2] };
      if (colors) lists.COLOR_0 = [colors, (3 * colors.length) / positions.length];
      const known = Object.entries(lists).filter(([, [list]]) => list);
      const attributes = Object.fromEntries(known.map(([key, own]) => [key, add(...own)]));
      return { name, primitives: [{ attributes, indices: add(indices, 1), material }] };
    }),
    nodes: nodes ?? meshes.map((_, mesh) => ({ mesh })),
    images: images.map((bytes) => ({ bufferView: view(bytes), mimeType: "image/png" })),
    ...others,
    bufferViews: views,
    accessors,
    buffers: [{ byteLength: end }],
  };
  const words = Buffer.from(JSON.stringify(json));
  const head = Buffer.concat([words, Buffer.alloc((4 - (words.length % 4)) % 4, " ")]);
  const chunk = (kind, bytes) => {
    const own = Buffer.alloc(8);
    own.writeUInt32LE(bytes.length, 0);
    own.writeUInt32LE(kind, 4);
    return Buffer.concat([own, bytes]);
  };
  const body = Buffer.concat([chunk(0x4e4f534a, head), chunk(0x004e4942, Buffer.concat(parts))]);
  const begin = Buffer.alloc(12);
  begin.write("glTF", "latin1");
  begin.writeUInt32LE(2, 4);
  begin.writeUInt32LE(body.length + begin.length, 8);
  return Buffer.concat([begin, body]);
}
