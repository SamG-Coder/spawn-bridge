// Reads selectors and finds out which elements they mean.

import { states } from "../dom/states.js";
import { remembering } from "./remembered.js";
import { splitOutside } from "./text.js";

/** What counts how much when two selectors disagree: an id beats any number of classes, a class any number of names. */
const ID = 1e6;
const CLASS = 1e3;
const NAME = 1;

/** Reads a list of selectors, such as `.a > b, [c]:focus`. */
export const parseSelectors = remembering((text) => splitOutside(text, ",").map((one) => parseSelector(one.trim())));

/**
 * One selector: `parts` from left to right, and for each the `link` to the one before it (" ", ">", "+" or "~").
 * `weight` is how specific it is, `part` the pseudo-element it is about ("" for the element itself).
 */
function parseSelector(text) {
  const parts = [];
  let part = "";
  let weight = 0;
  let link = "";
  let at = 0;
  while (at < text.length) {
    const gap = /^\s*([>+~])\s*|^\s+/.exec(text.slice(at));
    if (gap) {
      link = gap[1] ?? " ";
      at += gap[0].length;
    }
    const compound = { link, name: "", id: "", classes: [], attributes: [], tests: [] };
    at = readCompound(text, at, compound);
    part = compound.part ?? part;
    weight += compound.weight;
    parts.push(compound);
  }
  return { parts, weight, part };
}

/** Reads one compound, such as `b.c[d]:e`, and returns where it ends. */
function readCompound(text, start, compound) {
  const TOKEN = /\*|([\w-]+)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:([$^*~]?=)["']?([^"'\]]*)["']?)?\]|(::?)([\w-]+)/y;
  let at = start;
  compound.weight = 0;
  for (;;) {
    TOKEN.lastIndex = at;
    const token = TOKEN.exec(text);
    if (!token) break;
    at = TOKEN.lastIndex;
    const [, name, id, className, attribute, sign, value, colons, pseudo] = token;
    if (name) (compound.name = name), (compound.weight += NAME);
    else if (id) (compound.id = id), (compound.weight += ID);
    else if (className) compound.classes.push(className), (compound.weight += CLASS);
    else if (attribute) compound.attributes.push({ name: attribute, sign, value }), (compound.weight += CLASS);
    else if (colons === "::") (compound.part = pseudo), (compound.weight += NAME);
    else if (pseudo) at = readPseudoClass(text, at, pseudo, compound);
  }
  if (at === start) throw new Error(`the bridge does not know the selector ${text}`);
  return at;
}

/** The states of an element that `:name` can ask for. */
const STATES = ["active", "focus", "hover", "focus-visible", "focus-within"];
const KNOWN = new Set([
  ...["is", "where", "not", "has", "empty", "root", "scope", "first-child", "last-child", "only-child", "nth-child"],
  ...["nth-last-child", "disabled", "enabled", "checked"],
  ...STATES,
]);

/** Reads what is in the brackets of a pseudo-class, if it has any, and returns where it ends. */
function readPseudoClass(text, start, name, compound) {
  let argument = "";
  let end = start;
  if (text[start] === "(") {
    let depth = 0;
    do {
      if (text[end] === "(") depth += 1;
      if (text[end] === ")") depth -= 1;
      end += 1;
    } while (depth > 0);
    argument = text.slice(start + 1, end - 1).trim();
  }
  if (!KNOWN.has(name)) throw new Error(`the bridge does not know the pseudo-class :${name}`);
  const test = { name, argument };
  if (["is", "where", "not", "has"].includes(name)) {
    test.list = parseSelectors(argument);
    if (name !== "where") compound.weight += Math.max(...test.list.map((one) => one.weight));
  } else {
    if (name.startsWith("nth-")) test.steps = readSteps(argument);
    compound.weight += CLASS;
  }
  compound.tests.push(test);
  return end;
}

/** Reads `An+B` into its two numbers. */
function readSteps(words) {
  const text = { odd: "2n+1", even: "2n" }[words] ?? words;
  const [, sign, a, , b] = /^(?:([+-]?)(\d*)(n))?\s*([+-]?\s*\d+)?$/.exec(text);
  const isRepeated = text.includes("n");
  return {
    every: isRepeated ? Number(`${sign}${a || 1}`) : 0,
    offset: Number((b ?? "0").replace(/\s+/g, "")),
  };
}

/** The name for any element there is. */
export const ANY = "*";

/**
 * What the elements go by that a compound means, such as "#ui", ".hud" or "button": the most telling thing it says
 * about them. `:is(.a, .b)` has several of those.
 */
