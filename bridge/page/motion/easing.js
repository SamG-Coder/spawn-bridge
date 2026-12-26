// How motions gather speed and lose it: from the share of the time that has passed to the share of the way.

import { remembering } from "../style/remembered.js";
import { listed } from "../style/text.js";

const CURVES = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
};

/** The function behind the name or the formula of an easing. */
export const easing = remembering((text) =>
  text.startsWith("linear(") ? alongStops(stopsOf(text)) : curve(...(CURVES[text] ?? numbersIn(text))),
);

function numbersIn(text) {
  return listed(text.slice(text.indexOf("(") + 1, -1)).map(Number);
}

/** The points of `linear(…)` as `[time, way]`, both from 0 to 1. Null for every other easing. */
export function stopsOf(text) {
  if (!text.startsWith("linear(")) return null;
  const stops = listed(text.slice("linear(".length, -1)).map((stop) => {
    const [way, time] = stop.split(/\s+/);
    return [time === undefined ? null : parseFloat(time) / 100, Number(way)];
  });
  stops[0][0] ??= 0;
  stops.at(-1)[0] ??= 1;
  // Those without a time are spread evenly between those that have one.
  for (let index = 1; index < stops.length; index += 1) {
    if (stops[index][0] !== null) continue;
    const next = stops.findIndex(([time], at) => at > index && time !== null);
    const before = stops[index - 1][0];
    stops[index][0] = before + (stops[next][0] - before) / (next - index + 1);
  }
  return stops;
}

function alongStops(stops) {
  return (time) => {
    const next = stops.findIndex(([at]) => at > time);
    if (next < 0) return stops.at(-1)[1];
    const [[from, start], [to, end]] = [stops[Math.max(next - 1, 0)], stops[next]];
    return start + ((end - start) * (time - from)) / (to - from || 1);
  };
}

/** A Bézier curve from (0, 0) to (1, 1) with two control points. */
function curve(x1, y1, x2, y2) {
  const along = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (time) => {
    if (time <= 0 || time >= 1) return Math.min(Math.max(time, 0), 1);
    let [low, high] = [0, 1];
    // The curve never goes back in time, so halving finds the place. 24 rounds are more than a screen can show.
    for (let round = 0; round < 24; round += 1) {
      const middle = (low + high) / 2;
      if (along(x1, x2, middle) < time) low = middle;
      else high = middle;
    }
    return along(y1, y2, (low + high) / 2);
  };
}
