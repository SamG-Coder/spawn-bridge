// What is written into the `style` of a single element.

import { declarations } from "../style/sheet.js";
import { expanded } from "../style/shorthands.js";
import { hyphenated } from "../style/text.js";
import { changes } from "./changes.js";

/** An element's own declarations. They win over the style sheet, except where that says `!important`. */
export class InlineStyle {
  /** By property, in the order they were written. */
  values = new Map();
  #element;
  /** The attribute as it was written, until a script changes a property. */
  #text = null;

  constructor(element) {
    this.#element = element;
  }

  getPropertyValue(property) {
    return this.values.get(property) ?? "";
  }

  setProperty(property, value) {
    if (value === "" || value === null || value === undefined) {
      this.removeProperty(property);
      return;
    }
    if (property === "font") {
      for (const [name, said] of expanded(property, String(value))) this.setProperty(name, said);
      return;
    }
    const text = String(value);
    if (this.values.get(property) === text) return;
    this.values.set(property, text);
    this.#text = null;
    changes.inline(this.#element, property);
  }

  removeProperty(property) {
    const before = this.getPropertyValue(property);
    if (!this.values.delete(property)) return before;
    this.#text = null;
    changes.inline(this.#element, property);
    return before;
  }

  /** The `style` attribute. */
  get text() {
    this.#text ??= [...this.values].map(([property, value]) => `${property}: ${value};`).join(" ");
    return this.#text;
  }

  set text(text) {
    this.values = new Map(declarations(text ?? "").map(({ property, value }) => [property, value]));
    this.#text = text ?? "";
  }
}

/** The methods of `element.style`. Every other name on it is a property of CSS. */
const METHODS = new Set(["getPropertyValue", "setProperty", "removeProperty"]);

/** What scripts get as `element.style`: it understands `style.fontSize = "2rem"` as well. */
export function writable(inline) {
  return new Proxy(inline, {
    get(_, name) {
      if (METHODS.has(name)) return inline[name].bind(inline);
      if (name === "cssText") return inline.text;
      return typeof name === "string" ? inline.getPropertyValue(cssName(name)) : undefined;
    },
    set(_, name, value) {
      if (name === "cssText") writeAll(inline, value);
      else inline.setProperty(cssName(name), value);
      return true;
    },
  });
}

/** `webkitTextStroke` stands for `-webkit-text-stroke`. */
const cssName = (name) => hyphenated(name).replace(/^webkit-/, "-webkit-");

function writeAll(inline, text) {
  const wanted = new Map(declarations(text ?? "").map(({ property, value }) => [property, value]));
  for (const property of [...inline.values.keys()]) if (!wanted.has(property)) inline.removeProperty(property);
  for (const [property, value] of wanted) inline.setProperty(property, value);
}
