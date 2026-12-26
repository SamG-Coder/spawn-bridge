// Says what an element looks like in the words that Spawn's boxes understand.

import { rounded } from "../style/text.js";
import { lineOf, templateOf } from "./grid.js";
import { inkFamily } from "./ink.js";
import { inWholePixels } from "./lengths.js";

/** Boxes know these by the same name and with the same values. */
const SHARED = new Set([
  ...["position", "inset", "left", "top", "right", "bottom", "width", "height", "min-width", "min-height"],
  ...["max-width", "max-height", "aspect-ratio", "overflow", "overflow-x", "overflow-y"],
  ...["margin", "margin-left", "margin-right", "margin-top", "margin-bottom"],
  ...["padding", "padding-left", "padding-right", "padding-top", "padding-bottom"],
  ...["border-color", "border-style", "border-radius"],
  ...["border-top-left-radius", "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius"],
  ...["border-top-color", "border-right-color", "border-bottom-color", "border-left-color"],
  ...["flex", "flex-grow", "flex-shrink", "flex-basis", "flex-flow", "flex-direction", "flex-wrap", "order"],
  ...["gap", "row-gap", "column-gap", "align-content", "align-items"],
  ...["align-self", "justify-content", "justify-items", "justify-self", "place-content", "place-items"],
  ...["grid-template-rows", "grid-column", "grid-row", "grid-auto-flow", "grid-auto-rows", "grid-auto-columns"],
  ...["line-height", "letter-spacing", "text-align", "text-overflow", "white-space", "word-break", "overflow-wrap"],
  ...["font-style", "text-transform", "text-decoration", "text-shadow", "text-indent"],
  ...["background", "background-color", "background-image", "background-size", "background-position"],
  ...["background-repeat", "image-rendering", "box-shadow", "opacity", "visibility", "z-index", "clip-path", "filter"],
  ...["transform", "transform-origin", "translate", "scale", "rotate", "will-change"],
  ...["-webkit-text-stroke", "paint-order", "cursor"],
]);

/** An item of a flexible box or a grid stands on its own, whatever it was before. */
const AS_ITEM = { inline: "block", "inline-block": "block", "inline-flex": "flex", "inline-grid": "grid" };

/** Boxes know these by other names, or only with other values. */
const TRANSLATED = {
  ...Object.fromEntries(
    ["border", "border-left", "border-right", "border-top", "border-bottom", "border-width"].map((property) => [
      property,
      (value) => `${property}:${inWholePixels(value)};`,
    ]),
  ),
  "padding-block": (value) => {
    const [top, bottom = top] = value.split(" ");
    return `padding-top:${top};padding-bottom:${bottom};`;
  },
  isolation: (_value, look) => (look.get("z-index") ? "" : "z-index:0;"),
  "grid-template": (value) => templateOf(value),
  "grid-template-columns": (value) => (value === "subgrid" ? "" : `grid-template-columns:${value};`),
  "grid-area": (value, _look, parent) => lineOf(value, parent?.get("grid-template")),
};

/**
 * The style of the box for an element or a pseudo-element. `parent` is the look of what it is in. What the page moves
 * by itself is not part of it: see `tree.js`.
 */
export function styleOf(look, parent) {
  let style = `display:${displayOf(look, parent)};font-size:${rounded(look.fontSize * look.zoom)}px;`;
  // Boxes count their borders in, unless they are told what browsers take for granted.
  style += `box-sizing:${look.get("box-sizing", "content-box")};`;
  style += `font-weight:${look.fontWeight};color:${look.color};font-family:${inkFamily(look)};`;
  for (const [property, value] of look.values) {
    if (SHARED.has(property)) style += `${property}:${value};`;
    else if (property in TRANSLATED) style += TRANSLATED[property](value, look, parent);
  }
  return style;
}

function displayOf(look, parent) {
  const display = look.get("display", "inline");
  const isOut = /^(absolute|fixed)$/.test(look.get("position"));
  const isItem = isOut || /flex|grid/.test(parent?.get("display"));
  return isItem ? (AS_ITEM[display] ?? display) : display;
}
