// Colours as numbers.

import { remembering } from "./remembered.js";

const pen = new OffscreenCanvas(1, 1).getContext("2d");

/**
 * Red, green and blue of a colour, from 0 to 255 each. A canvas knows every way to write one, and says it back as
 * `#rrggbb`, or as `rgba(…)` where something shines through. What it does not know is taken for black.
 */
export const rgbOf = remembering((color) => {
  pen.fillStyle = "#000000";
  pen.fillStyle = color;
  const said = String(pen.fillStyle);
  if (!said.startsWith("#")) return said.match(/[\d.]+/g).slice(0, 3).map(Number);
  return [1, 3, 5].map((at) => parseInt(said.slice(at, at + 2), 16));
});
