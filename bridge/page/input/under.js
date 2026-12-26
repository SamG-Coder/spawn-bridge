// Finds out what lies under a point: of everything that covers it, what is painted last.

import { window } from "../browser/window.js";

/** What hides whatever sticks out of an element. */
const CLIPS = /hidden|clip|auto|scroll/;

const EVERYWHERE = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };

/** The element at a point of the display. */
export function elementAt(x, y) {
  const { documentElement: root } = window.document;
  const search = { x, y, count: 0, found: root, rank: [] };
  visit(root, { context: [], flow: [], clip: EVERYWHERE, visibility: "visible", events: "auto" }, search);
  return search.found;
}

/**
 * Looks at an element and everything in it.
 *
 * What is painted last has the highest rank: a list of numbers, of which the first that differs decides. The ranks of
 * what stands freely begin with that of the layer around it (`context`), those of everything else with that of the last
 * element that stands freely (`flow`). `clip` is what elements that hide what sticks out leave visible. `visibility`
 * and `events` (for `pointer-events`) are inherited.
 */
function visit(element, around, search) {
  const look = element.appearance?.look;
  if (!look || look.get("display") === "none") return;
  // What is fixed to the display sticks out of nothing.
  if (look.get("position") === "fixed") around = { ...around, clip: EVERYWHERE };
  search.count += 1;
  const level = levelOf(look, element.parentElement?.appearance.look);
  const isFree = level !== null || look.get("position", "static") !== "static";
  const rank = isFree
    ? [...around.context, level ?? BESIDE_TEXT, search.count]
    : [...around.flow, 0, search.count];
  const visibility = look.get("visibility", around.visibility);
  const events = look.get("pointer-events", around.events);
  const place = element.getBoundingClientRect();
  const isHit = visibility !== "hidden" && events !== "none" && covers(place, search) && covers(around.clip, search);
  if (isHit && isHigher(rank, search.rank)) Object.assign(search, { found: element, rank });
  // A drawing is one thing, whatever it is made of.
  if (element.localName === "svg") return;
  const context = level === null ? around.context : rank;
  const flow = isFree ? rank : around.flow;
  // What the page itself hides is what sticks out of the display, however small its body is.
  const isPage = element === window.document.body || element === window.document.documentElement;
  const isClipped = ["overflow", "overflow-x", "overflow-y"].some((property) => CLIPS.test(look.get(property)));
  const clip = isClipped && !isPage ? common(around.clip, place) : around.clip;
  for (const child of element.childNodes) {
    if (child.isElement) visit(child, { context, flow, clip, visibility, events }, search);
  }
}

/** Where things without a level of their own lie if they stand freely: above the text, below level 1. */
const BESIDE_TEXT = 0.5;

/** The level of an element that is a layer of its own, with everything in it. Null for all others. */
function levelOf(look, around) {
  const isPlaced = look.get("position", "static") !== "static" || /flex|grid/.test(around?.get("display"));
  const level = Number(look.get("z-index", "auto"));
  if (isPlaced && !Number.isNaN(level)) return level === 0 ? BESIDE_TEXT : level;
  return LAYERS.some(([property, plain]) => look.get(property, plain) !== plain) ? BESIDE_TEXT : null;
}

/** What makes an element a layer, and the value at which it does not. */
const LAYERS = [
  ["opacity", "1"],
  ["transform", "none"],
  ["translate", "none"],
  ["rotate", "none"],
  ["scale", "none"],
  ["filter", "none"],
  ["backdrop-filter", "none"],
  ["clip-path", "none"],
  ["isolation", "auto"],
  ["will-change", "auto"],
];

function covers({ left, top, right, bottom }, { x, y }) {
  return x >= left && x < right && y >= top && y < bottom;
}

function common(one, other) {
  return {
    left: Math.max(one.left, other.left),
    top: Math.max(one.top, other.top),
    right: Math.min(one.right, other.right),
    bottom: Math.min(one.bottom, other.bottom),
  };
}

function isHigher(one, other) {
  const at = one.findIndex((number, index) => number !== other[index]);
  return at >= 0 && !(one[at] < other[at]);
}
