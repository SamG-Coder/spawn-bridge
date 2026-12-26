// Properties that say several things at once, where the page needs to know each of them.

import { words } from "./text.js";

/** Everything that may stand before the size in `font`, by what it is about. */
const STYLES = /^(italic|oblique)$/;
const WEIGHTS = /^(bold|bolder|lighter|[1-9]\d{0,2}|1000)$/;
/** A size, and behind a slash the height of a line. */
const LENGTH = /[\d.]+(?:px|em|rem|%|pt|vw|vh|vmin|vmax|cqw|cqh)/;
const WORKED_OUT = /(?:calc|clamp|min|max|var)\(.*\)/;
const IN_WORDS = /[\w-]*(?:small|large|medium|smaller|larger)/;
const SIZE = new RegExp(`^(${[LENGTH, WORKED_OUT, IN_WORDS].map(({ source }) => source).join("|")})(?:/(.+))?$`);

/** `font: italic 700 16px/1.2 Georgia, serif`. Null if there is no size, as in `font: inherit`. */
function readFont(value) {
  const all = words(value.replace(/\s*\/\s*/, "/"));
  const at = all.findIndex((word) => SIZE.test(word));
  if (at < 0 || at === all.length - 1) return null;
  const [before, [, size, height = "normal"]] = [all.slice(0, at), SIZE.exec(all[at])];
  return {
    "font-style": before.find((word) => STYLES.test(word)) ?? "normal",
    "font-weight": before.find((word) => WEIGHTS.test(word)) ?? "400",
    "font-size": size,
    "line-height": height,
    "font-family": all.slice(at + 1).join(" "),
  };
}

const FONT = ["font-style", "font-weight", "font-size", "line-height", "font-family"];

/** The properties that a declaration stands for, as pairs of a name and a value. Most stand for themselves. */
export function expanded(property, value) {
  if (property !== "font") return [[property, value]];
  const font = readFont(value) ?? Object.fromEntries(FONT.map((name) => [name, value]));
  return Object.entries(font);
}
