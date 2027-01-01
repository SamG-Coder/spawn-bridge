// The mouse and fingers go to whatever lies under them, and do there what they do in every browser: press, give the
// focus, drag sliders and click.

import { attempt } from "../browser/tasks.js";
import { window } from "../browser/window.js";
import { PageEvent, send } from "../dom/events.js";
import { lineage, mark, states } from "../dom/states.js";
import * as scrolling from "./scrolling.js";
import { isOnThumb, slideTo } from "./slider.js";
import { elementAt } from "./under.js";

/** By finger: what it touched first. Until it is lifted, everything it does happens there. */
const touched = new Map();
/** What was under the mouse or the finger when it came down. */
let pressed = null;
/** The slider that is being dragged, and by whom. */
let dragged = null;

/** What a finger presses by being lifted over it. */
const BUTTONS = "button, a, label, summary, [role=button]";
/** So many frames a browser may take to tell of the click of a finger that was lifted. */
const WAIT = 3;
/** The press of a finger that the browser has not told of yet: `{ event, button, isQuiet, frames }`. */
let waiting = null;
/** By finger: whether the page has prevented what comes of its press. */
const quiet = new Set();
/** Whether the last finger's press was told without the browser. Should it still come, it is the same one again. */
let isTold = false;

/** Whether the last finger has moved a list. What browsers say of the mouse after that was not meant. */
let hasScrolled = false;

/** Something happened to the mouse or to a finger. */
export function point(event) {
  if (event.type === "pointerdown") {
    pressWaiting();
    isTold = false;
  } else if (event.type === "click") waiting = null;
  if (isScrolling(event) || (isTold && PRESSES.has(event.type))) return;
  const target = targetOf(event);
  if (!target) return;
  if (event.type === "pointermove" && event.pointerType === "mouse") hover(target);
  // What is switched off hears nothing of being pressed, and neither does what is in it.
  if (PRESSES.has(event.type) && lineage(target).some((element) => element.disabled)) return;
  locate(event, target);
  const allowed = send(target, event);
  if (event.type === "pointerup" && event.pointerType === "touch") expectClick(event, target);
  if (event.type === "pointerdown") {
    quiet[allowed ? "delete" : "add"](event.pointerId);
    // After `preventDefault` browsers tell of no `mousedown` any more, but still of the click.
    if (event.button === 0) pressed = target;
  }
  // A finger has left even when the game calls preventDefault. The next one can have the same id.
  if (allowed || isRelease(event)) REACTIONS[event.type]?.(event, target);
}

/**
 * A finger was lifted. Browsers only make a click of it if it has hardly moved, and some tell of none at all. On phones
 * that leaves players with buttons that do nothing. So whoever lifts a finger over the button it came down on has
 * pressed it, however far it has strayed.
 */
function expectClick(event, touchedFirst) {
  const button = touchedFirst.closest?.(BUTTONS);
  if (!button?.contains(elementAt(event.clientX, event.clientY))) return;
  waiting = { event, button, isQuiet: quiet.has(event.pointerId), frames: 0 };
}

/** A frame has begun. What the browser has not told of by now, it will not. */
export function tellLate() {
  if (waiting && ++waiting.frames > WAIT) attempt(pressWaiting);
}

function pressWaiting() {
  if (!waiting) return;
  const { event, button, isQuiet } = waiting;
  waiting = null;
  isTold = true;
  // The page may have taken it away by now, or switched it off.
  if (!button.contains(elementAt(event.clientX, event.clientY))) return;
  if (lineage(button).some((element) => element.disabled)) return;
  for (const type of isQuiet ? ["click"] : ["mousedown", "mouseup", "click"]) {
    const told = new PageEvent(type, { ...fieldsOf(event), button: 0, buttons: 0, detail: 1 });
    locate(told, button);
    if (send(button, told)) REACTIONS[type]?.(told, button);
  }
}

const HELD = ["ctrlKey", "metaKey", "altKey", "shiftKey"];
const FIELDS = ["pointerId", "pointerType", "isPrimary", "clientX", "clientY", ...HELD];
const fieldsOf = (event) => Object.fromEntries(FIELDS.map((field) => [field, event[field]]));

