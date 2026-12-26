// Everything between two values.

import { compile, quantity } from "../style/values.js";
import { written } from "../style/sums.js";

/** Functions that do nothing at 1 rather than at 0. */
const SCALES = /^scale/;
const SUMS = new Set(["", "calc", "min", "max", "clamp"]);

/** Units stay what they are: how long a `rem` is only matters to whoever draws. */
const AS_WRITTEN = { variables: {}, units: {} };

/** The value on a share of the way from one value to another of the same shape. The share can lie outside 0 and 1. */
export function mix(from, to, share) {
  const [a, b] = [compile(from), compile(to)];
  // "none" does as much as the same functions with arguments that change nothing.
  return mixParts(a[0] === "none" ? b.map(doingNothing) : a, b[0] === "none" ? a.map(doingNothing) : b, share);
}

function mixParts(from, to, share) {
  return from.map((part, index) => mixPart(part, to[index], share)).join("");
}

function mixPart(from, to, share) {
  if (typeof from === "string") return share < 0.5 ? from : to;
  if (from.inside && !SUMS.has(from.name)) return `${from.name}(${mixParts(from.inside, to.inside, share)})`;
  const amount = {};
  const add = (part, weight) => {
    const quantities = quantity(part, AS_WRITTEN);
    for (const unit in quantities) amount[unit] = (amount[unit] ?? 0) + quantities[unit] * weight;
  };
  add(from, 1 - share);
  add(to, share);
  // A zero may be written without a unit.
  if (amount[""] === 0 && Object.keys(amount).length > 1) delete amount[""];
  return written(amount);
}

function doingNothing(part) {
  if (typeof part === "string") return part;
  const value = SCALES.test(part.name) ? 1 : 0;
  const still = ({ unit = "px" }) => ({ value, unit });
  return { ...part, inside: part.inside.map((one) => (typeof one === "string" ? one : still(one))) };
}
