// `<img>` and `new Image()`.

import { attempt } from "../browser/tasks.js";
import { HTMLElement } from "./html_element.js";

/** Pictures by the ends of their names. Browsers look at the bytes, but a `data:` address has to say it. */
const TYPES = { png: "png", jpg: "jpeg", jpeg: "jpeg", webp: "webp", gif: "gif", svg: "svg+xml", avif: "avif" };

/** Bytes that are turned into text at a time: a function takes only so many arguments. */
const RUN = 2 ** 15;

export class HTMLImageElement extends HTMLElement {
  /** The decoded picture, for a canvas. */
  bitmap = null;
  /** The same for a box, as a `data:` address. */
  address = null;
  complete = true;
  #coming = Promise.resolve();
  /** How large the picture is by itself. */
  #natural = [0, 0];

  get src() {
    return this.getAttribute("src") ?? "";
  }

  set src(address) {
    this.setAttribute("src", address);
  }

  get naturalWidth() {
    return this.#natural[0];
  }

  get naturalHeight() {
    return this.#natural[1];
  }

  get width() {
    return Number(this.getAttribute("width") ?? this.naturalWidth);
  }

  set width(pixels) {
    this.setAttribute("width", pixels);
  }

  get height() {
    return Number(this.getAttribute("height") ?? this.naturalHeight);
  }

  set height(pixels) {
    this.setAttribute("height", pixels);
  }

  /** Resolves once the picture can be painted, and fails if it never will. */
  decode() {
    return this.#coming;
  }

  setAttribute(name, value) {
    super.setAttribute(name, value);
    if (name === "src") this.#load(String(value));
  }

  #load(address) {
    this.complete = false;
    const coming = this.#take(address);
    this.#coming = coming;
    const isLatest = () => this.#coming === coming;
    coming.then(
      () => isLatest() && this.#settle("load"),
      () => isLatest() && this.#settle("error"),
    );
  }

  #settle(type) {
    this.complete = true;
    attempt(() => this.announce(type));
  }

  async #take(address) {
    const { fetch, createImageBitmap } = this.ownerDocument.window;
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(`the picture ${address} is not there`);
    const bytes = new Uint8Array(await answer.arrayBuffer());
    const type = typeOf(address);
    if (type === "image/svg+xml") {
      // Browsers only turn a drawing into pixels on a real page. Boxes show it all the same, but canvases cannot.
      this.#natural = sizeOfDrawing(new TextDecoder().decode(bytes));
    } else {
      this.bitmap = await createImageBitmap(new Blob([bytes], { type }));
      this.#natural = [this.bitmap.width, this.bitmap.height];
    }
    this.address = address.startsWith("data:") ? address : `data:${type};base64,${base64(bytes)}`;
  }
}

/** How large an SVG drawing wants to be: what it says itself, or else the size of a drawing that says nothing. */
function sizeOfDrawing(text) {
  const [head] = /<svg\b[^>]*>/i.exec(text) ?? [""];
  const [, across, down] = /viewBox\s*=\s*["'][\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(head) ?? [];
  const side = (name) => Number(new RegExp(`\\s${name}\\s*=\\s*["']([\\d.]+)(?:px)?["']`).exec(head)?.[1]);
  return [side("width") || Number(across) || 300, side("height") || Number(down) || 150];
}

function typeOf(address) {
  const [, said] = /^data:([^;,]+)/.exec(address) ?? [];
  const [, ending] = /\.(\w+)(?:[?#].*)?$/.exec(address) ?? [];
  return said ?? `image/${TYPES[ending?.toLowerCase()] ?? "png"}`;
}

function base64(bytes) {
  let text = "";
  for (let at = 0; at < bytes.length; at += RUN) text += String.fromCharCode(...bytes.subarray(at, at + RUN));
  return btoa(text);
}
