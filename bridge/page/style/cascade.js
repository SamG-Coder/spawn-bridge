// Decides which declarations of the style sheet an element gets.

import { ANY, fits, namesOf } from "./selectors.js";

/** Every rule of a page, found quickly by what it is about. */
export class Cascade {
  /** By what the elements go by that a selector is about (see `namesOf`): `{ selector, rule, rank }`. */
  #byName = new Map();
  /** Declarations of the same rules, put together only once. */
  #merged = new Map();

  constructor(rules) {
    for (const rule of rules) {
      for (const selector of rule.selectors) {
        const entry = { selector, rule, rank: selector.weight * 1e4 + rule.order };
        for (const name of namesOf(selector.parts.at(-1))) {
          if (this.#byName.has(name)) this.#byName.get(name).push(entry);
          else this.#byName.set(name, [entry]);
        }
      }
    }
  }

  /**
   * The declarations for an element and its pseudo-elements: a map from the name of the part ("" for the element
   * itself) to `{ key, normal, important }`, where both are maps from property to value. Equal keys mean equal
   * declarations.
   */
  declarationsFor(element) {
    const found = new Map();
    for (const entry of new Set(this.#candidates(element))) {
      if (!entry.rule.isActive || !fits(element, entry.selector)) continue;
      const list = found.get(entry.selector.part);
      if (list) list.push(entry);
      else found.set(entry.selector.part, [entry]);
    }
    for (const [part, entries] of found) found.set(part, this.#merge(entries));
    return found;
  }

  *#candidates(element) {
    yield* this.#byName.get(ANY) ?? [];
    yield* this.#byName.get(element.localName) ?? [];
    if (element.id) yield* this.#byName.get(`#${element.id}`) ?? [];
    for (const name of element.classes) yield* this.#byName.get(`.${name}`) ?? [];
  }

  /** Later and more specific rules win. The order of what is left matters: `margin` comes before `margin-top`. */
  #merge(entries) {
    entries.sort((a, b) => a.rank - b.rank);
    const key = entries.map((entry) => entry.rank).join();
    let merged = this.#merged.get(key);
    if (merged) return merged;
    merged = { key, normal: new Map(), important: new Map() };
    for (const { rule } of entries) {
      for (const { property, value, important } of rule.declarations) {
        const values = important ? merged.important : merged.normal;
        values.delete(property);
        values.set(property, value);
      }
    }
    this.#merged.set(key, merged);
    return merged;
  }
}
