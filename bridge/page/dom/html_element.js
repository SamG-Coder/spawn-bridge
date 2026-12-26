// What every element of the page can do besides holding others.

import { changes } from "./changes.js";
import { Element } from "./element.js";
import { PageEvent, tell } from "./events.js";
import { parse, serialize } from "./html.js";
import { layout } from "./layout.js";

/** Where `insertAdjacentHTML` puts things, by the names browsers have for the places. */
const PLACES = { beforebegin: "before", afterbegin: "prepend", beforeend: "append", afterend: "after" };

/** Elements that take the focus without being told to. */
const FOCUSABLE = new Set(["button", "input", "textarea"]);

/** An element of the page. Drawings are made of these too, which does no harm. */
export class HTMLElement extends Element {
  /** The document it was made for. */
  ownerDocument;

  constructor(name, ownerDocument) {
    super(name);
    this.ownerDocument = ownerDocument;
  }

  get innerHTML() {
    return this.childNodes.map(serialize).join("");
  }

  set innerHTML(html) {
    const content = this.read(html);
    this.clear();
    this.insert(content, 0);
  }

  get outerHTML() {
    return serialize(this);
  }

  insertAdjacentHTML(place, html) {
    this[PLACES[place]](this.read(html));
  }

  /** Makes nodes of HTML without putting them anywhere. */
  read(html) {
    return parse(html, (name) => this.ownerDocument.createElement(name));
  }

  cloneNode(isDeep = false) {
    const copy = this.ownerDocument.createElement(this.localName);
    for (const { name, value } of this.attributes) copy.setAttribute(name, value);
    if (isDeep) for (const child of this.childNodes) copy.appendChild(child.cloneNode(true));
    return copy;
  }

  // Attributes that scripts read and write as properties

  get disabled() {
    return this.hasAttribute("disabled");
  }

  set disabled(disabled) {
    this.toggleAttribute("disabled", Boolean(disabled));
  }

  get title() {
    return this.getAttribute("title") ?? "";
  }

  set title(words) {
    this.setAttribute("title", words);
  }

  get tabIndex() {
    return Number(this.getAttribute("tabindex") ?? (FOCUSABLE.has(this.localName) ? 0 : -1));
  }

  set tabIndex(index) {
    this.setAttribute("tabindex", index);
  }

  // Focus

  /** Whether focus can come here at all. */
  get isFocusable() {
    const canHave = this.hasAttribute("tabindex") || FOCUSABLE.has(this.localName);
    return canHave && !this.disabled && this.isConnected && layout.isShown(this);
  }

  focus() {
    if (this.isFocusable) this.ownerDocument.moveFocus(this);
  }

  blur() {
    if (this.ownerDocument.activeElement === this) this.ownerDocument.moveFocus(null);
  }

  // The display

  requestFullscreen() {
    return this.ownerDocument.screen.fill();
  }

  requestPointerLock(options) {
    return this.ownerDocument.lockPointer(this, options);
  }

  /** Fingers belong to what they first touched anyway: see `input/pointer.js`. */
  setPointerCapture() {}

  releasePointerCapture() {}

  hasPointerCapture() {
    return false;
  }

  /** Tells whoever draws that something about the element itself has changed, and those who wait for it. */
  announce(type) {
    changes.value(this);
    tell(this, new PageEvent(type, { bubbles: false }));
  }
}
