// Keeps the look of every element up to date, and only works out what can have changed.

import { changes } from "../dom/changes.js";
import { lineage } from "../dom/states.js";
import { Cascade } from "./cascade.js";
import { answers, holds } from "./conditions.js";
import { display, Look, NOTHING, unitsFor } from "./look.js";
import { ALL, isAmong, NONE, Reach, together } from "./reach.js";
import { compile, quantity } from "./values.js";
import { isVariable, registered, resets, Variables } from "./variables.js";

/** What is out of date about an element: its declarations, its look, or something in it. */
const MATCH = 1;
export const LOOK = 2;
const INSIDE = 4;

/** Attributes that say nothing about how an element is drawn, unless a selector asks for them. */
const NOT_DRAWN = /^(class|id|style|hidden|role|tabindex|(aria|data)-.*)$/;

/** What everything inside takes over from the look of an element, besides variables. */
const INHERITED = ["zoom", "fontSize", "fontWeight", "fontFamily", "color", "counters"];

/** What an element looks like now. Elements that are not shown have none. */
class Appearance {
  /** What the style sheet says about it and its pseudo-elements: see `Cascade.declarationsFor`. */
  declared = null;
  /** Its own custom properties, if it sets any. */
  variables = null;
  /** Its look, and those of its pseudo-elements by name. */
  look = null;
  parts = new Map();
}

/** Those who want to know what has changed since they last looked. */
export const news = {
  /** Elements that look different. */
  looks: new Set(),
  /** Elements that hold others than before, or show others. */
  lists: new Set(),
  /** Elements with properties that a script or a transition has moved: see `Element.motion`. */
  motions: new Set(),
  /** Nodes with other words. */
  words: new Set(),
};

/** Filled in by the motions and the boxes. */
export const watchers = {
  /** The look of an element was worked out anew. Before there was `before`, or null if it could not be seen. */
  restyled(_element, _before) {},
  /** The style sheet wants a registered custom property of an element to be something else than before. */
  aimed(_element, _property, _from, _to, _declared) {},
  /** A node cannot be seen any more. */
  hidden(_node) {},
};

let root = null;
let sheet = null;
let cascade = null;
let reach = null;
/** Whether units come to something else than when the looks were worked out. */
let isResized = false;

/** Dresses a document in a style sheet. */
export function dress(document, parsed) {
  root = document.documentElement;
  sheet = parsed;
  cascade = new Cascade(sheet.rules);
  reach = new Reach(sheet.rules);
  for (const [name, details] of sheet.properties) registered.set(name, details);
  matchAgain(root, ALL);
}

/** The keyframes and counter styles of the page, by name. */
export const named = {
  keyframes: (name) => sheet.keyframes.get(name),
  counters: () => sheet.counters,
};

/** Fits everything to a display of another size. */
export function resize(width, height) {
  Object.assign(display, { width, height, rem: 16 });
  const box = { width, height };
  const measure = { variables: NOTHING.variables, units: unitsFor(16, 1) };
  // The size of a `rem` can depend on `@media`, and `@container` on the size of a `rem`.
  for (const rule of sheet.rules) rule.isActive = areTrue(rule.conditions, "media", box, measure);
  const size = cascade.declarationsFor(root).get("")?.normal.get("font-size");
  if (size) display.rem = quantity({ name: "calc", inside: compile(size) }, measure).px;
  measure.units = unitsFor(16, 1);
  for (const rule of sheet.rules) rule.isActive &&= areTrue(rule.conditions, "container", box, measure);
  isResized = true;
  matchAgain(root, ALL);
}

answers.changed = () => resize(display.width, display.height);

function areTrue(conditions, kind, box, measure) {
  return conditions.every((condition) => condition.kind !== kind || holds(condition.about, box, measure));
}

/** Remembers that an element is out of date. */
export function mark(element, why) {
  element.stale |= why;
  for (let at = element.parentElement; at && !(at.stale & INSIDE); at = at.parentElement) at.stale |= INSIDE;
}

/** The declarations of an element may be others now, or of those in it that go by some names. */
function matchAgain(element, names) {
  element.suspects = together(element.suspects ?? NONE, names);
  mark(element, names === NONE ? MATCH : INSIDE);
}

// Elements that nobody has seen yet have no appearance, and nothing about them can be out of date.

changes.attribute = (element, name, before, after) => {
  if (!element.appearance) return;
  if (name === "style") mark(element, LOOK);
  const features = name === "class" ? classesThatDiffer(before, after) : [`[${name}]`];
  if (name === "id") features.push(`#${before}`, `#${after}`);
  if (name === "disabled") features.push(":disabled", ":enabled");
  reach.after(element, features, matchAgain);
  if (!NOT_DRAWN.test(name)) news.looks.add(element);
};

function classesThatDiffer(before, after) {
  const [old, now] = [before, after].map((names) => new Set(names?.split(/\s+/)));
  return [...old, ...now].filter((name) => old.has(name) !== now.has(name)).map((name) => `.${name}`);
}

changes.inline = (element) => {
  if (element.appearance) mark(element, LOOK);
};

changes.state = (element, name) => {
  if (!element.appearance) return;
  const others = name === "focus" ? [":focus-visible"] : [];
  reach.after(element, [`:${name}`, ...others], matchAgain);
  // Everything around it holds the focus as well.
  if (name === "focus") for (const at of lineage(element)) reach.after(at, [":focus-within"], matchAgain);
};