const isRelease = ({ type }) => type === "pointerup" || type === "pointercancel";

/** Whether an event belongs to a finger that moves a list. Nothing on the page hears of it any more. */
function isScrolling(event) {
  if (event.type === "pointerdown") hasScrolled = false;
  if (event.type === "pointermove") {
    const step = scrolling.pull(event);
    if (step === "begun") {
      send(targetOf(event), new PageEvent("pointercancel", { pointerId: event.pointerId, pointerType: "touch" }));
      letGo(event);
      hasScrolled = true;
    }
    return step !== "";
  }
  if (isRelease(event)) return scrolling.letGo(event);
  return hasScrolled && PRESSES.has(event.type);
}

const PRESSES = new Set(["mousedown", "mouseup", "click", "dblclick"]);

/** Tells where on the page and on its target an event has happened, under all the names there are for it. */
function locate(event, target) {
  const { clientX: x, clientY: y } = event;
  const { left, top } = target.getBoundingClientRect();
  Object.assign(event, { x, y, pageX: x, pageY: y, offsetX: x - left, offsetY: y - top });
}

const KINDS = ["pointer", "mouse"];

/** Moves the mouse from what it was over to something else. */
function hover(target) {
  const [before, after] = [states.hover, new Set(lineage(target))];
  if (after.size === before.size && before.has(target)) return;
  mark("hover", after);
  const tell = (type, element) => element.dispatchEvent(new PageEvent(type, { bubbles: false }));
  for (const element of before) if (!after.has(element)) for (const kind of KINDS) tell(`${kind}leave`, element);
  for (const element of after) if (!before.has(element)) for (const kind of KINDS) tell(`${kind}enter`, element);
}

/** Where an event happens. Nowhere, for a click that began on something that is gone. */
function targetOf({ type, pointerId, clientX, clientY }) {
  const { pointerLockElement: locked } = window.document;
  if (locked) return locked;
  if (isDragging(pointerId)) return dragged.slider;
  if (type !== "click") return touched.get(pointerId) ?? elementAt(clientX, clientY);
  // Whoever presses one thing and lets go over another has clicked on what holds both.
  return lineage(elementAt(clientX, clientY)).find((element) => element.contains(pressed));
}

/** What a browser does by itself, unless the page prevents it. */
const REACTIONS = {
  pointerdown(event, target) {
    const { pointerId, pointerType, button, clientX } = event;
    if (pointerType !== "mouse") touched.set(pointerId, target);
    if (button !== 0) return;
    mark("active", lineage(target));
    if (target.localName !== "input" || target.type !== "range") {
      scrolling.touch(event, target);
      return;
    }
    if (target.disabled) return;
    dragged = { slider: target, by: pointerId };
    if (!isOnThumb(target, clientX)) slideTo(target, clientX);
  },

  pointermove({ pointerId, clientX }) {
    if (isDragging(pointerId)) slideTo(dragged.slider, clientX);
  },

  pointerup: letGo,
  pointercancel: letGo,

  mousedown(_, target) {
    pressed = target;
    const place = lineage(target).find((element) => element.isFocusable);
    if (place) place.focus();
    else window.document.moveFocus(null);
  },

  click(_, target) {
    const label = target.closest("label");
    const named = label?.getAttribute("for");
    const box = named ? window.document.getElementById(named) : (label?.querySelector("input") ?? target);
    if (box?.localName === "input" && box.type === "checkbox" && !box.disabled) toggle(box);
    else if (label && box?.isField) box.focus();
  },

  wheel: scrolling.turnWheel,
};

function toggle(box) {
  box.checked = !box.checked;
  for (const type of ["input", "change"]) send(box, new PageEvent(type));
}

function letGo({ pointerId }) {
  touched.delete(pointerId);
  if (isDragging(pointerId)) {
    send(dragged.slider, new PageEvent("change"));
    dragged = null;
  }
  mark("active", []);
}

function isDragging(pointerId) {
  return dragged !== null && dragged.by === pointerId;
}
