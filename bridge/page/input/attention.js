// Whether anybody can see the page.

import { attempt } from "../browser/tasks.js";
import { window } from "../browser/window.js";
import { PageEvent, send } from "../dom/events.js";
import { hear } from "./heard.js";

/** So many frames may still be on their way to a page that has just been hidden. More prove that it can be seen. */
const LATE = 3;

/** How many frames there have been since the page was last hidden or shown. */
let frames = 0;

/** Starts watching. */
export function watchAttention() {
  // Spawn only says that this has changed, not what it is now.
  hear(["visibilitychange"], [], () => show(window.document.hidden));
}

/** A frame has begun, and hidden pages get none. */
export function noticeFrame() {
  frames += 1;
  if (window.document.hidden && frames > LATE) attempt(show, true);
}

function show(isVisible) {
  window.document.hidden = !isVisible;
  frames = 0;
  send(window.document, new PageEvent("visibilitychange"));
}
