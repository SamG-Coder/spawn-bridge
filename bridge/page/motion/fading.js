// Elements that fade as one, the way a browser does it.
//
// Spawn fades every box by itself, so that what lies below shines through what lies above. Where that would be seen,
// the style sheet says `fade: whole`. The boxes of such an element stay as they are, and a veil over them makes them
// look faded: see `boxes/veil.js`.

/** Whether an element with this look fades as one. */
export const fadesAsOne = (look) => look.get("fade") === "whole";

/** How much is to be seen of an element at the moment, from 0 to 1. */
export function opacityOf({ appearance, motion }) {
  return Number(motion?.get("opacity") ?? appearance.look.get("opacity", "1"));
}
