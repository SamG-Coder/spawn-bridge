// Fields to write in. Spawn's own text field takes the keys, also from the keyboard of a phone, and the page hears what
// has become of the words.

import { attempt } from "../browser/tasks.js";
import { window } from "../browser/window.js";
import { PageEvent, send } from "../dom/events.js";
import { boxesOf } from "./tree.js";

export const isField = (element) => element.isField === true;

/** What a field shows: its value, or what it asks for as long as it is empty. */
export const fieldText = (element) => element.value || (hasFocus(element) ? "" : element.placeholder);

/** The style that a field adds to its box. */
export function fieldStyle(element) {
  const { parts } = element.appearance;
  const lines = element.type === "textarea" ? "white-space:pre-wrap;" : oneLine(element);
  if (element.value || hasFocus(element)) return lines;
  const pale = parts.get("placeholder");
  return `${lines}color:${pale?.color ?? "#757575"};`;
}

/** The words of a single line stand in the middle of it, however high the field is. */
function oneLine({ appearance: { look } }) {
  const height = look.get("height", "auto");
  const borders = look.get("box-sizing") === "border-box" ? 2 * parseFloat(look.get("border-width", "1px")) : 0;
  const isSaid = height.endsWith("px");
  return `white-space:pre;${isSaid ? `line-height:${parseFloat(height) - borders}px;` : ""}`;
}

const hasFocus = (element) => window.document.activeElement === element;

/** Fields that have a box, and whether Spawn's field had the focus when the page last looked. */
const known = new Map();

export function watchField(element) {
  if (!known.has(element)) known.set(element, false);
}

/** Looks after every field. Called once in each frame. */
export function follow() {
  for (const [element, had] of known) {
    const box = boxesOf(element)?.own;
    const state = box?.thing.textInput;
    if (!box) known.delete(element);
    else if (state) known.set(element, followOne(element, box, state, had));
  }
}

/** Returns whether Spawn's field has the focus. */
function followOne(element, box, state, had) {
  if (state.focused && !had && !hasFocus(element)) attempt(() => element.focus());
  // It had the keys and has lost them: somebody has pressed Escape, or something else.
  if (!state.focused && had && hasFocus(element)) attempt(() => element.blur());
  const wants = hasFocus(element);
  if (wants !== Boolean(state.focused)) state.focused = wants;
  if (wants) take(element, box);
  return wants;
}

/** Hands on what has been typed. */
function take(element, box) {
  const written = box.thing.text ?? "";
  if (written === element.value) return;
  const isLine = element.type !== "textarea";
  const hasEnded = isLine && /[\r\n]/.test(written);
  const text = (isLine ? written.replace(/[\r\n]+/g, "") : written).slice(0, element.maxLength);
  box.heard(written);
  if (text !== element.value) {
    element.value = text;
    attempt(() => send(element, new PageEvent("input", { data: null })));
  }
  if (hasEnded) attempt(() => send(element, new PageEvent("change")));
}
