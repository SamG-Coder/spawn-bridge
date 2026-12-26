// Elements, with what games ask of them.

import { animate } from "../motion/scripted.js";
import { first, matches, select } from "../style/selectors.js";
import { changes } from "./changes.js";
import { dataOf } from "./dataset.js";
import { PageEvent, send } from "./events.js";
import { InlineStyle, writable } from "./inline.js";
import { layout } from "./layout.js";
import { List } from "./list.js";
import { Node, Text } from "./node.js";

/** An element of any kind. */
export class Element extends Node {
  isElement = true;
  /** What is written into its `style` attribute, for the bridge to read. */
  inline = new InlineStyle(this);
  /** The same for scripts, which also write `style.fontSize = "2rem"`. */
  #style = null;
  #dataset = null;
  /** The names in the `class` attribute. */
  classes = new Set();
  /** What it looks like, what about that is out of date, and for whom inside it may be: see `style/restyle.js`. */
  appearance = null;
  stale = 0;
  suspects = null;
  /** Properties that a script or a transition moves at the moment, and what they are now: see `motion/`. */
  motion = null;
  #attributes = new Map();

  constructor(name) {
    super();
    this.localName = name;
    this.nodeName = name.toUpperCase();
  }

  get tagName() {
    return this.nodeName;
  }

  get style() {
    this.#style ??= writable(this.inline);
    return this.#style;
  }

  set style(text) {
    this.setAttribute("style", text);
  }

  /** The `data-` attributes, as `dataset.likeThis`. */
  get dataset() {
    this.#dataset ??= dataOf(this);
    return this.#dataset;
  }

  // Attributes

  getAttribute(name) {
    if (name === "style" && this.inline.values.size > 0) return this.inline.text;
    return this.#attributes.get(name) ?? null;
  }

  setAttribute(name, value) {
    const after = String(value);
    const before = this.getAttribute(name);
    if (before === after) return;
    this.#attributes.set(name, after);
    this.#take(name, after);
    changes.attribute(this, name, before, after);
  }

  removeAttribute(name) {
    const before = this.getAttribute(name);
    if (before === null) return;
    this.#attributes.delete(name);
    this.#take(name, null);
    changes.attribute(this, name, before, null);
  }

  hasAttribute(name) {
    return this.getAttribute(name) !== null;
  }

  toggleAttribute(name, force = !this.hasAttribute(name)) {
    if (!force) this.removeAttribute(name);
    else if (!this.hasAttribute(name)) this.setAttribute(name, "");
    return force;
  }

  get attributes() {
    const names = [...this.#attributes.keys()];
    if (this.inline.values.size > 0 && !this.#attributes.has("style")) names.push("style");
    return List.from(names, (name) => ({ name, value: this.getAttribute(name) }));
  }

  /** Keeps what is read all the time in a form that is quick to read. */
  #take(name, value) {
    if (name === "class") this.classes = new Set(value?.split(/\s+/).filter(Boolean));
    if (name === "style") this.inline.text = value;
  }

  get id() {
    return this.getAttribute("id") ?? "";
  }

  set id(id) {
    this.setAttribute("id", id);
  }

  get className() {
    return this.getAttribute("class") ?? "";
  }

  set className(names) {
    this.setAttribute("class", names);
  }

  get classList() {
    return new ClassList(this);
  }

  get hidden() {
    return this.hasAttribute("hidden");
  }

  set hidden(hidden) {
    this.toggleAttribute("hidden", Boolean(hidden));
  }

  // The elements around it

  get children() {
    return List.from(this.childNodes.filter((child) => child.isElement));
  }

  get firstElementChild() {
    return this.childNodes.find((child) => child.isElement) ?? null;
  }

  get lastElementChild() {
    return this.childNodes.findLast((child) => child.isElement) ?? null;
  }

  get childElementCount() {
    return this.children.length;
  }

  get nextElementSibling() {
    return this.#neighbour(1);
  }

  get previousElementSibling() {
    return this.#neighbour(-1);
  }

  #neighbour(steps) {
    const siblings = this.parentNode?.children;
    return siblings?.[siblings.indexOf(this) + steps] ?? null;
  }

  matches(selector) {
    return matches(this, selector, this);
  }

  closest(selector) {
    for (let at = this; at; at = at.parentElement) if (matches(at, selector, this)) return at;
    return null;
  }

  querySelector(selector) {
    return first(this, selector);
  }

  querySelectorAll(selector) {
    return List.from(select(this, selector));
  }

  // What is in it

  get textContent() {
    return this.childNodes.map((child) => child.textContent).join("");
  }

  /** Close enough to `textContent` for a page whose words are all to be seen. */
  get innerText() {
    return this.textContent;
  }

  set innerText(words) {
    this.textContent = words;
  }

  set textContent(value) {
    const words = value === null || value === undefined ? "" : String(value);
    const [only] = this.childNodes;
    // Numbers that count up change all the time: the same node can go on standing for them.
    if (this.childNodes.length === 1 && only instanceof Text && words) {
      only.nodeValue = words;
      return;
    }
    this.clear();
    if (words) this.appendChild(new Text(words));
    else changes.children(this);
  }

  // The screen

  getBoundingClientRect() {
    return layout.rect(this);
  }

  get clientWidth() {
    return Math.round(layout.rect(this).width);
  }

  get clientHeight() {
    return Math.round(layout.rect(this).height);
  }

  get offsetWidth() {
    return this.clientWidth;
  }

  get offsetHeight() {
    return this.clientHeight;
  }

  get offsetLeft() {
    return Math.round(layout.rect(this).left - this.#aroundRect().left);
  }

  get offsetTop() {
    return Math.round(layout.rect(this).top - this.#aroundRect().top);
  }

  /** The nearest element around this one that places what is in it. */
  get offsetParent() {
    if (!layout.isShown(this)) return null;
    let at = this.parentElement;
    while (at?.parentElement && (at.appearance?.look.get("position", "static") ?? "static") === "static") {
      at = at.parentElement;
    }
    return at;
  }

  #aroundRect() {
    return this.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
  }

  get scrollTop() {
    return layout.scroll(this).y;
  }

  set scrollTop(pixels) {
    layout.scrollTo(this, pixels);
  }

  /** How high everything in it is, including what is scrolled out of sight. */
  get scrollHeight() {
    return this.clientHeight + Math.round(layout.scroll(this).end);
  }

  scrollIntoView() {
    layout.reveal(this);
  }

  /** Does what a click of the player would do. */
  click() {
    if (!this.hasAttribute("disabled")) send(this, new PageEvent("click", { button: 0, detail: 0 }));
  }

  animate(frames, options) {
    return animate(this, frames, options);
  }
}

/** The names in the `class` attribute, one by one. */
class ClassList {
  #element;

  constructor(element) {
    this.#element = element;
  }

  contains(name) {
    return this.#element.classes.has(name);
  }

  add(...names) {
    for (const name of names) this.toggle(name, true);
  }

  remove(...names) {
    for (const name of names) this.toggle(name, false);
  }

  replace(name, other) {
    if (!this.contains(name)) return false;
    this.remove(name);
    this.add(other);
    return true;
  }

  toggle(name, force = !this.contains(name)) {
    if (this.contains(name) === force) return force;
    const names = new Set(this.#element.classes);
    if (force) names.add(name);
    else names.delete(name);
    this.#element.className = [...names].join(" ");
    return force;
  }
}
