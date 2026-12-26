// Animations that a script starts with `element.animate()`.

import { attempt } from "../browser/tasks.js";
import { PageEvent } from "../dom/events.js";
import { hyphenated } from "../style/text.js";
import { easing } from "./easing.js";
import { mix } from "./mix.js";
import { put, release, rest, run } from "./moving.js";

/**
 * Starts an animation between two looks, the one at the start and the one at the end. Whatever comes between them is
 * left out. `options` are those of browsers, or just the milliseconds it takes.
 */
export function animate(element, frames, options) {
  const { duration = 0, iterations = 1, easing: name = "linear", fill = "none" } =
    typeof options === "number" ? { duration: options } : (options ?? {});
  const [from, to] = [frames[0], frames.at(-1)];
  const ways = Object.keys(to)
    .filter((key) => key in from && key !== "offset" && key !== "easing")
    .map((key) => ({ property: hyphenated(key), from: String(from[key]), to: String(to[key]) }));
  const stays = fill === "both" || fill === "forwards";
  return new ScriptedAnimation(element, ways, { duration, iterations, ease: easing(name), stays });
}

class ScriptedAnimation {
  /** When it began, on the page's clock. Nothing until its first frame, and nothing while its clock stands still. */
  startTime = null;
  playState = "running";
  playbackRate = 1;
  onfinish = null;
  /** Resolves when it has come to its end by itself. */
  finished;
  #tellFinished;
  #element;
  #ways;
  #timing;

  constructor(element, ways, timing) {
    this.#element = element;
    this.#ways = ways;
    this.#timing = timing;
    this.finished = new Promise((resolve) => (this.#tellFinished = resolve));
    this.#show(0);
    run(this);
  }

  play() {
    this.playState = "running";
    run(this);
  }

  pause() {
    this.playState = "paused";
    this.startTime = null;
    rest(this);
  }

  /** Shows the look at a moment. Only for animations that are paused. */
  set currentTime(milliseconds) {
    this.#show(milliseconds);
  }

  cancel() {
    this.playState = "idle";
    rest(this);
    this.#letGo();
  }

  #letGo() {
    for (const { property } of this.#ways) release(this.#element, property, this);
  }

  /** Goes on to the time of a frame. */
  tick(now) {
    this.startTime ??= now;
    const time = now - this.startTime;
    const { duration, iterations } = this.#timing;
    this.#show(time);
    if (time < duration * iterations) return true;
    this.playState = "finished";
    if (!this.#timing.stays) this.#letGo();
    this.#tellFinished(this);
    if (this.onfinish) attempt(this.onfinish, new PageEvent("finish"));
    return false;
  }

  #show(time) {
    const { duration, iterations, ease } = this.#timing;
    const rounds = duration > 0 ? Math.min(time / duration, iterations) : iterations;
    const share = ease(rounds === iterations ? 1 : rounds % 1);
    for (const { property, from, to } of this.#ways) put(this.#element, property, this, mix(from, to, share));
  }
}
