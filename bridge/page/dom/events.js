// Who listens to what, and the way an event takes through the page.

import { clock } from "../browser/clock.js";

/** Something that happened on the page. `details` are the fields its kind has in a browser. */
export class PageEvent {
  bubbles = true;
  cancelable = true;
  defaultPrevented = false;
  target = null;
  currentTarget = null;
  /** How far it still goes: "on", "here" (only to those who listen in the same place), or "nowhere". */
  way = "on";

  constructor(type, details = {}) {
    this.type = type;
    this.timeStamp = clock.present();
    Object.assign(this, details);
  }

  preventDefault() {
    if (this.cancelable) this.defaultPrevented = true;
  }

  stopPropagation() {
    if (this.way === "on") this.way = "here";
  }

  stopImmediatePropagation() {
    this.way = "nowhere";
  }
}

/** What a page makes itself with `new Event("name")`. Unlike what the player causes, it only goes up if told to. */
export class Event extends PageEvent {
  constructor(type, { bubbles = false, cancelable = false, ...details } = {}) {
    super(type, { ...details, bubbles, cancelable });
  }
}

/** An event with something in `detail`. */
export class CustomEvent extends Event {
  constructor(type, { detail = null, ...options } = {}) {
    super(type, { ...options, detail });
  }
}

/** Anything that events can be sent to. */
export class Listening {
  /** By type of event: the listeners in the order they came. Most of the page has none. */
  #listeners = null;

  addEventListener(type, listener, options) {
    if (!listener) return;
    this.#listeners ??= new Map();
    const list = this.#listeners.get(type) ?? [];
    const early = isEarly(options);
    if (list.some((one) => one.listener === listener && one.early === early)) return;
    this.#listeners.set(type, [...list, { listener, early, once: Boolean(options?.once) }]);
    options?.signal?.addEventListener("abort", () => this.removeEventListener(type, listener, options));
  }

  removeEventListener(type, listener, options) {
    const list = this.#listeners?.get(type);
    if (!list) return;
    const early = isEarly(options);
    const left = list.filter((one) => one.listener !== listener || one.early !== early);
    if (left.length > 0) this.#listeners.set(type, left);
    else this.#listeners.delete(type);
  }

  /** Sends an event that a script has made. Returns false when somebody prevented it. */
  dispatchEvent(event) {
    if (event.bubbles) return send(this, event);
    tell(this, event);
    return !event.defaultPrevented;
  }

  /** Tells those who listen on the way down to the target (`early`), or those who wait for the way back up. */
  hear(event, early) {
    event.currentTarget = this;
    if (!early) this[`on${event.type}`]?.call(this, event);
    for (const { listener, early: isOneEarly, once } of this.#listeners?.get(event.type) ?? []) {
      if (event.way === "nowhere") return;
      if (isOneEarly !== early) continue;
      if (once) this.removeEventListener(event.type, listener, early);
      if (typeof listener === "function") listener.call(this, event);
      else listener.handleEvent(event);
    }
  }
}

function isEarly(options) {
  return typeof options === "object" ? Boolean(options?.capture) : Boolean(options);
}

/** Sends an event down through everything around `target`, and back up again. Returns false when it was prevented. */
export function send(target, event) {
  event.target = target;
  const path = [];
  for (let at = target; at; at = at.eventParent) path.push(at);
  for (const place of path.toReversed()) if (event.way === "on") place.hear(event, true);
  for (const place of path) if (event.way === "on") place.hear(event, false);
  return !event.defaultPrevented;
}

/** Sends an event that only concerns `target` and those who listen for it on the way down, such as "focus". */
export function tell(target, event) {
  event.target = target;
  target.hear(event, true);
  if (event.way === "on") target.hear(event, false);
}
