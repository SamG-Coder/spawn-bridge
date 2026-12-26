// `getComputedStyle()`: what an element looks like, for scripts that ask.

import { hyphenated } from "./text.js";
import { restyle } from "./restyle.js";

/** Properties that a look keeps in fields of its own. */
const FIELDS = {
  color: ({ color }) => color,
  "font-size": ({ fontSize }) => `${fontSize}px`,
  "font-weight": ({ fontWeight }) => String(fontWeight),
  "font-family": ({ fontFamily }) => fontFamily,
};

/** Lengths come in pixels. What nobody has said anything about is empty, where a browser would tell the default. */
export function computed(element) {
  const say = (property) => {
    restyle();
    const look = element.appearance?.look;
    if (!look) return "";
    if (property.startsWith("--")) return look.variables[property] ?? "";
    return element.motion?.get(property) ?? FIELDS[property]?.(look) ?? look.get(property, "");
  };
  return new Proxy({ getPropertyValue: say }, {
    get: (methods, name) => methods[name] ?? (typeof name === "string" ? say(hyphenated(name)) : undefined),
  });
}
