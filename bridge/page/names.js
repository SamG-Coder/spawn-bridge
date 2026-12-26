// The browser's names, as the game's own files know them.
//
// The packer adds an import from here to every file of a game, with the names that the file uses (`packer/adapt.js`).
// Whatever is missing here is taken from Spawn itself, which has most of what is not about a page.

import { Answer, Request } from "../files/store.js";
import { URLSearchParams } from "./browser/address.js";
import { AudioContext as makeAudioContext } from "./browser/sound.js";
import { queueTask } from "./browser/tasks.js";
import { window } from "./browser/window.js";
import { HTMLAudioElement } from "./dom/audio.js";
import { HTMLCanvasElement } from "./dom/canvas.js";
import { Element } from "./dom/element.js";
import { CustomEvent, Event } from "./dom/events.js";
import { HTMLElement } from "./dom/html_element.js";
import { HTMLImageElement } from "./dom/image.js";
import { HTMLInputElement } from "./dom/input.js";

export { Window } from "./browser/window.js";
export { Node } from "./dom/node.js";
export { Gamepad } from "./input/pads.js";
export { makeAudioContext as AudioContext, Answer as Response, CustomEvent, Element, Event, HTMLAudioElement };
export { HTMLCanvasElement, HTMLElement, HTMLImageElement, HTMLInputElement, Request, URLSearchParams, window };
export { queueTask as queueMicrotask };
export const { console, DOMException } = globalThis;

export const {
  document,
  navigator,
  location,
  localStorage,
  sessionStorage,
  performance,
  requestAnimationFrame,
  cancelAnimationFrame,
  getComputedStyle,
} = window;

/** The window is the global object of a page, whatever a script calls it. */
export { window as globalThis, window as self };

/** What a canvas here gives to paint with is the kind that needs no page. */
export const CanvasRenderingContext2D = globalThis.OffscreenCanvasRenderingContext2D;

/** How large the page is. Whoever has imported these always sees the latest numbers. */
export let { innerWidth, innerHeight, devicePixelRatio } = window;

// Nobody has listened before, so everybody else is told after the numbers are right.
window.addEventListener("resize", () => {
  ({ innerWidth, innerHeight, devicePixelRatio } = window);
});

// These are methods of the window, but scripts call them without saying so.

export const fetch = (...details) => window.fetch(...details);
export const createImageBitmap = (...details) => window.createImageBitmap(...details);
export const addEventListener = (...details) => window.addEventListener(...details);
export const removeEventListener = (...details) => window.removeEventListener(...details);
export const dispatchEvent = (event) => window.dispatchEvent(event);
export const matchMedia = (query) => window.matchMedia(query);
export const setTimeout = (...details) => window.setTimeout(...details);
export const setInterval = (...details) => window.setInterval(...details);

/** `new Image()` and `new Audio()`: elements that are not on the page yet. */
export function Image(width, height) {
  const picture = new HTMLImageElement("img", document);
  if (width !== undefined) picture.width = width;
  if (height !== undefined) picture.height = height;
  return picture;
}

export function Audio(address) {
  const sound = new HTMLAudioElement("audio", document);
  if (address !== undefined) sound.src = address;
  return sound;
}

/**
 * Holds a file on its way from the game's memory to `createImageBitmap`, for games that decode pictures by themselves
 * (see `open()` in `page.js`). A real one also remembers its bytes, because handing it to another process fails when
 * the computer runs short of memory.
 */
export class Blob extends globalThis.Blob {
  constructor(parts, options) {
    super(parts, options);
    if (parts?.length === 1 && ArrayBuffer.isView(parts[0])) [this.bytes] = parts;
  }
}

/** Stands in for `Math.random()`, which Spawn makes the same for everybody in a room. */
export function chance() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

/** Scripts also look for many of these at the window: `window.AudioContext`, or `"serviceWorker" in window`. */
Object.assign(window, {
  ...{ Image, Audio, AudioContext: makeAudioContext, Blob, Response: Answer, Request, URLSearchParams },
  ...{ Element, HTMLElement, HTMLCanvasElement, HTMLImageElement, HTMLInputElement, HTMLAudioElement },
  ...{ Event, CustomEvent, console },
});
for (const name of ["crypto", "Math", "JSON", "URL", "WebAssembly", "TextDecoder", "TextEncoder", "OffscreenCanvas"]) {
  window[name] = globalThis[name];
}
