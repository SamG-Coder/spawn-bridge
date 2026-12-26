// `text-wrap: balance`: as few lines as there have to be, all of about the same length. Boxes fill every line before
// they begin the next one, so the ends of the lines are worked out here, as soon as it is known how much room there is.

import { inherited } from "../style/look.js";

/** The search for the best length of the lines ends when it is this close, in pixels. */
const CLOSE = 0.5;

/** Takes as much room as the words would without any of this: shorter lines do not make an element smaller. */
const ROOM = "display:block;height:0;overflow:hidden;visibility:hidden;";
const LINES = "display:block;white-space:pre-line;";

/** The elements this is about: `key` says what the lines in `text` were worked out for. */
const known = new Map();

const pen = new OffscreenCanvas(1, 1).getContext("2d");

export const isBalanced = ({ appearance }) => appearance.look.get("text-wrap") === "balance";

/** The boxes that show everything written in an element, as `{ name, style, text }`. */
export function balancedParts(element) {
  if (!known.has(element)) known.set(element, { key: "", text: element.textContent });
  return [
    { name: "room", style: ROOM, text: element.textContent },
    { name: "lines", style: LINES, text: known.get(element).text },
  ];
}

/**
 * Works out the lines of all elements that say something else than before or have more or less room, and returns those
 * elements. `widthOf(element)` is how wide its "room" is, or 0 if it has not been laid out yet.
 */
export function balance(widthOf) {
  const balanced = [];
  for (const [element, { key: before }] of known) {
    if (!element.appearance) {
      known.delete(element);
      continue;
    }
    const width = widthOf(element);
    const key = `${width} ${fontOf(element.appearance.look)} ${element.textContent}`;
    if (key === before) continue;
    const text = width === 0 ? element.textContent : shortest(element, width).join("\n");
    known.set(element, { key, text });
    balanced.push(element);
  }
  return balanced;
}

const fontOf = ({ fontWeight, fontSize, zoom, fontFamily }) => `${fontWeight} ${fontSize * zoom}px ${fontFamily}`;

/** The shortest lines that are no more than there have to be in this much room. */
function shortest(element, width) {
  pen.font = fontOf(element.appearance.look);
  pen.letterSpacing = inherited(element, "letter-spacing") ?? "0px";
  const all = pieces(element.textContent);
  const count = fill(all, width).length;
  let [short, long] = [0, width];
  while (long - short > CLOSE) {
    const middle = (short + long) / 2;
    if (fill(all, middle).length > count) short = middle;
    else long = middle;
  }
  return fill(all, long);
}

/**
 * What a line may end after: words, and in Chinese every letter. Whatever closes a sentence or a quote stays with what
 * is before it, and whatever opens one with what follows. Spaces stay at the end of the piece before them.
 */
const PIECE = /[“‘（《]*(?:[\u3400-\u9fff]|[^\s\u3400-\u9fff“‘（《]+)[，。、！？：；”’）》…]*\s*/gu;

const pieces = (text) => text.trim().replace(/\s+/g, " ").match(PIECE) ?? [];

/** Fills one line after the other. */
function fill(all, width) {
  const lines = [];
  for (const piece of all) {
    const longer = `${lines.at(-1)}${piece}`;
    if (lines.length > 0 && pen.measureText(longer.trimEnd()).width <= width) lines[lines.length - 1] = longer;
    else lines.push(piece);
  }
  return lines.map((line) => line.trimEnd());
}
