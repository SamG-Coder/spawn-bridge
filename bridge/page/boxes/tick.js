// A box to tick is an `<input type="checkbox">`: Spawn's boxes know none, so the tick is a picture in a plain one.

import { rgbOf } from "../style/colors.js";

/** Lets the tick lie in the middle of it. */
export const TICK = "position:relative;";

export const isTick = (element) => element.localName === "input" && element.type === "checkbox";

/** The tick as `{ name, style }` in a list, which is empty while there is none. */
export function tickParts(element) {
  if (!element.checked) return [];
  const color = `rgb(${rgbOf(element.appearance.look.color).join(",")})`;
  const line = `<path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="${color}" stroke-width="2.2"/>`;
  const size = 'width="64" height="64" viewBox="0 0 16 16"';
  const picture = btoa(`<svg xmlns="http://www.w3.org/2000/svg" ${size}>${line}</svg>`);
  const ground = `background:url("data:image/svg+xml;base64,${picture}") center/contain no-repeat;`;
  return [{ name: "tick", style: `display:block;position:absolute;inset:0;pointer-events:none;${ground}` }];
}
