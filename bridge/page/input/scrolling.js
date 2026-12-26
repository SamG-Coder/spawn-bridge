// Lists that are longer than their box move with the wheel, and under a finger. Spawn's lists can be moved, but do not
// do so by themselves.

import { scroll, scrollTo } from "../boxes/places.js";

/** Pixels that a finger may stray before it counts as moving the list and not as pressing what is in it. */
const SLACK = 8;
/** Pixels that a wheel means by a line, and by a page. */
const LINE = 40;
const UNITS = [1, LINE, 10 * LINE];

/** The finger that may be moving a list: `{ id, list, from, start, isMoving }`. */
let finger = null;

/** The nearest element around another one, or itself, that has somewhere to go. */
function listAround(element) {
  let at = element;
  while (at && !(scroll(at).end > 0)) at = at.parentElement;
  return at;
}

export function turnWheel({ deltaY, deltaMode }, target) {
  const list = listAround(target);
  if (list) scrollTo(list, scroll(list).y + deltaY * (UNITS[deltaMode] ?? 1));
}

/** A finger has come down on something. */
export function touch({ pointerId: id, pointerType, clientY: from }, target) {
  if (pointerType !== "touch" || finger) return;
  const list = listAround(target);
  if (list) finger = { id, list, from, start: scroll(list).y, isMoving: false };
}

/** The finger moves. Returns "begun" when this makes the list move, "goes on" while it does, and "" otherwise. */
export function pull({ pointerId, clientY }) {
  if (finger?.id !== pointerId) return "";
  const way = finger.from - clientY;
  const wasMoving = finger.isMoving;
  if (!wasMoving && Math.abs(way) < SLACK) return "";
  finger.isMoving = true;
  scrollTo(finger.list, finger.start + way);
  return wasMoving ? "goes on" : "begun";
}

/** The finger is lifted. Returns whether it has moved a list, so that nothing in it was meant to be pressed. */
export function letGo({ pointerId }) {
  if (finger?.id !== pointerId) return false;
  const { isMoving } = finger;
  finger = null;
  return isMoving;
}
