// Which elements can look different after something about one element has changed.
//
// Most changes only matter to a few elements inside, and the selectors tell to which: `.hud.driving .hints` is about
// hints. So what a change reaches is said with what those elements go by: see `namesOf`.

import { ANY, fitsCompound, namesOf } from "./selectors.js";

/** Tests that ask for the place of an element among its siblings. */
const PLACES = [":first-child", ":last-child", ":only-child", ":nth-child", ":nth-last-child"];

/** An empty set of names for each way that leads from an element to others. */
const ways = () => ({ children: new Set(), inside: new Set(), beside: new Set(), after: new Set() });

/** The names for all elements there are, and for none. */
export const ALL = new Set([ANY]);
export const NONE = new Set();

/** Whether an element goes by one of these names. */
export function isAmong({ localName, id, classes }, names) {
  if (names.size === 0) return false;
  if (names.has(ANY) || names.has(localName) || names.has(`#${id}`)) return true;
  for (const name of classes) if (names.has(`.${name}`)) return true;
  return false;
}

/** Two sets of names in one. */
export function together(names, others) {
  if (names.size === 0) return others;
  return others.size === 0 ? names : new Set([...names, ...others]);
}

export class Reach {
  /**
   * By feature, such as ".on", "[hidden]" or ":focus": whether it matters to the element that has it (`self`), and to
   * whom it does among the children of that element (`children`), anywhere inside it (`inside`), or in the element
   * next to it and inside that (`beside`), or in all those that come after it (`after`).
   */
  #byFeature = new Map();
  /** Compounds with `:has()`, which look at what an element holds, and to whom in it that matters. */
  #hosts = [];
  /** The features they look for. */
  #sought = new Set();

  constructor(rules) {
    for (const rule of rules) for (const selector of rule.selectors) this.#read(selector.parts);
  }

  #read(parts) {
    const subjects = namesOf(parts.at(-1));
    parts.forEach((compound, index) => {
      this.#note(compound, wayAfter(parts, index) ?? "self", subjects);
      if (!containsHas(compound)) return;
      const tests = compound.tests.filter((test) => !isAboutInside(test));
      this.#hosts.push({ compound: { ...compound, tests }, inside: parts[index + 1] ? new Set(subjects) : NONE });
    });
  }

  #note(compound, way, subjects) {
    for (const feature of featuresOf(compound)) {
      if (!this.#byFeature.has(feature)) {
        this.#byFeature.set(feature, { self: false, ...ways() });
      }
      const known = this.#byFeature.get(feature);
      if (way === "self") known.self = true;
      else for (const subject of subjects) known[way].add(subject);
    }
    for (const { name, list = [] } of compound.tests) {
      for (const { parts } of list) {
        if (name === "has") for (const part of parts) for (const feature of featuresOf(part)) this.#sought.add(feature);
        // What is in `:is()` and `:not()` is asked of the same element, or of those around it.
        else parts.forEach((part, index) => this.#note(part, wayAfter(parts, index) ? "inside" : way, subjects));
      }
    }
  }

  /**
   * Calls `visit(element, names)` for every element that has to be looked at again after `features` of an element have
   * changed, or in which everything has to be that goes by one of the `names`.
   */
  after(element, features, visit) {
    for (const feature of features) this.#afterOne(element, feature, visit);
    if (features.some((feature) => this.#sought.has(feature))) this.#around(element.parentElement, visit);
  }

  /** The same after an element has got other children. */
  afterChildren(element, visit) {
    this.#afterOne(element, ":empty", visit);
    for (const child of element.children) for (const place of PLACES) this.#afterOne(child, place, visit);
    this.#around(element, visit);
  }

  #afterOne(element, feature, visit) {
    const known = this.#byFeature.get(feature);
    if (!known) return;
    if (known.self) visit(element, NONE);
    if (known.inside.size > 0) visit(element, known.inside);
    if (known.children.size > 0) {
      for (const child of element.children) if (isAmong(child, known.children)) visit(child, NONE);
    }
    const next = known.beside.size > 0 && follower(element);
    if (next) visit(next, known.beside);
    if (known.after.size > 0) for (const other of followers(element)) visit(other, known.after);
  }

  /** What an element holds is different: that matters to it and everything around it that asks with `:has()`. */
  #around(element, visit) {
    for (let at = element; at; at = at.parentElement) {
      for (const { compound, inside } of this.#hosts) if (fitsCompound(at, compound)) visit(at, inside);
    }
  }
}

/** What a compound says about an element that can change: ".on", "[hidden]", ":focus". */
function featuresOf({ id, classes, attributes, tests }) {
  return [
    ...(id ? [`#${id}`] : []),
    ...classes.map((name) => `.${name}`),
    ...attributes.map(({ name }) => `[${name}]`),
    ...tests.map(({ name }) => `:${name}`),
  ];
}

/** Where the subject of a selector is, seen from one of its compounds. Null if it is that one itself. */
function wayAfter(parts, index) {
  const next = parts[index + 1];
  if (!next) return null;
  if (next.link === "+") return "beside";
  if (next.link === "~") return "after";
  return next.link === ">" && index + 2 === parts.length ? "children" : "inside";
}

/** The element after another one. */
function follower(element) {
  const siblings = element.parentElement?.children;
  return siblings?.[siblings.indexOf(element) + 1];
}

/** Every element after another one, next to it. */
function followers(element) {
  const siblings = element.parentElement?.children ?? [];
  return siblings.slice(siblings.indexOf(element) + 1);
}

/** Whether a compound asks for what is inside an element. */
function containsHas({ tests }) {
  return tests.some(isAboutInside);
}

function isAboutInside({ name, list = [] }) {
  return name === "has" || list.some(({ parts }) => parts.some(containsHas));
}
