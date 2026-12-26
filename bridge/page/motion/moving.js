// Motions that the page runs itself, frame by frame. Everything it can leave to Spawn's boxes it does.

import { clock } from "../browser/clock.js";
import { mark, LOOK, news } from "../style/restyle.js";
import { isVariable } from "../style/variables.js";

/** Motions that go on by themselves. Each has `tick(now)`, which returns whether it wants to be called again. */
const running = new Set();

/** From the next frame on `motion.tick(now)` is called in every frame. */
export function run(motion) {
  running.add(motion);
}

export function rest(motion) {
  running.delete(motion);
}

/** Moves everything on to the time of a new frame. */
export function advance() {
  for (const motion of running) if (!motion.tick(clock.now)) running.delete(motion);
}

/** By element and property: the motions that want to set it, the latest last. */
const claims = new WeakMap();

/** Sets a property of an element for as long as nobody who came later does the same. */
export function put(element, property, owner, value) {
  let properties = claims.get(element);
  if (!properties) claims.set(element, (properties = new Map()));
  const owners = properties.get(property) ?? new Map();
  properties.set(property, owners);
  owners.set(owner, value);
  show(element, property, owners);
}

/** Gives a property back to those who came earlier, or to the style sheet. */
export function release(element, property, owner) {
  const owners = claims.get(element)?.get(property);
  if (owners?.delete(owner)) show(element, property, owners);
}

function show(element, property, owners) {
  const value = [...owners.values()].at(-1);
  element.motion ??= new Map();
  if (element.motion.get(property) === value) return;
  if (value === undefined) element.motion.delete(property);
  else element.motion.set(property, value);
  if (isVariable(property)) mark(element, LOOK);
  else news.motions.add(element);
}
