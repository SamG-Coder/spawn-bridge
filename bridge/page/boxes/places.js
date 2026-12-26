// Where the boxes have come to lie.

import { Rect } from "../dom/layout.js";
import { display } from "../style/look.js";
import { restyle } from "../style/restyle.js";
import { boxesOf } from "./tree.js";

/** The rectangle around an element, in CSS pixels. All zero for what is not shown. */
export function rect(element) {
  const thing = boxesOf(element)?.own.thing;
  const { x: width, y: height } = thing?.size ?? { x: 0, y: 0 };
  if (width > 0 || height > 0) return new Rect(thing.at.x - width / 2, thing.at.y - height / 2, width, height);
  if (!isShown(element)) return new Rect(0, 0, 0, 0);
  // What has only just come has no place yet. A canvas is asked how large it is before anything has been laid out, and
  // most of them fill the display. Everything else only wants to know that it can be seen.
  if (element.localName === "canvas") return new Rect(0, 0, display.width, display.height);
  return new Rect(0, 0, 1, 1);
}

/** Whether an element takes part in the page at all. */
export function isShown(element) {
  restyle();
  const look = element.appearance?.look;
  return Boolean(look) && look.get("display") !== "none";
}

const scrollOf = (element) => boxesOf(element)?.own.thing.scroll;

/** How far an element is scrolled, and how far it can be. */
export function scroll(element) {
  const { y = 0, end = 0 } = scrollOf(element) ?? {};
  return { y, end };
}

export function scrollTo(element, pixels) {
  const state = scrollOf(element);
  if (state) state.y = Math.min(Math.max(pixels, 0), state.end ?? 0);
}

/** Scrolls the nearest element around this one that can be, until all of this one is to be seen. */
export function reveal(element) {
  let list = element.parentElement;
  while (list && !scrollOf(list)) list = list.parentElement;
  if (!list) return;
  const [inside, around] = [rect(element), rect(list)];
  if (inside.top < around.top) scrollTo(list, scroll(list).y + inside.top - around.top);
  else if (inside.bottom > around.bottom) scrollTo(list, scroll(list).y + inside.bottom - around.bottom);
}
