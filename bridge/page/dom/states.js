// Which elements the player is pressing, pointing at or focused on.

import { changes } from "./changes.js";

/** What `:active`, `:focus` and `:hover` ask for. */
export const states = { active: new Set(), focus: new Set(), hover: new Set() };

/** From now on exactly these elements are in a state. */
export function mark(name, elements) {
  const before = states[name];
  const after = new Set(elements);
  states[name] = after;
  for (const element of before) if (!after.has(element)) changes.state(element, name);
  for (const element of after) if (!before.has(element)) changes.state(element, name);
}

/** An element and everything around it: whoever presses something also presses what holds it. */
export function lineage(element) {
  const line = [];
  for (let at = element; at; at = at.parentElement) line.push(at);
  return line;
}
