// Spawn's boxes, made of the elements of a real page.
//
// The bridge turns a page into boxes, and this turns the boxes into a page again. That is not as pointless as it
// sounds: what is missing or wrong on the way is missing or wrong here as well, and a browser can show it.

/** The element that holds all boxes without another one around them. */
let stage = null;

/** Every root box in the order in which it was made. Roots lie above each other in that order. */
export function openStage(element) {
  stage = element;
}

/** Bars of the browser would take room that Spawn's lists give to what is in them. */
const RESET = "box-sizing:border-box;scrollbar-width:none;";

/** Fonts and colours that a box has when it does not say so. */
const PLAIN = "color:#ffffff;";

export class Box {
  isRoot = true;
  #style = "";
  #text = undefined;
  #children = [];

  constructor(thing, { style = "", text, children, textInput, scroll }) {
    this.thing = thing;
    this.element = document.createElement(textInput ? "textarea" : "div");
    this.element.thing = thing;
    if (textInput) this.element.rows = 1;
    if (textInput) this.field = new Field(this);
    if (scroll) this.scroll = new Scroll(this.element);
    this.style = style;
    if (text !== undefined) this.text = text;
    if (children) this.children = children;
    // In Spawn a box without another one around it lies in the middle of the display. The bridge only ever leaves its
    // root, its forerunners and boxes that are about to get a place without one.
    stage.append(this.element);
  }

  get style() {
    return this.#style;
  }

  set style(style) {
    this.#style = style;
    this.element.style.cssText = `${RESET}${this.isRoot ? PLAIN : ""}${this.field ? FIELD : ""}${style}`;
  }

  get text() {
    return this.field ? this.element.value : this.#text;
  }

  set text(text) {
    this.#text = text;
    if (this.field) {
      if (this.element.value !== text) this.element.value = text;
    } else if (this.#children.length === 0 || text) {
      this.element.textContent = text;
      this.element.append(...this.#children.map(({ box }) => box.element));
    }
  }

  set children(things) {
    for (const { box } of this.#children) if (!things.some((thing) => thing.box === box)) box.leave(this.element);
    this.#children = things;
    this.element.replaceChildren(...(this.#text ? [this.#text] : []), ...things.map(({ box }) => box.element));
    for (const { box } of things) box.enter();
  }

  enter() {
    if (!this.isRoot) return;
    this.isRoot = false;
    this.style = this.#style;
  }

  /** Leaves the box around it, unless it is in another one already. */
  leave(parent) {
    if (this.element.parentElement !== parent) return;
    this.element.remove();
  }

  get middle() {
    const { left, top, width, height } = this.element.getBoundingClientRect();
    return { space: 0, x: left + width / 2, y: top + height / 2, z: 0 };
  }

  get size() {
    const { width, height } = this.element.getBoundingClientRect();
    return { x: width, y: height, z: 0 };
  }

  remove() {
    this.element.remove();
  }
}

/** A text field looks like any other box until somebody writes in it. */
const FIELD = "resize:none;outline:none;overflow:hidden;margin:0;";

/** `thing.textInput` */
class Field {
  constructor({ element }) {
    this.element = element;
  }

  get focused() {
    return document.activeElement === this.element;
  }

  set focused(isFocused) {
    if (isFocused) this.element.focus({ preventScroll: true });
    else this.element.blur();
  }

  get start() {
    return this.element.selectionStart;
  }

  get end() {
    return this.element.selectionEnd;
  }
}

/** `thing.scroll` */
class Scroll {
  constructor(element) {
    this.element = element;
  }

  get y() {
    return this.element.scrollTop;
  }

  set y(pixels) {
    this.element.scrollTop = pixels;
  }

  get end() {
    return this.element.scrollHeight - this.element.clientHeight;
  }
}
