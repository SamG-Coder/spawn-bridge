// Follows the animations of the style sheet that boxes play: the page wants to know when they start. Those that move
// custom properties are run here.

import { clock } from "../browser/clock.js";
import { PageEvent, send } from "../dom/events.js";
import { named } from "../style/restyle.js";
import { registered } from "../style/variables.js";
import { easing } from "./easing.js";
import { animationsOf, seconds } from "./keyframes.js";
import { mix } from "./mix.js";
import { put, release, run } from "./moving.js";

/** Starts everything a new look asks for that the one before did not. */
export function started(element, before) {
  const { look } = element.appearance;
  const old = before ? animationsOf(before).map(({ name }) => name) : [];
  for (const animation of animationsOf(look)) {
    const frames = named.keyframes(animation.name);
    if (frames && !old.includes(animation.name)) run(new Played(element, animation, frames));
  }
}

class Played {
  #element;
  #look;
  #name;
  #start;
  #length;
  #ease;
  /** The custom properties it moves, with their values at the start. It always ends with the element's own values. */
  #variables;
  #isAnnounced = false;

  constructor(element, animation, [first]) {
    this.#element = element;
    this.#look = element.appearance.look;
    this.#name = animation.name;
    this.#start = clock.now + seconds(animation.delay) * 1000;
    this.#length = seconds(animation.duration) * 1000;
    this.#ease = easing(animation["timing-function"]);
    this.#variables = first.declarations.filter(({ property }) => registered.has(property));
    this.#show(0);
  }

  tick(now) {
    const isGone = !this.#element.appearance;
    const isOver = isGone || now >= this.#start + this.#length;
    if (!isGone && now >= this.#start && !this.#isAnnounced) {
      this.#isAnnounced = true;
      send(this.#element, new PageEvent("animationstart", { animationName: this.#name }));
    }
    if (!isOver && now >= this.#start) this.#show((now - this.#start) / this.#length);
    if (isOver) for (const { property } of this.#variables) release(this.#element, property, this);
    return !isOver;
  }

  #show(share) {
    for (const { property, value } of this.#variables) {
      const { syntax, "initial-value": initial } = registered.get(property);
      const end = this.#element.appearance.variables?.aimOf(property) ?? initial;
      const amount = mix(this.#look.resolve(value), end, this.#ease(share));
      put(this.#element, property, this, syntax.includes("integer") ? String(Math.round(Number(amount))) : amount);
    }
  }
}
