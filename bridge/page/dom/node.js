// The tree the page is made of.

import { changes } from "./changes.js";
import { Listening } from "./events.js";

/** Something in the tree: an element, or words. */
export class Node extends Listening {
  parentNode = null;
  childNodes = [];

  get parentElement() {
    return this.parentNode?.isElement ? this.parentNode : null;
  }

  /** Where events go after this node. */
  get eventParent() {
    return this.parentNode;
  }

  get firstChild() {
    return this.childNodes[0] ?? null;
  }

  get lastChild() {
    return this.childNodes.at(-1) ?? null;
  }

  get nextSibling() {
    return this.sibling(1);
  }

  get previousSibling() {
    return this.sibling(-1);
  }

  /** The node so many places further on. */
  sibling(steps) {
    const siblings = this.parentNode?.childNodes;
    return siblings?.[siblings.indexOf(this) + steps] ?? null;
  }

  hasChildNodes() {
    return this.childNodes.length > 0;
  }

  get isConnected() {
    let top = this;
    while (top.parentNode) top = top.parentNode;
    return top.isDocument === true;
  }

  contains(other) {
    for (let at = other; at; at = at.parentNode) if (at === this) return true;
    return false;
  }

  appendChild(child) {
    this.insert(child, this.childNodes.length);
    return child;
  }

  insertBefore(child, next) {
    child.remove?.();
    this.insert(child, next ? this.childNodes.indexOf(next) : this.childNodes.length);
    return child;
  }

  append(...children) {
    this.insert(bundle(children), this.childNodes.length);
  }

  prepend(...children) {
    this.insert(bundle(children), 0);
  }

  before(...nodes) {
    this.parentNode?.insertBefore(bundle(nodes), this);
  }

  after(...nodes) {
    this.parentNode?.insertBefore(bundle(nodes), this.nextSibling);
  }

  replaceWith(...nodes) {
    this.before(...nodes);
    this.remove();
  }

  replaceChildren(...children) {
    this.clear();
    if (children.length > 0) this.append(...children);
    else changes.children(this);
  }

  removeChild(child) {
    const index = this.childNodes.indexOf(child);
    if (index < 0) throw new Error("removeChild: this node is not a child of the other one");
    this.childNodes.splice(index, 1);
    child.parentNode = null;
    changes.gone(child);
    changes.children(this);
    return child;
  }

  /** Takes everything out, to make room for something else. */
  clear() {
    const gone = this.childNodes;
    this.childNodes = [];
    for (const child of gone) {
      child.parentNode = null;
      changes.gone(child);
    }
  }

  replaceChild(child, old) {
    child.remove();
    const index = this.childNodes.indexOf(old);
    this.removeChild(old);
    this.insert(child, index);
    return old;
  }

  remove() {
    this.parentNode?.removeChild(this);
  }

  /** Puts a node, or everything in a fragment, before the child that is at `index` now. */
  insert(child, index) {
    const arrived = child.isFragment ? [...child.childNodes] : [child];
    for (const node of arrived) {
      node.remove();
      node.parentNode = this;
    }
    this.childNodes.splice(Math.min(index, this.childNodes.length), 0, ...arrived);
    changes.children(this);
    for (const node of arrived) node.arrived();
  }

  /** Called when the node itself has been put somewhere, for those to whom that means something. */
  arrived() {}

  /** Every element below this one, in the order of the document. */
  *descendants() {
    for (const child of this.childNodes) {
      if (!child.isElement) continue;
      yield child;
      yield* child.descendants();
    }
  }
}

/** Several nodes in one. Plain texts become nodes on the way. */
function bundle(things) {
  const fragment = new Fragment();
  for (const thing of things) fragment.insert(thing instanceof Node ? thing : new Text(String(thing)), Infinity);
  return fragment;
}

/** Words between elements. */
export class Text extends Node {
  nodeName = "#text";
  #words;

  constructor(words) {
    super();
    this.#words = words;
  }

  get nodeValue() {
    return this.#words;
  }

  set nodeValue(words) {
    if (this.#words === words) return;
    this.#words = String(words ?? "");
    changes.text(this);
  }

  get data() {
    return this.#words;
  }

  set data(words) {
    this.nodeValue = words;
  }

  get textContent() {
    return this.#words;
  }

  set textContent(words) {
    this.nodeValue = words;
  }

  cloneNode() {
    return new Text(this.#words);
  }
}

/** Nodes without a home, such as the content of a template. */
export class Fragment extends Node {
  isFragment = true;
  nodeName = "#document-fragment";

  get firstElementChild() {
    return this.childNodes.find((child) => child.isElement) ?? null;
  }

  get children() {
    return this.childNodes.filter((child) => child.isElement);
  }

  cloneNode(isDeep = false) {
    const copy = new Fragment();
    if (isDeep) for (const child of this.childNodes) copy.appendChild(child.cloneNode(true));
    return copy;
  }
}