export function namesOf({ id, classes, name, tests }) {
  if (id) return [`#${id}`];
  if (classes.length > 0) return [`.${classes[0]}`];
  if (name) return [name];
  const choice = tests.find((test) => test.name === "is" || test.name === "where");
  return choice ? choice.list.flatMap(({ parts }) => namesOf(parts.at(-1))) : [ANY];
}

/** Whether an element is one of those a list of selectors means. `scope` is what `:scope` stands for. */
export function matches(element, text, scope = null) {
  return parseSelectors(text).some((selector) => fits(element, selector, scope));
}

/** Whether an element is what a single selector means. */
export function fits(element, { parts }, scope = null) {
  return fitsUpTo(element, parts, parts.length - 1, scope);
}

function fitsUpTo(element, parts, index, scope) {
  const part = parts[index];
  if (!fitsCompound(element, part, scope)) return false;
  if (index === 0) return true;
  if (part.link === ">") {
    const parent = element.parentElement;
    return parent !== null && fitsUpTo(parent, parts, index - 1, scope);
  }
  if (part.link === "+") {
    const before = previous(element);
    return before !== null && fitsUpTo(before, parts, index - 1, scope);
  }
  if (part.link === "~") {
    for (let at = previous(element); at; at = previous(at)) if (fitsUpTo(at, parts, index - 1, scope)) return true;
    return false;
  }
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (fitsUpTo(at, parts, index - 1, scope)) return true;
  }
  return false;
}

/** Whether an element is what one compound means, without looking at anything around it. */
export function fitsCompound(element, { name, id, classes, attributes, tests }, scope = null) {
  if (name && element.localName !== name) return false;
  if (id && element.id !== id) return false;
  for (const one of classes) if (!element.classes.has(one)) return false;
  for (const one of attributes) if (!fitsAttribute(element, one)) return false;
  for (const test of tests) if (!passes(element, test, scope)) return false;
  return true;
}

/** How an attribute can be compared with what a selector asks for. */
const SIGNS = {
  "=": (has, value) => has === value,
  "$=": (has, value) => has.endsWith(value),
  "^=": (has, value) => has.startsWith(value),
  "*=": (has, value) => has.includes(value),
  "~=": (has, value) => has.split(/\s+/).includes(value),
};

function fitsAttribute(element, { name, sign, value }) {
  const has = element.getAttribute(name);
  if (has === null) return false;
  return sign ? SIGNS[sign](has, value) : true;
}

function passes(element, { name, list, steps }, scope) {
  switch (name) {
    case "is":
    case "where":
      return list.some((selector) => fits(element, selector, scope));
    case "not":
      return !list.some((selector) => fits(element, selector, scope));
    case "has":
      return hasInside(element, list);
    case "focus":
    case "focus-visible":
      return states.focus.has(element);
    case "focus-within":
      return [...states.focus].some((focused) => element.contains(focused));
    case "active":
    case "hover":
      return states[name].has(element);
    case "disabled":
      return element.disabled;
    case "enabled":
      return !element.disabled;
    case "checked":
      return element.checked === true;
    case "empty":
      return element.childNodes.length === 0;
    case "root":
      return element.parentElement === null;
    case "scope":
      return element === scope;
    case "first-child":
      return previous(element) === null;
    case "last-child":
      return element.parentElement?.lastElementChild === element;
    case "only-child":
      return element.parentElement?.children.length === 1;
    case "nth-child":
      return isStep(place(element), steps);
    case "nth-last-child":
      return isStep((element.parentElement?.children.length ?? 1) + 1 - place(element), steps);
    default:
      return false;
  }
}

function hasInside(element, list) {
  for (const inside of element.descendants()) if (list.some((selector) => fits(inside, selector))) return true;
  return false;
}

/** Counts from 1. */
function place(element) {
  return (element.parentElement?.children.indexOf(element) ?? 0) + 1;
}

function previous(element) {
  const siblings = element.parentElement?.children;
  return siblings?.[siblings.indexOf(element) - 1] ?? null;
}

function isStep(index, { every, offset }) {
  if (every === 0) return index === offset;
  const steps = (index - offset) / every;
  return steps >= 0 && Number.isInteger(steps);
}

/** The first element below `root` that a list of selectors means. */
export function first(root, text) {
  for (const element of root.descendants()) if (matches(element, text, root)) return element;
  return null;
}

/** Every element below `root` that a list of selectors means. */
export function select(root, text) {
  return [...root.descendants()].filter((element) => matches(element, text, root));
}
