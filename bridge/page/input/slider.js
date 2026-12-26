// Dragging a slider: its thumb jumps to where the track is pressed, and then follows the pointer.

import { thumbWidth } from "../boxes/slider.js";
import { PageEvent, send } from "../dom/events.js";

/** Whether a place on the screen, given by its `x`, is on the thumb already. */
export function isOnThumb(slider, x) {
  const { left, room, half } = trackOf(slider);
  const { min, max, valueAsNumber: value } = slider;
  return Math.abs(left + ((value - min) / (max - min)) * room - x) <= half;
}

/** Brings the middle of the thumb as close to a place on the screen as it goes. */
export function slideTo(slider, x) {
  const { left, room } = trackOf(slider);
  const { min, max, value: before } = slider;
  const share = Math.min(Math.max((x - left) / room, 0), 1);
  slider.value = min + share * (max - min);
  if (slider.value !== before) send(slider, new PageEvent("input"));
}

/** Where the middle of the thumb can be: from `left` on, for `room` pixels. */
function trackOf(slider) {
  const { left, width } = slider.getBoundingClientRect();
  const half = thumbWidth(slider) / 2;
  return { left: left + half, room: width - 2 * half, half };
}
