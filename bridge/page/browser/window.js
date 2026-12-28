// The window the game runs in.

import { Document } from "../dom/document.js";
import { Listening } from "../dom/events.js";
import { getGamepads } from "../input/pads.js";
import { computed } from "../style/computed.js";
import { clock } from "./clock.js";
import { device, platform, userAgent } from "./device.js";
import { screen } from "./screen.js";
import { localStorage, sessionStorage } from "./storage.js";
import { attempt, cancelAnimationFrame, queueTask, requestAnimationFrame } from "./tasks.js";

/** What the player reads. Spawn has no `navigator.language`, but dates are written in the browser's own language. */
const language = new Intl.DateTimeFormat().resolvedOptions().locale;

const navigator = {
  /** Filled in when the page opens, for games that bring a card: see `gpu/card.js`. */
  gpu: undefined,
  getGamepads,
  language,
  languages: [language],
  onLine: true,
  platform,
  userAgent,
  maxTouchPoints: device.fingers,
  /** Phones shake where they can. Spawn does not let games ask for it. */
  vibrate: () => false,
};

/** A browser's window, as far as games look out of it. */
export class Window extends Listening {
  document = new Document(screen);
  localStorage = localStorage;
  sessionStorage = sessionStorage;
  /** `search` is what the page was opened with. Everything else is made up: Spawn does not tell its address. */
  location = {
    ...{ href: "https://game.invalid/", origin: "https://game.invalid", protocol: "https:", host: "game.invalid" },
    ...{ hostname: "game.invalid", pathname: "/", hash: "", search: "" },
    /** Opens the page anew, in the same room or another one. */
    reload: () => room.rejoin(),
  };
  navigator = navigator;
  /** Not in any browser: what kind of device this is, see `device.js`. */
  device = device;
  innerWidth = 0;
  innerHeight = 0;
  performance = { now: clock.present, timeOrigin: 0, mark() {}, measure() {} };
  requestAnimationFrame = requestAnimationFrame;
  cancelAnimationFrame = cancelAnimationFrame;
  queueMicrotask = queueTask;
  getComputedStyle = computed;
  clearTimeout = (number) => clearTimeout(number);
  clearInterval = (number) => clearInterval(number);
  /** Loads one of the game's files. */
  fetch = null;
  /** Decodes a picture. */
  createImageBitmap = null;

  constructor() {
    super();
    this.document.window = this;
  }

  /** Pages ask for themselves under many names. */
  get window() {
    return this;
  }

  get self() {
    return this;
  }

  get top() {
    return this;
  }

  get devicePixelRatio() {
    return devicePixelRatio;
  }

  matchMedia(query) {
    return matchMedia(query);
  }

  setTimeout(callback, milliseconds, ...details) {
    return setTimeout(() => attempt(callback, ...details), milliseconds);
  }

  setInterval(callback, milliseconds, ...details) {
    return setInterval(() => attempt(callback, ...details), milliseconds);
  }
}

/** The only window there is. The game's code asks for it as soon as it is loaded. */
export const window = new Window();

/**
 * Questions about the display and the player's wishes that games ask once, when they start. The first answer to such a
 * question is always no, because Spawn has to ask the browser itself, and the right one is there a moment later. So
 * each is asked here before that.
 */
const QUESTIONS = [
  ...["(dynamic-range: high)", "(prefers-reduced-motion: reduce)", "(prefers-color-scheme: dark)"],
  ...["(pointer: coarse)", "(pointer: fine)", "(hover: hover)", "(hover: none)", "(orientation: portrait)"],
];
for (const question of QUESTIONS) matchMedia(question);
