// Custom properties: `--like-this`. They reach everything inside the element that sets them.

import { asksFor, compile, quantity, substitute } from "./values.js";

/** The custom properties the style sheet has declared with `@property`, by name. */
export const registered = new Map();

/** Whether a property is a custom one. */
export const isVariable = (property) => property.startsWith("--");

/** The custom properties set on one element, on top of those from around it. */
export class Variables {
  /**
   * Values by name. What the parent has shines through, so the object must stay the same for as long as the element
   * keeps its place: everything inside builds on it.
   */
  values;
  /** Names of the variables these depend on. */
  asks = new Set();
  /** What the style sheet wants the registered ones to be, which they may still be on their way to. */
  #aims = new Map();
  #own = new Set();

  constructor(around) {
    this.values = Object.create(around);
  }

  /** Whether these are built on the variables an element has around it. */
  isWithin(around) {
    return Object.getPrototypeOf(this.values) === around;
  }

  /** What the style sheet wants a registered one to be, whatever it is at the moment. */
  aimOf(name) {
    return this.#aims.get(name);
  }

  /**
   * Works out all of them anew from the declarations of an element, and returns the names of those that changed.
   * `units` are what lengths come to. `aim(name, from, to)` is called for registered ones that are to be something else
   * than before, and `motion` are properties that are on their way (see `Element.motion`).
   */
  update(declared, units, aim, motion) {
    const before = Object.assign({}, this.values);
    const names = [...declared.keys()].filter(isVariable);
    for (const name of this.#own) if (!declared.has(name)) delete this.values[name];
    this.#settle(names, declared, units);
    for (const name of names) {
      if (!registered.has(name)) continue;
      const wanted = this.values[name];
      const isOther = this.#aims.has(name) && this.#aims.get(name) !== wanted;
      this.#aims.set(name, wanted);
      if (isOther) aim(name, before[name], wanted);
      this.values[name] = motion()?.get(name) ?? wanted;
    }
    const changed = new Set([...names, ...this.#own].filter((name) => before[name] !== this.values[name]));
    this.#own = new Set(names);
    return changed;
  }

  /** Puts variables into variables. They may be written in any order, so one that asks for another waits for it. */
  #settle(names, declared, units) {
    const open = new Set(names);
    this.asks.clear();
    const settle = (name) => {
      open.delete(name);
      const parts = compile(declared.get(name));
      for (const other of asksFor(parts)) {
        this.asks.add(other);
        if (open.has(other)) settle(other);
      }
      this.values[name] = this.#worth(name, substitute(parts, this.values), units);
    };
    for (const name of names) if (open.has(name)) settle(name);
  }

  /** Those that are registered as lengths are pixels from here on, and numbers are worked out. */
  #worth(name, text, units) {
    if (text === null) return undefined;
    if (!registered.has(name)) return text;
    const amount = quantity({ name: "calc", inside: compile(text) }, { variables: this.values, units });
    return amount === null ? undefined : `${Object.values(amount)[0] ?? 0}${"px" in amount ? "px" : ""}`;
  }
}

/** Those registered not to reach what is inside, at their initial value: only if they are set around the element. */
export function resets(declared, around) {
  const reset = [];
  for (const [name, { inherits, "initial-value": initial }] of registered) {
    const isSet = (around[name] ?? initial) !== initial;
    if (isSet && inherits === "false" && !declared.has(name)) reset.push([name, initial]);
  }
  return reset;
}
