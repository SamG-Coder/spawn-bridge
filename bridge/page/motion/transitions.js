// Transitions of the style sheet. Boxes do most of them by themselves.

import { clock } from "../browser/clock.js";
import { remembering } from "../style/remembered.js";
import { listed, words } from "../style/text.js";
import { isVariable } from "../style/variables.js";
import { easing, stopsOf } from "./easing.js";
import { fadesAsOne } from "./fading.js";
import { seconds } from "./keyframes.js";
import { mix } from "./mix.js";
import { put, release, run } from "./moving.js";

/** Every transition a look or a set of declarations asks for: `{ property, duration, delay, ease }`, in seconds. */
function transitionsOf(values) {
  const asked = ["transition", "transition-duration", "transition-delay"].map((name) => values.get(name));
  return readTransitions(JSON.stringify(asked));
}

const readTransitions = remembering((asked) => {
  const [shorthand, duration, delay] = JSON.parse(asked);
  const transitions = shorthand && shorthand !== "none" ? listed(shorthand).map(readShorthand) : [];
  for (const one of transitions) {
    if (duration) one.duration = seconds(duration);
    if (delay) one.delay = seconds(delay);
  }
  return transitions;
});

function readShorthand(text) {
  const [property, ...others] = words(text);
  const [duration = "0s", delay = "0s"] = others.filter((word) => /^-?[\d.]+m?s$/.test(word));
  const ease = others.find((word) => /^[a-z]/.test(word)) ?? "ease";
  return { property, duration: seconds(duration), delay: seconds(delay), ease };
}

/** Whether the boxes of an element with this look can do a transition by themselves. */
function isLeftToBoxes({ property, ease }, look) {
  if (property === "opacity" && fadesAsOne(look)) return false;
  return !isVariable(property) && stopsOf(ease) === null;
}

/** The style that makes a box do the transitions of a look. */
export function transitionStyle(look) {
  const left = transitionsOf(look.values).filter((timing) => isLeftToBoxes(timing, look));
  if (left.length === 0) return "";
  // Something that waits and then changes at once is something that changes at the end of its time.
  const written = left.map(({ property, duration, delay, ease }) =>
    duration === 0 ? `${property} ${delay}s step-end` : `${property} ${duration}s ${ease} ${delay}s`,
  );
  return `transition:${written.join(",")};`;
}

/** A property on its way from one value to another. */
class Transition {
  #element;
  #property;
  #from;
  #to;
  #timing;
  #start = clock.now;

  constructor(element, property, from, to, timing) {
    this.#element = element;
    this.#property = property;
    this.#from = from;
    this.#to = to;
    this.#timing = { ...timing, ease: easing(timing.ease) };
    under(element).get(property)?.end();
    under(element).set(property, this);
    put(element, property, this, from);
    run(this);
  }

  tick(now) {
    if (under(this.#element).get(this.#property) !== this) return false;
    const { duration, delay, ease } = this.#timing;
    const share = ((now - this.#start) / 1000 - delay) / duration;
    if (share >= 1 || !this.#element.appearance) {
      this.end();
      return false;
    }
    put(this.#element, this.#property, this, mix(this.#from, this.#to, ease(Math.max(share, 0))));
    return true;
  }

  end() {
    under(this.#element).delete(this.#property);
    release(this.#element, this.#property, this);
  }
}

/** The transitions an element is in the middle of, by property. */
const underway = new WeakMap();

function under(element) {
  if (!underway.has(element)) underway.set(element, new Map());
  return underway.get(element);
}

/** Starts the transition of a registered custom property that is to be something else. */
export function aimed(element, property, from, to, declared) {
  const { look } = element.appearance;
  if (!look) return;
  const values = new Map([...declared].filter(([name]) => name.startsWith("transition")));
  for (const [name, value] of values) values.set(name, look.resolve(value) ?? "none");
  const timing = transitionsOf(values).find((one) => one.property === property);
  if (timing?.duration > 0) new Transition(element, property, from, to, timing);
}

/** What a property is where nothing is said about it. */
const UNSAID = { opacity: "1" };

/** Starts the transitions that boxes cannot do. */
export function followed(element, before) {
  if (!before) return;
  const { look } = element.appearance;
  for (const timing of transitionsOf(look.values)) {
    const { property } = timing;
    if (isLeftToBoxes(timing, look) || isVariable(property)) continue;
    const [from, to] = [before, look].map((one) => one.get(property, UNSAID[property] ?? "none"));
    if (from !== to) new Transition(element, property, element.motion?.get(property) ?? from, to, timing);
  }
}
