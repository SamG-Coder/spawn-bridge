// A slider is an `<input type="range">`: a track with a thumb on it.

import { styleOf } from "./dialect.js";

const TRACK_AND_THUMB = ["-webkit-slider-runnable-track", "-webkit-slider-thumb"];

/** Lets the parts of a slider lie anywhere in it. */
export const SLIDER = "position:relative;";

export const isSlider = (element) => element.localName === "input" && element.type === "range";

/** How wide the thumb is, in CSS pixels. */
export function thumbWidth(element) {
  return parseFloat(partOf(element, "-webkit-slider-thumb").get("width"));
}

/** The look of the track or the thumb. The page's own style sheet makes sure that there always is one. */
const partOf = (element, name) => element.appearance.parts.get(name);

/** The parts of a slider as `{ name, style }`, from the back to the front. */
export function sliderParts(element) {
  const { look } = element.appearance;
  const [track, thumb] = TRACK_AND_THUMB.map((name) => partOf(element, name));
  const { min, max, valueAsNumber: value } = element;
  const share = (value - min) / (max - min || 1);
  const place = (part) =>
    `display:block;box-sizing:border-box;position:absolute;top:calc(50% - ${parseFloat(part.get("height")) / 2}px);`;
  // The thumb never sticks out at the ends.
  const left = `left:calc(${share * 100}% - ${share * thumbWidth(element)}px);`;
  return [
    { name: "track", style: `${styleOf(track, look)}${place(track)}left:0;right:0;` },
    { name: "thumb", style: `${styleOf(thumb, look)}${place(thumb)}margin-top:0;${left}` },
  ];
}
