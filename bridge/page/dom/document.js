// The document: the root of the tree, and who has the focus in it.

import { first, select } from "../style/selectors.js";
import { changes } from "./changes.js";
import { PageEvent, tell } from "./events.js";
import { HTMLElement } from "./html_element.js";
import { KINDS } from "./kinds.js";
import { List } from "./list.js";
import { Fragment, Node, Text } from "./node.js";
import { mark } from "./states.js";

/** The page itself. */
export class Document extends Node {
  isDocument = true;
  nodeName = "#document";
  /** True while nobody can see the page. */
  hidden = false;
  /** Whether everything is there. Scripts only run once it is. */
  readyState = "complete";
  title = "";
  /** What the document can do with the display it is on: see `browser/screen.js`. */
  screen;
  /** Where events go after the document. */
  window = null;
  #focused = null;
  #locking = null;

  constructor(screen) {
    super();
    this.screen = screen;
    this.documentElement = this.appendChild(this.createElement("html"));
    this.head = this.documentElement.appendChild(this.createElement("head"));
    this.body = this.documentElement.appendChild(this.createElement("body"));
  }

  get eventParent() {
    return this.window;
  }

  createElement(name) {
    return new (KINDS[name] ?? HTMLElement)(name, this);
  }

  /** Drawings. The page does not care for namespaces. */
  createElementNS(_namespace, name) {
    return this.createElement(name);
  }

  createTextNode(words) {
    return new Text(String(words));
  }

  createDocumentFragment() {
    return new Fragment();
  }

  get visibilityState() {
    return this.hidden ? "hidden" : "visible";
  }

  /** The window the document is shown in, by the name scripts know. */
  get defaultView() {
    return this.window;
  }

  getElementById(id) {
    for (const element of this.descendants()) if (element.id === id) return element;
    return null;
  }

  querySelector(selector) {
    return first(this, selector);
  }

  querySelectorAll(selector) {
    return List.from(select(this, selector));
  }

  /** The element that has the focus. Taken off the page it loses it. */
  get activeElement() {
    return this.#focused?.isConnected ? this.#focused : this.body;
  }

  hasFocus() {
    return !this.hidden;
  }

  moveFocus(element) {
    const before = this.#focused;
    if (before === element) return;
    this.#focused = element;
    mark("focus", element ? [element] : []);
    // An empty field says what it is for until somebody writes in it.
    for (const field of [before, element]) if (field?.isField) changes.value(field);
    if (before?.isConnected) tell(before, new PageEvent("blur", { bubbles: false }));
    if (element) tell(element, new PageEvent("focus", { bubbles: false }));
  }

  /** What fills the display. Whatever asks for it, it is always the whole page. */
  get fullscreenElement() {
    return this.screen.isFilled ? this.documentElement : null;
  }

  exitFullscreen() {
    return this.screen.unfill();
  }

  /** What keeps the mouse to itself. */
  get pointerLockElement() {
    return this.screen.isLocked ? this.#locking : null;
  }

  /** Asks for the mouse in the name of an element. */
  lockPointer(element, options) {
    this.#locking = element;
    return this.screen.lock(options);
  }

  exitPointerLock() {
    this.screen.unlock();
  }
}
