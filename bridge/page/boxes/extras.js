// Boxes that an element needs besides its own, because one of Spawn's cannot do all that CSS can.

import { rounded, words } from "../style/text.js";
import { balancedParts, isBalanced } from "./balance.js";
import { drawingParts, isDrawing } from "./drawing.js";
import { inWholePixels } from "./lengths.js";
import { isSlider, sliderParts } from "./slider.js";
import { isTick, tickParts } from "./tick.js";

/** The extra boxes of an element as `{ name, style, text }`: those `behind` everything in it, and those `before` it. */
export function extrasOf(element) {
  const { look } = element.appearance;
  if (isDrawing(element)) return { behind: drawingParts(element), before: [] };
  if (isBalanced(element)) return { behind: balancedParts(element), before: [] };
  if (isSlider(element)) return { behind: [], before: [...sliderParts(element), ...outline(look)] };
  if (isTick(element)) return { behind: [], before: [...tickParts(element), ...outline(look)] };
  return { behind: [], before: outline(look) };
}

/** Whether an element has extra boxes that are placed from its own edges. */
export const isAnchor = (look) => look.get("outline", "none") !== "none";

/** A line around an element, outside its border and as round as the element itself. */
function outline(look) {
  const line = look.get("outline", "none");
  if (line === "none") return [];
  const width = parseFloat(inWholePixels(line));
  const color = words(line).slice(2).join(" ");
  const away = width + Math.floor(parseFloat(look.get("outline-offset", "0")));
  // The line lies around the border, and a box inside is placed from the inner edge of it.
  const border = parseFloat(look.get("border", "0"));
  const radius = rounder(look.get("border-radius", "0"), away);
  const place = `display:block;position:absolute;inset:${rounded(-away - border)}px;box-sizing:border-box;`;
  const shape = `border:${width}px solid ${color};border-radius:${radius};pointer-events:none;`;
  return [{ name: "outline", style: place + shape }];
}

/** The corners of a line that runs at a distance around other corners. Square ones stay square. */
function rounder(radius, away) {
  const staysSo = (corner) => corner.endsWith("%") || parseFloat(corner) === 0;
  return words(radius)
    .map((corner) => (staysSo(corner) ? corner : `${rounded(parseFloat(corner) + away)}px`))
    .join(" ");
}
