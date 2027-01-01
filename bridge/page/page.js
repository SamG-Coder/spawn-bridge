// The page the game runs in: a browser window as far as the game can tell, made of Spawn's boxes.

import { follow } from "./boxes/field.js";
import { sendForerunners } from "./boxes/forerunners.js";
import { load } from "./boxes/ink.js";
import { isShown, rect, reveal, scroll, scrollTo } from "./boxes/places.js";
import { draw, erase } from "./boxes/tree.js";
import { layVeils } from "./boxes/veil.js";
import { begin, clock, hold } from "./browser/clock.js";
import { edgesOf } from "./browser/edges.js";
import { makeSound } from "./browser/processor.js";
import { screen } from "./browser/screen.js";
import { releaseSamples } from "./browser/sound.js";
import { finish, runFrame, trouble } from "./browser/tasks.js";
import { window } from "./browser/window.js";
import { PageEvent, send } from "./dom/events.js";
import { layout } from "./dom/layout.js";
import { noticeFrame, watchAttention } from "./input/attention.js";
import { tellLate } from "./input/pointer.js";
import { listenToPlayer } from "./input/heard.js";
import { advance } from "./motion/moving.js";
import { started } from "./motion/played.js";
import { aimed, followed } from "./motion/transitions.js";
import { paint } from "./picture.js";
import { amendments } from "./style/amendments.js";
import { defaults } from "./style/defaults.js";
import { dress, resize, restyle, watchers } from "./style/restyle.js";
import { parseSheet } from "./style/sheet.js";

export { remember } from "./browser/storage.js";

/** Whether what the game drew last cannot be shown yet. */
let isBusy;

/** What the player reads when the game has crashed. */
let farewell;

/**
 * Builds the page.
 *
 * - `body` and `styles` are the game's own, and `outermost` has the attributes of its `<html>`
 *   and `<body>`.
 * - `query` is the end of its address, from the question mark on.
 * - `fetch` loads its files.
 * - `decode` turns pictures into something its canvases can draw. Without it, the browser's own way is taken.
 * - `card` is what a game with a renderer of its own draws with: see `gpu/card.js`.
 * - `isBusy()` says that the engine is not ready for the world the game has drawn. Until it is, the page stands still.
 * - `farewell` is what the player reads when the game has crashed. If it is empty, the game says something itself.
 */
export function open({ body, styles, outermost = {}, query = "", fetch, decode = decodeByItself, ...others }) {
  const { card = null } = others;
  isBusy = others.isBusy ?? (() => false);
  farewell = others.farewell ?? "The game has stopped. Reload the page to go on.";
  window.location.search = query;
  window.location.href += query;
  Object.assign(window, { fetch, createImageBitmap: decode });
  screen.context = (canvas, kind) => (kind === "webgpu" && card ? card.context(canvas) : null);
  window.navigator.gpu = card?.gpu;
  Object.assign(layout, { rect, isShown, scroll, scrollTo, reveal });
  Object.assign(watchers, { aimed, hidden: erase });
  watchers.restyled = (element, before) => {
    followed(element, before);
    started(element, before);
  };
  trouble.report = report;
  watchAttention();
  listenToPlayer();
  const sheet = parseSheet(defaults + styles + amendments);
  dress(window.document, sheet);
  const { body: place, documentElement: root } = window.document;
  for (const [name, value] of Object.entries(outermost.html ?? {})) root.setAttribute(name, value);
  for (const [name, value] of Object.entries(outermost.body ?? {})) place.setAttribute(name, value);
  place.innerHTML = body;
  // A game can be played with another typeface, so a missing one stops nobody.
  for (const face of sheet.faces) load(face, fetch).catch(console.error);
  sendForerunners();
}

/** Pictures may also come from an `<img>` or a `<canvas>`, of which the browser only knows what is in them. */
const decodeByItself = (source, ...details) =>
  createImageBitmap(source.surface ?? source.bitmap ?? source, ...details);

/** Runs one frame of the game, which will be seen at `now` (seconds). */
export function turn(now, { canvas }) {
  // What is heard goes on even while the picture stands still.
  makeSound();
  if (isBusy()) {
    hold();
    return;
  }
  begin(now * 1000);
  measure(canvas);
  noticeFrame();
  tellLate();
  noticeFilling();
  finish();
  advance();
  if (runFrame(clock.now)) releaseSamples();
  // The world this frame has drawn may still be on its way. What covers it stays until it is there.
  if (isBusy()) return;
  restyle();
  paint();
  draw(window.document.documentElement);
  follow();
  layVeils();
}

/** Whether the page filled the display when it was last looked at. */
let wasFilled = false;

/** Spawn does not say when the page begins or ceases to fill the display, so this looks in each frame. */
function noticeFilling() {
  if (screen.isFilled === wasFilled) return;
  wasFilled = !wasFilled;
  send(window.document, new PageEvent("fullscreenchange"));
}

/** Notices when the display has another size, or something else lies over its edges. */
function measure(canvas) {
  const { width, height } = canvas;
  const { inline } = window.document.documentElement;
  for (const [variable, wide] of Object.entries(edgesOf(canvas))) inline.setProperty(variable, wide);
  if (window.innerWidth === width && window.innerHeight === height) return;
  Object.assign(window, { innerWidth: width, innerHeight: height });
  resize(width, height);
  send(window, new PageEvent("resize"));
}

/** An error that nobody has caught. After a crash in WebAssembly nothing of the game can be trusted. */
function report(error) {
  console.error(error);
  send(window, new PageEvent("error", { error, message: String(error?.message ?? error) }));
  if (farewell && error instanceof WebAssembly.RuntimeError) sayInstead(farewell);
}

/** Tells the player why there is no game. */
export function giveUp(error) {
  console.error(error);
  sayInstead(error?.message ?? String(error));
}

const NOTE =
  "position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center; padding: 24px; margin: 0; " +
  "background: #10161a; color: #f1ebdd; font-family: sans-serif; font-size: 18px; text-align: center;";

/** Puts a sentence in the place of the page. */
export function sayInstead(words) {
  const { document } = window;
  const note = document.createElement("p");
  note.setAttribute("style", NOTE);
  // Errors of the engine have marks in them that no letter stands for.
  note.textContent = words.replace(/[\0-\x1f]+/g, " ").trim();
  document.body.replaceChildren(note);
}

/** The game's own code has run once. Now it hears what browsers tell when a page is complete. */
export function arrived() {
  send(window.document, new PageEvent("DOMContentLoaded"));
  send(window, new PageEvent("load"));
}
