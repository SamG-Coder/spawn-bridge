// What the player does. Spawn hands on the browser's own events, with the time at which each of them happened. The page
// hears of them at once: filling the display, inviting friends and starting the sound are only allowed as long as a
// press is being handled.

import { during } from "../browser/clock.js";
import { attempt, finish } from "../browser/tasks.js";
import { window } from "../browser/window.js";
import { PageEvent, send } from "../dom/events.js";
import { point } from "./pointer.js";

/** What is worth knowing about a key, and about a mouse or a finger. */
const HELD = ["ctrlKey", "metaKey", "altKey", "shiftKey"];
const KEY = ["code", "key", "repeat", ...HELD];
const POINTER = [
  ...["pointerId", "pointerType", "isPrimary", "pressure", "button", "buttons", "detail"],
  ...["clientX", "clientY", "movementX", "movementY", ...HELD],
];
const WHEEL = [...POINTER, "deltaX", "deltaY", "deltaZ", "deltaMode"];

/** Starts listening. */
export function listenToPlayer() {
  // Keys go to whatever has the focus.
  hear(["keydown", "keyup"], KEY, press);
  hear(["pointerdown", "pointermove", "pointerup", "pointercancel"], POINTER, point);
  hear(["mousedown", "mousemove", "mouseup", "click", "dblclick", "contextmenu"], POINTER, point);
  hear(["wheel"], WHEEL, point);
  hear(["pointerlockchange"], [], (event) => send(window.document, event));
  hear(["blur", "focus"], [], (event) => send(window, event));
}

/** What presses a button that has the focus: Enter at once, and the space bar when it is let go. */
const PRESSING = { keydown: "Enter", keyup: "Space" };

function press(event) {
  const target = window.document.activeElement;
  const isMeant = send(target, event) && event.code === PRESSING[event.type] && !event.repeat;
  if (isMeant && target.localName === "button") target.click();
}

/** Calls `react` for every event of these kinds, with an event of the page that has the same `fields`. */
export function hear(kinds, fields, react) {
  for (const kind of kinds) {
    addEventListener(kind, (event) => {
      const details = Object.fromEntries(fields.map((field) => [field, event[field]]));
      const told = new PageEvent(kind, details);
      during(event.timeStamp, () => {
        attempt(react, told);
        finish();
      });
      if (told.defaultPrevented) event.preventDefault?.();
    });
  }
}
