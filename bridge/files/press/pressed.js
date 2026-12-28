// Reads what `spawn-bridge press` has made: meshes as typed arrays, and pictures as blocks for the card or as texels.
//
// This folder is copied into your game with `spawn-bridge press --reader`. It needs nothing of the bridge, so the game
// can use it in the browser as well as on Spawn. The work is done beside the page if there are workers.

import { levelsOf, opened, USES } from "./file.js";
import { Helpers } from "./helpers.js";
import { worksWith } from "./works.js";

const rest = () => new Promise((done) => setTimeout(done, 0));

let helpers = null;

/** Workers for everything that is read here. They go by themselves when there is nothing to do. */
function asks(what, of) {
  // The packer looks for this line as it is: Spawn only finds a worker whose whole name stands in the call.
  const begin = () => new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  helpers ??= new Helpers(worksWith(rest), begin);
  return helpers.asks(what, of);
}

/**
 * Reads a pressed file, given as its bytes. `blocks` says whether the card knows blocks of the kind BC. Without them
 * pictures come as plain texels, which take four times the memory of the card.
 *
 * Returns `meshes`, `pictures`, `materials` and `nodes`. docs/press.md says what is in them.
 */
export async function readPressed(file, { blocks = false } = {}) {
  const { meshes, pictures, ...others } = opened(file);
  const all = [Promise.all(meshes.map(readMesh)), Promise.all(pictures.map((it) => readPicture(it, blocks)))];
  const [shapes, images] = await Promise.all(all);
  return { meshes: shapes, pictures: images, ...others };
}

const readMesh = async ({ part, ...facts }) => ({ ...facts, ...(await asks("mesh", part)) });

async function readPicture({ part, ...facts }, hasBlocks) {
  const { width, height, use } = facts;
  const format = hasBlocks ? USES[use].blocks : USES[use].plain;
  const levels = levelsOf(width, height).map(async ({ at, ...level }) => {
    const bytes = part.subarray(at, at + level.rows * level.bytesPerRow);
    if (hasBlocks) return { ...level, bytes };
    const texels = await asks("texels", { blocks: bytes, use, width: level.width, height: level.height });
    return { ...level, rows: level.height, bytesPerRow: 4 * level.width, bytes: texels };
  });
  return { ...facts, format, levels: await Promise.all(levels) };
}

/**
 * Presses a picture while the game runs, for pictures that are painted there or that are loaded as small files. `use`
 * is "color", "data" or "normal", and `texels` has four bytes for each. Returns the same as for a picture in a file.
 */
export async function pressPicture({ texels, width, height, use = "color" }) {
  const blocks = await asks("blocks", { texels, use, width, height });
  return readPicture({ part: blocks, width, height, use }, true);
}