changes.children = (parent) => {
  if (!parent.appearance) return;
  news.lists.add(parent);
  reach.afterChildren(parent, matchAgain);
  mark(parent, INSIDE);
};

changes.gone = (node) => forget(node);

changes.text = (node) => {
  if (node.parentNode?.appearance) news.words.add(node);
};

changes.value = (element) => {
  if (element.appearance) news.looks.add(element);
};

/** Brings the look of everything up to date. */
export function restyle() {
  // What begins to move in the first round shows where it begins in the second one.
  for (let round = 0; round < 2; round += 1) {
    if (root.stale) visit(root, { look: NOTHING }, { all: isResized, names: NONE }, NONE);
    isResized = false;
  }
}

/**
 * `heirloom` is what has changed around the element: everything it inherits, or the variables with some names. `around`
 * are the names of those whose declarations may be others because of what is around them.
 */
function visit(element, parent, heirloom, around) {
  const { stale } = element;
  const suspects = together(around, element.suspects ?? NONE);
  element.stale = 0;
  element.suspects = null;
  const isNew = !element.appearance;
  const own = (element.appearance ??= new Appearance());
  const before = own.look;
  const isRematched = isNew || Boolean(stale & MATCH) || isAmong(element, suspects);
  let isOutdated = isNew || heirloom.all || Boolean(stale & LOOK) || asksForAny(own, heirloom.names);
  if (isRematched) {
    const declared = cascade.declarationsFor(element);
    isOutdated ||= !isSame(own.declared, declared);
    own.declared = declared;
  }
  let passedOn = heirloom;
  if (isOutdated) passedOn = dressElement(element, own, parent.look, heirloom);
  const isShown = own.look.get("display") !== "none";
  if (isOutdated) {
    if (isNew || (before.get("display") !== "none") !== isShown) news.lists.add(element.parentElement ?? element);
    if (isShown) {
      news.looks.add(element);
      watchers.restyled(element, before);
    }
  }
  if (!isShown) {
    for (const child of element.childNodes) forget(child);
    return;
  }
  const hasNews = passedOn.all || passedOn.names.size > 0 || suspects.size > 0;
  for (const child of element.childNodes) {
    if (!child.isElement) continue;
    if (isOutdated && child.appearance?.look.borrows) child.stale |= LOOK;
    if (hasNews || child.stale || !child.appearance) visit(child, own, passedOn, suspects);
  }
}

/** Works out the look of an element and its pseudo-elements. Returns what is news to everything in it. */
function dressElement(element, own, parent, heirloom) {
  const before = own.look;
  const declared = withOwnWords(own.declared.get(""), element, parent);
  const names = new Set([...heirloom.names].filter((name) => !declared.has(name)));
  let isRebuilt = heirloom.all;
  if ([...declared.keys()].some(isVariable)) {
    if (!own.variables?.isWithin(parent.variables)) {
      own.variables = new Variables(parent.variables);
      isRebuilt = true;
    }
    const aim = (name, from, to) => watchers.aimed(element, name, from, to, declared);
    const changed = own.variables.update(declared, unitsFor(parent.fontSize, 1), aim, () => element.motion);
    for (const name of changed) names.add(name);
  } else if (own.variables) {
    own.variables = null;
    isRebuilt = true;
  }
  own.look = new Look(declared, parent, own.variables?.values ?? parent.variables);
  own.parts = new Map();
  for (const [part, merged] of own.declared) {
    if (part) own.parts.set(part, new Look(withImportant(merged), own.look, own.look.variables));
  }
  return { all: isRebuilt || INHERITED.some((name) => before?.[name] !== own.look[name]), names };
}

/** The declarations for an element, from the weakest to the strongest, with those that are written on itself. */
function withOwnWords(merged, element, parent) {
  const declared = new Map(merged?.normal);
  const add = ([property, value]) => {
    declared.delete(property);
    declared.set(property, value);
  };
  resets(declared, parent.variables).forEach(add);
  for (const own of element.inline.values) add(own);
  // A script can move registered ones without anybody having set them.
  for (const own of element.motion ?? []) if (isVariable(own[0]) && !declared.has(own[0])) add(own);
  for (const own of merged?.important ?? []) add(own);
  return declared;
}

function withImportant({ normal, important }) {
  if (important.size === 0) return normal;
  const declared = new Map(normal);
  for (const [property, value] of important) {
    declared.delete(property);
    declared.set(property, value);
  }
  return declared;
}

/** Whether an element or one of its pseudo-elements depends on one of these variables. */
function asksForAny({ look, variables, parts }, names) {
  for (const name of names) {
    if (look.asks.has(name) || variables?.asks.has(name)) return true;
    for (const part of parts.values()) if (part.asks.has(name)) return true;
  }
  return false;
}

function isSame(before, after) {
  if (before?.size !== after.size) return false;
  return [...after].every(([part, { key }]) => before.get(part)?.key === key);
}

/** An element that is not shown has no look, and starts anew when it is shown again. */
function forget(node) {
  if (node.isElement && !node.appearance) return;
  node.appearance = null;
  watchers.hidden(node);
  for (const child of node.childNodes) forget(child);
}
