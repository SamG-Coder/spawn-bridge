// What a single element looks like, once every variable, unit and inherited value is known.

import { splitOutside, words } from "./text.js";
import { asksFor, compile, quantity, resolve } from "./values.js";
import { isVariable } from "./variables.js";

/** The display, and the size of a `rem` in pixels. */
export const display = { width: 0, height: 0, rem: 16 };

/** What the root of the page inherits. */
export const NOTHING = {
  variables: Object.create(null),
  zoom: 1,
  fontSize: 16,
  fontWeight: 400,
  fontFamily: "serif",
  color: "#000000",
  counters: Object.create(null),
};

/** Properties that are worked out here and mean nothing to whoever draws. */
const OWN_BUSINESS = new Set(["zoom", "color", "font-size", "font-weight", "font-family", "counter-reset"]);
const WEIGHTS = { normal: 400, bold: 700 };

/**
 * What an inherited property comes to that nobody else keeps an eye on: the nearest element that says something counts,
 * and what moves there counts more than what is written.
 */
export function inherited(element, property) {
  for (let at = element; at; at = at.parentElement) {
    const value = at.motion?.get(property) ?? at.appearance.look.get(property);
    if (value) return value;
  }
  return null;
}

/** What the units come to in pixels for letters of a size. `zoom` magnifies every length. */
export function unitsFor(fontSize, zoom) {
  const across = (display.width / 100) * zoom;
  const down = (display.height / 100) * zoom;
  const [least, most] = [Math.min(across, down), Math.max(across, down)];
  // No bar of a browser ever comes and goes here, so what is left of the display is always all of it. Containers are
  // taken for as large as the display.
  return {
    ...{ px: zoom, rem: display.rem * zoom, em: fontSize * zoom, ch: (fontSize * zoom) / 2, ex: (fontSize * zoom) / 2 },
    ...{ vw: across, vh: down, vmin: least, vmax: most },
    ...{ dvw: across, dvh: down, dvmin: least, dvmax: most, svw: across, svh: down, lvw: across, lvh: down },
    ...{ cqw: across, cqh: down, cqmin: least, cqmax: most },
  };
}

export class Look {
  /** Properties and what they come to, in the order in which they count. */
  values = new Map();
  /** Every variable that any of this depends on. */
  asks = new Set();
  /** Whether it takes something over from what is around it that is not inherited by itself. */
  borrows = false;

  /**
   * `declared` are the declarations of an element from the weakest to the strongest, `parent` is the look of what is
   * around it, and `variables` are the values of all custom properties.
   */
  constructor(declared, parent, variables) {
    this.variables = variables;
    this.measure = { variables, units: unitsFor(parent.fontSize, 1) };
    this.zoom = parent.zoom * Number(this.#value(declared.get("zoom")) ?? 1);
    this.fontSize = this.#fontSize(declared.get("font-size"), parent.fontSize);
    this.measure.units = unitsFor(this.fontSize, this.zoom);
    this.fontWeight = this.#fontWeight(declared.get("font-weight"), parent.fontWeight);
    this.fontFamily = declared.get("font-family")?.replace(/^inherit$/, "") || parent.fontFamily;
    this.color = this.#color(declared.get("color"), parent.color);
    this.counters = this.#counters(declared.get("counter-reset"), parent.counters);
    for (const [property, value] of declared) {
      if (isVariable(property) || OWN_BUSINESS.has(property)) continue;
      const isBorrowed = value === "inherit";
      this.borrows ||= isBorrowed;
      const result = isBorrowed ? parent.values?.get(property) : this.#value(value);
      if (result != null) this.values.set(property, result);
    }
  }

  get(property, otherwise = null) {
    return this.values.get(property) ?? otherwise;
  }

  /** Works out one more value the way this element would. */
  resolve(text) {
    return resolve(compile(text), this.measure);
  }

  /** The words a pseudo-element shows, from its `content`. Null if it has none. */
  words(counterStyles) {
    const content = this.get("content", "none");
    if (content === "none") return null;
    const said = (part) =>
      part.startsWith("counter(") ? this.#counted(part.slice(8, -1), counterStyles) : part.slice(1, -1);
    return words(content).map(said).join("");
  }

  #counted(inside, counterStyles) {
    const [name, style] = splitOutside(inside, ",").map((one) => one.trim());
    const number = String(Math.trunc(this.counters[name] ?? 0));
    // Such as `3 "0"`: how long it has to be, and what fills it up.
    const [length, filler] = words(counterStyles.get(style)?.pad ?? "0 \"\"");
    return number.padStart(Number(length), filler.slice(1, -1));
  }

  #value(text) {
    if (text === undefined) return null;
    const parts = compile(text);
    asksFor(parts, this.asks);
    return resolve(parts, this.measure);
  }

  #color(text, around) {
    const color = this.#value(text);
    return color === null || color === "inherit" || color === "currentColor" ? around : color;
  }

  #fontWeight(text, around) {
    const weight = this.#value(text);
    if (weight === null || weight === "inherit") return around;
    if (weight === "bolder") return around < 350 ? 400 : around < 550 ? 700 : 900;
    return WEIGHTS[weight] ?? Number(weight);
  }

  /** The size of the letters in pixels, before any zoom. */
  #fontSize(text, around) {
    if (text === undefined || text === "inherit") return around;
    const parts = compile(text);
    asksFor(parts, this.asks);
    const amount = quantity({ name: "calc", inside: parts }, this.measure);
    return amount === null ? around : (amount.px ?? 0) + ((amount["%"] ?? 0) / 100) * around;
  }

  /** Counters by name. They count for the element and everything in it. */
  #counters(text, around) {
    if (text === undefined) return around;
    const counters = Object.create(around);
    const list = words(this.#value(text) ?? "");
    for (let index = 0; index + 1 < list.length; index += 2) counters[list[index]] = Number(list[index + 1]);
    return counters;
  }
}
