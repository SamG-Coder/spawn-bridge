// `dataset`: the attributes that begin with `data-`, by names in the way scripts write them.

import { hyphenated } from "../style/text.js";

const attribute = (key) => `data-${hyphenated(key)}`;

/** The `dataset` of an element. */
export function dataOf(element) {
  return new Proxy(Object.create(null), {
    get: (_, key) => (typeof key === "string" ? (element.getAttribute(attribute(key)) ?? undefined) : undefined),
    set(_, key, value) {
      element.setAttribute(attribute(key), value);
      return true;
    },
    has: (_, key) => element.hasAttribute(attribute(key)),
    deleteProperty(_, key) {
      element.removeAttribute(attribute(key));
      return true;
    },
  });
}
