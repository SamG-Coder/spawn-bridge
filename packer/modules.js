// Finds every script of the game, beginning with those the page names.

import path from "node:path";
import { adapt } from "./adapt.js";

/**
 * Follows the imports of some modules. `read(name)` returns the text of a file, by its name seen from the folder of the
 * page. Returns the finished scripts by their names, and the other files they load.
 */
export function gather(entries, read) {
  const scripts = new Map();
  const files = new Set();
  const waiting = [...entries];
  while (waiting.length > 0) {
    const name = waiting.pop();
    if (scripts.has(name)) continue;
    const { text, imports, files: named } = adapt(read(name), name);
    scripts.set(name, text);
    for (const specifier of imports) waiting.push(resolve(specifier, name));
    for (const file of named) files.add(path.posix.join(path.posix.dirname(name), file));
  }
  return { scripts, files: [...files] };
}

function resolve(specifier, from) {
  if (!/^\.{0,2}\//.test(specifier)) {
    throw new Error(
      `${from} imports "${specifier}", which is not a file of the game. Bundle the game first (with esbuild, Vite or ` +
        "Rollup, for example) and pack what comes out",
    );
  }
  const name = specifier.startsWith("/")
    ? specifier.slice(1)
    : path.posix.join(path.posix.dirname(from), specifier);
  if (!/\.m?js$/.test(name)) throw new Error(`${from} imports "${specifier}": Spawn only runs .js files`);
  if (name.startsWith("../")) throw new Error(`${from} imports "${specifier}", which lies outside the page's folder`);
  return name;
}
