// The animations of the style sheet, in the words of Spawn's boxes.

import { remembering } from "../style/remembered.js";
import { listed, words } from "../style/text.js";
import { isVariable } from "../style/variables.js";
import { stopsOf } from "./easing.js";
import { mix } from "./mix.js";

const DEFAULTS = {
  name: "none",
  duration: "0s",
  "timing-function": "ease",
  delay: "0s",
  "iteration-count": "1",
  direction: "normal",
  "fill-mode": "none",
};
const DIRECTION = /^(normal|reverse|alternate|alternate-reverse)$/;
const FILL = /^(forwards|backwards|both)$/;
const EASING = /^(linear|ease|ease-in|ease-out|ease-in-out|(cubic-bezier|linear|steps)\(.*)$/;

/** Seconds in a time such as `0.3s` or `120ms`. */
export function seconds(time) {
  return time.endsWith("ms") ? parseFloat(time) / 1000 : parseFloat(time);
}

/** Every animation a look asks for, as objects with the fields of `DEFAULTS`. */
export function animationsOf(look) {
  const asked = [...look.values].filter(([property]) => /^animation(-|$)/.test(property));
  return readAnimations(JSON.stringify(asked));
}

const readAnimations = remembering((asked) => {
  let animations = [];
  for (const [property, value] of JSON.parse(asked)) {
    const parts = listed(value);
    if (property === "animation") animations = parts.map(readShorthand);
    else {
      const field = property.slice("animation-".length);
      if (animations.length === 0) animations = parts.map(() => ({ ...DEFAULTS }));
      animations.forEach((animation, index) => (animation[field] = parts[index % parts.length]));
    }
  }
  return animations.filter(({ name }) => name !== "none");
});

function readShorthand(text) {
  const animation = { ...DEFAULTS };
  const times = [];
  for (const word of words(text)) {
    if (/^-?[\d.]+m?s$/.test(word)) times.push(word);
    else if (EASING.test(word)) animation["timing-function"] = word;
    else if (/^(infinite|[\d.]+)$/.test(word)) animation["iteration-count"] = word;
    else if (DIRECTION.test(word)) animation.direction = word;
    else if (FILL.test(word)) animation["fill-mode"] = word;
    else animation.name = word;
  }
  [animation.duration = DEFAULTS.duration, animation.delay = DEFAULTS.delay] = times;
  return animation;
}

/** Whether an animation moves custom properties, which boxes know nothing about: see `played.js`. */
function movesVariables(frames) {
  return frames.some(({ declarations }) => declarations.some(({ property }) => isVariable(property)));
}

/**
 * The style that makes a box play the animations of a look. `framesOf` finds keyframes by name. Lengths in keyframes
 * depend on the element, so every box gets keyframes of its own.
 */
export function animationStyle(look, framesOf) {
  let shorthand = "";
  let keyframes = "";
  for (const animation of animationsOf(look)) {
    const frames = framesOf(animation.name);
    if (!frames || movesVariables(frames)) continue;
    const stops = stopsOf(animation["timing-function"]);
    const played = stops ? alongStops(frames, stops, look) : inWords(frames, look);
    const ease = stops ? "linear" : animation["timing-function"];
    const { name, duration, delay, direction } = animation;
    const rest = `${delay} ${animation["iteration-count"]} ${direction} ${animation["fill-mode"]}`;
    shorthand += `${shorthand && ","}${name} ${duration} ${ease} ${rest}`;
    keyframes += `@keyframes ${name}{${played}}`;
  }
  return shorthand && `animation:${shorthand};${keyframes}`;
}

function inWords(frames, look) {
  return frames.map(({ offset, declarations }) => `${offset * 100}%{${resolved(declarations, look)}}`).join("");
}

function resolved(declarations, look) {
  return declarations.map(({ property, value }) => `${property}:${look.resolve(value)};`).join("");
}

/**
 * Boxes know no `linear(…)`. An animation from one look to the element's own can follow it all the same, with a frame
 * of its own for every stop.
 */
function alongStops([{ declarations }], stops, look) {
  return stops
    .map(([time, way]) => {
      const values = declarations.map(({ property, value }) => {
        const own = look.get(property, property === "opacity" ? "1" : "none");
        return `${property}:${mix(look.resolve(value), own, way)};`;
      });
      return `${time * 100}%{${values.join("")}}`;
    })
    .join("");
}
