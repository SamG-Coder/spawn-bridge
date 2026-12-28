// What takes long about meshes and pictures, for a worker or for the page itself. The core, which is WebAssembly, does
// it. Every work promises its result together with the memory in it that can be handed over without a copy.
//
// Nothing here may need a page: a worker has none.

import { core } from "./core.js";
import { BLOCK, SIDE, USES } from "./file.js";

/** Milliseconds that a page works before it rests. */
const SLICE = 6;
/** Faces or corners that are read before anybody looks at the clock, and texels that are pressed or worked out. */
const FACES = 2048;
const TEXELS = 2 ** 13;

/** Lists of a result by their numbers in the core. */
const LISTS = { bytes: 0, positions: 1, normals: 2, uvs: 3, colors: 4, indices: 5 };

let making = null;

/** The core, which is made once, however many works ask for it at the same time. */
async function ready() {
  making ??= WebAssembly.instantiate(Uint8Array.from(atob(core), (letter) => letter.charCodeAt(0)), {});
  return (await making).instance.exports;
}

/** Puts numbers into the memory of the core, which takes them over. */
function handed(own, numbers) {
  if (!numbers?.length) return 0;
  const bytes = new Uint8Array(numbers.buffer, numbers.byteOffset, numbers.byteLength);
  const at = own.room(Math.ceil(bytes.length / 4));
  new Uint8Array(own.memory.buffer, at, bytes.length).set(bytes);
  return at;
}

/** A copy of a list that a work has made. The memory of the core may move at any time. */
function list(own, result, name, Kind = Float32Array) {
  const number = LISTS[name];
  return new Kind(own.memory.buffer, own.list(result, number), own.length(result, number)).slice();
}

/** Lets a page draw now and then. A worker need not. */
function pausesOf(rest) {
  let since = Date.now();
  return async () => {
    if (!rest || Date.now() - since < SLICE) return;
    await rest();
    since = Date.now();
  };
}

/** All works. `rest` promises a pause. Without it nothing else happens until a work is done. */
export const worksWith = (rest = null) => ({
  /** The numbers of a pressed mesh. What it does not have is null. */
  async mesh(bytes) {
    const own = await ready();
    const pause = pausesOf(rest);
    const reading = own.mesh_begin(handed(own, bytes), bytes.length);
    if (reading === 0) throw new Error("this is not a pressed mesh");
    while (own.mesh_step(reading, FACES)) await pause();
    const result = own.mesh_end(reading);
    const [positions, ...others] = ["positions", "normals", "uvs", "colors"].map((name) => list(own, result, name));
    const [normals, uvs, colors] = others.map((numbers) => (numbers.length > 0 ? numbers : null));
    const mesh = { positions, normals, uvs, colors, indices: list(own, result, "indices", Uint32Array) };
    own.forget(result);
    return [mesh, Object.values(mesh).filter(Boolean).map(({ buffer }) => buffer)];
  },

  /** The texels of a level that is given in blocks, four bytes for each. */
  async texels({ blocks, use, width, height }) {
    const own = await ready();
    const pause = pausesOf(rest);
    const texels = new Uint8Array(4 * width * height);
    const row = Math.ceil(width / SIDE) * BLOCK;
    const rows = Math.max(Math.floor(TEXELS / width / SIDE), 1);
    for (let y = 0; y < height; y += rows * SIDE) {
      const part = blocks.subarray((y / SIDE) * row, (y / SIDE + rows) * row);
      const high = Math.min(rows * SIDE, height - y);
      const result = own.texels(handed(own, part), part.length, width, high, USES[use].number);
      texels.set(list(own, result, "bytes", Uint8Array), 4 * width * y);
      own.forget(result);
      await pause();
    }
    return [texels, [texels.buffer]];
  },

  /** The blocks of a picture and of all its smaller levels. `texels` has four bytes for each. */
  async blocks({ texels, use, width, height }) {
    const own = await ready();
    const pause = pausesOf(rest);
    const picture = own.picture_begin(handed(own, texels), width, height, USES[use].number);
    const rows = Math.max(Math.floor(TEXELS / width / SIDE), 1);
    while (own.picture_step(picture, rows)) await pause();
    const result = own.picture_end(picture);
    const blocks = list(own, result, "bytes", Uint8Array);
    own.forget(result);
    return [blocks, [blocks.buffer]];
  },

  /** Presses a mesh. Only the packer does that. `steps` says how exact it has to be. */
  async press({ positions, normals, uvs, colors, indices }, steps) {
    const own = await ready();
    const corners = positions.length / 3;
    const lists = [positions, normals, uvs, colors, indices].map((numbers) => handed(own, numbers));
    const has = [normals, uvs].map((numbers) => Number(Boolean(numbers)));
    const sizes = [corners, ...has, (colors?.length ?? 0) / corners, indices.length / 3];
    const result = own.press_mesh(...lists, ...sizes, steps.place, steps.normal, steps.uv, steps.color);
    const bytes = list(own, result, "bytes", Uint8Array);
    own.forget(result);
    return [bytes, [bytes.buffer]];
  },
});
