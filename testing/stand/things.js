// The things of the stand-in's world: objects whose properties the game reads and changes.
//
// Spawn's own things do much more. These do what the bridge asks of them, and nothing else.

import { Box } from "./boxes.js";

/** Everything there is, whoever made it. */
export const world = new Set();

/** What the properties of the game are made of, by name: see `properties.js`. */
export const kinds = new Map();

let latest = 0;

/** Fields that make a thing a box, or say how one is. */
const BOXED = ["style", "text", "children"];

export class Thing {
  constructor(fields, { id = null, isOurs = true, isPrivate = false } = {}) {
    latest += 1;
    this.id = id ?? `${Math.random().toString(36).slice(2)}-${latest}`;
    this.isOurs = isOurs;
    this.isPrivate = isPrivate;
    const { at = [0, 0, 0, 0], player = null, ...others } = fields;
    this.player = player;
    this.place = place(at);
    if ("style" in fields) this.box = new Box(this, others);
    for (const [name, value] of Object.entries(others)) {
      if (!BOXED.includes(name)) this[name] = kinds.has(name) ? filled(name, value) : value;
    }
    world.add(this);
  }

  /** Where it is. Boxes tell where the browser has laid them. */
  get at() {
    return this.box?.middle ?? this.place;
  }

  get size() {
    return this.box?.size ?? { x: 0, y: 0, z: 0 };
  }

  /** `size: [0, 0, 0]` lets the style decide, which is all that happens here. */
  set size(_size) {}

  get style() {
    return this.box?.style;
  }

  set style(style) {
    this.box.style = style;
  }

  get text() {
    return this.box?.text;
  }

  set text(text) {
    this.box.text = text;
  }

  set children(things) {
    this.box.children = things;
  }

  get scroll() {
    return this.box?.scroll;
  }

  set scroll(_wanted) {}

  get textInput() {
    return this.box?.field;
  }

  set textInput(_wanted) {}

  /** The names of the properties that the game has made up itself. */
  get properties() {
    return Object.keys(this).filter((name) => kinds.has(name));
  }
}

function place([space, x, y, z]) {
  return { space, x, y, z };
}

/** A property with every field that its schema knows. Those nobody has said anything about begin with nothing. */
function filled(name, value) {
  const { schema } = kinds.get(name);
  if (typeof schema !== "object") return value;
  const fields = Object.entries(schema).map(([field, type]) => [field, value?.[field] ?? nothing(type)]);
  return Object.fromEntries(fields);
}

function nothing(type) {
  if (type.endsWith("[]")) return [];
  if (type === "text") return "";
  if (type === "bool") return false;
  return type === "button" ? { held: false, pressed: false, released: false } : 0;
}

export function remove(thing) {
  world.delete(thing);
  thing.box?.remove();
}

/** Every thing with all of some properties. */
export function having(...names) {
  return [...world].filter((thing) => names.every((name) => thing[name] !== undefined));
}
