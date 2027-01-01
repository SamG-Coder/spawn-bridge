// Finds the canvases of the page, and paints what is on them onto a single one, the glass, which covers the display.
// `picture.js` says how the glass is shown.

import { rect } from "./boxes/places.js";
import { behind } from "./boxes/tree.js";
import { window } from "./browser/window.js";
import { stage } from "./stage.js";
import { news } from "./style/restyle.js";

export const glass = new OffscreenCanvas(1, 1);
const pen = glass.getContext("2d");

/** Whether the page has a picture, so that its ground must not cover it. */
let isShown = false;
behind.isShown = () => isShown;

/** Finds the canvases that are to be seen, and keeps the ground of the page from covering them. */
export function findCanvases() {
  const canvases = [...window.document.descendants()].filter(isSeen);
  if (canvases.length > 0 !== isShown) turn(!isShown);
  return canvases;
}

/**
 * Returns what paints the glass, to be called in each frame in which the game may have painted. The glass is shown by a
 * thing with the property `name`, whose `count` says whether it is to be drawn. Where no canvas is, the glass has the
 * colour of the page's ground, or nothing at all if it `isClear`.
 *
 * With `knowsStage` the glass shrinks to a single point as long as the stage is the whole picture (see `stage.js`), and
 * whoever shows the glass is to show the stage in place of it.
 */
export function painter(name, { isClear = false, knowsStage = false } = {}) {
  /** Everything else on the screen lies in front of it. */
  const thing = spawn({ [name]: { count: 0 }, at: [0, 0, 0, -1] });
  const show = (count) => {
    if (thing[name].count !== count) thing[name].count = count;
  };
  return () => {
    const painted = findCanvases().filter(({ surface }) => surface);
    show(Number(painted.length > 0));
    if (knowsStage && painted.length === 1 && isStage(painted[0])) shrink();
    else if (painted.length > 0) paint(painted, isClear ? null : groundOf(window.document));
  };
}

/** Most games have one canvas, and it fills the display. Copying it would cost as much as painting it did. */
function isStage(canvas) {
  if (canvas.surface !== stage) return false;
  const { left, top, width, height } = rect(canvas);
  const { innerWidth, innerHeight } = window;
  const isWhole = [left, top, width - innerWidth, height - innerHeight].every((off) => Math.abs(off) < 1);
  const { look } = canvas.appearance;
  // The card smoothes as it enlarges, and leaves points out when it has to make something much smaller.
  const isSmooth = !/pixelated|crisp-edges/.test(look.get("image-rendering"));
  const isFine = stage.width <= innerWidth * window.devicePixelRatio * MOST;
  return isWhole && isSmooth && isFine && look.get("opacity", "1") === "1" && stage.width > 0 && stage.height > 0;
}

/** So many times as many points as the display has may a canvas have that the card is to make smaller by itself. */
const MOST = 1.5;

function shrink() {
  if (glass.width !== 1 || glass.height !== 1) Object.assign(glass, { width: 1, height: 1 });
}

function paint(canvases, ground) {
  const { innerWidth, innerHeight } = window;
  const scale = canvases.reduce((most, canvas) => Math.max(most, density(canvas)), 1);
  const [width, height] = [innerWidth, innerHeight].map((side) => Math.round(side * scale));
  if (glass.width !== width || glass.height !== height) Object.assign(glass, { width, height });
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  if (ground) {
    pen.fillStyle = ground;
    pen.fillRect(0, 0, innerWidth, innerHeight);
  } else {
    pen.clearRect(0, 0, innerWidth, innerHeight);
  }
  for (const canvas of canvases) lay(canvas);
}

/** Whether a canvas has anything to show. Those with a card draw by themselves, but the ground must not cover them. */
function isSeen(element) {
  if (element.localName !== "canvas" || !element.isPainted || !element.appearance) return false;
  const { width, height } = rect(element);
  return width > 0 && height > 0;
}

function turn(isOn) {
  isShown = isOn;
  const { body, documentElement } = window.document;
  for (const element of [documentElement, body]) news.looks.add(element);
}

/** Pixels that a canvas has for each one of the page. No more are drawn than the display can show. */
function density(canvas) {
  return Math.min(canvas.surface.width / rect(canvas).width, window.devicePixelRatio);
}

/** The colour behind everything. What the page paints there with pictures or gradients is left out. */
function groundOf({ documentElement, body }) {
  for (const { appearance } of [body, documentElement]) {
    const look = appearance?.look;
    const color = look?.get("background-color") ?? look?.get("background");
    if (color && !/\(.*\(|url|gradient|none|transparent/.test(color)) return color;
  }
  return "#ffffff";
}

function lay(canvas) {
  const { left, top, width, height } = rect(canvas);
  const { look } = canvas.appearance;
  const { width: across, height: down } = canvas.surface;
  if (across === 0 || down === 0) return;
  pen.imageSmoothingEnabled = !/pixelated|crisp-edges/.test(look.get("image-rendering"));
  pen.globalAlpha = Number(look.get("opacity", "1"));
  pen.drawImage(canvas.surface, 0, 0, across, down, left, top, width, height);
  pen.globalAlpha = 1;
}
