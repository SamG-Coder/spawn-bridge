// `<canvas>`. What is painted on it is shown by `picture.js`, behind the interface.

import { takeStage } from "../stage.js";
import { changes } from "./changes.js";
import { HTMLElement } from "./html_element.js";

export class HTMLCanvasElement extends HTMLElement {
  #width = 300;
  #height = 150;
  /** The canvas behind this one, for those that are painted in two dimensions. */
  surface = null;
  /** The context that the canvas was first asked for: a canvas only ever has one. */
  #context = null;

  get width() {
    return this.#width;
  }

  set width(pixels) {
    this.#width = Math.max(Math.trunc(pixels), 0);
    // As in every browser, this also empties the canvas.
    if (this.surface) this.surface.width = this.#width;
    changes.value(this);
  }

  get height() {
    return this.#height;
  }

  set height(pixels) {
    this.#height = Math.max(Math.trunc(pixels), 0);
    if (this.surface) this.surface.height = this.#height;
    changes.value(this);
  }

  /** "2d", or "webgpu" if the game has brought a card (see `gpu/card.js`). Null for everything else. */
  getContext(kind, options) {
    this.#context ??= kind === "2d" ? this.#paint(options) : this.ownerDocument.screen.context(this, kind);
    return this.#context;
  }

  /** Gives the canvas to somebody who draws its picture in another way, behind the page. */
  claim(context) {
    this.#context = context;
  }

  /** Whether anybody has asked for something to paint with. */
  get isPainted() {
    return this.#context !== null;
  }

  #paint(options) {
    this.surface = takeStage(this, options) ?? new OffscreenCanvas(1, 1);
    Object.assign(this.surface, { width: this.#width, height: this.#height });
    const context = this.surface.getContext("2d", options);
    // Elements of this page mean nothing to a real canvas, but what is behind them does.
    const draw = context.drawImage;
    context.drawImage = (picture, ...place) => draw.call(context, sourceOf(picture), ...place);
    const pattern = context.createPattern;
    context.createPattern = (picture, ...how) => pattern.call(context, sourceOf(picture), ...how);
    return context;
  }

  setAttribute(name, value) {
    super.setAttribute(name, value);
    if (name === "width" || name === "height") this[name] = Number(value);
  }
}

/** What a real canvas can draw in place of an element. */
const sourceOf = (picture) => picture.surface ?? picture.bitmap ?? picture;
