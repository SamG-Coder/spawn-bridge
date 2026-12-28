// Opens the card on an ordinary page for files that were written for Spawn. Spawn's scripts know `gpu`, `on` and
// `canvas` by themselves, so these have to be there before the first of the files is loaded.

import { Plain } from "./plain.js";

/**
 * `canvas` is an element of the page, or leave it out and take `size`. `load()` promises the files,
 * { "name.js": module }. Returns a `Plain`, whose `frame(now, dt)` draws.
 */
export async function openCard({ canvas = null, size, load }) {
  const plain = await Plain.open({ canvas, size: size ?? [canvas.width, canvas.height] });
  const { gpu, on } = plain;
  const display = {
    making: 0,
    get width() {
      return plain.size[0];
    },
    get height() {
      return plain.size[1];
    },
  };
  Object.assign(globalThis, { gpu, on });
  Object.defineProperty(globalThis, "canvas", { value: display, configurable: true });
  await plain.load(await load());
  return plain;
}
