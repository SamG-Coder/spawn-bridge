// The mouse and fingers go to whatever lies under them, and do there what they do in every browser: press, give the
// focus, drag sliders and click.

import { window } from "../browser/window.js";
import { PageEvent, send } from "../dom/events.js";
import { lineage, mark, states } from "../dom/states.js";
import * as scrolling from "./scrolling.js";
import { isOnThumb, slideTo } from "./slider.js";
import { elementAt } from "./under.js";

/** By finger: what it touched first. Until it is lifted, everything it does happens there. */
const touched = new Map();
/** What was under the mouse when it was pressed. */
let pressed = null;
/** The slider that is being dragged, and by whom. */
let dragged = null;

/** Whether the last finger has moved a list. What browsers say of the mouse after that was not meant. */
let hasScrolled = false;

/** Something happened to the mouse or to a finger. */
export function point(event) {
  if (isScrolling(event)) return;
  const target = targetOf(event);
  if (!target) return;
  if (event.type === "pointermove" && event.pointerType === "mouse") hover(target);
  // What is switched off hears nothing of being pressed, and neither does what is in it.
  if (PRESSES.has(event.type) && lineage(target).some((element) => element.disabled)) return;
  locate(event, target);
  const allowed = send(target, event);
  // A finger has left even when the game calls preventDefault. The next one can have the same id.
  if (allowed || isRelease(event)) REACTIONS[event.type]?.(event, target);
}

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
