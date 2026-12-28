// Finds every script of the game, beginning with those the page names.

import path from "node:path";
import { adapt } from "./adapt.js";

/**
 * Follows the imports of some modules. `read(name)` returns the text of a file, by its name seen from the folder of the
 * page. `known` has the files behind names such as "three", as the page's import map says. Returns the finished scripts
 * by their names, those of `workers` for themselves, and the other files they load.
 */
export function gather(entries, read, known = {}) {
  const [scripts, workers] = [new Map(), new Map()];
  const files = new Set();
  const waiting = entries.map((name) => [name, false]);
  while (waiting.length > 0) {
    const [name, isBeside] = waiting.pop();
    const own = isBeside ? workers : scripts;
    if (own.has(name)) continue;
    const other = (specifier) => lookUp(specifier, name, known);
    const { text, imports, files: named, workers: begun } = adapt(read(name), name, other, isBeside);
    own.set(name, text);
    for (const specifier of imports) waiting.push([resolve(other(specifier) ?? specifier, name), isBeside]);
    for (const worker of begun) waiting.push([worker, true]);
    for (const file of named) files.add(path.posix.join(path.posix.dirname(name), file));
  }
  return { scripts, workers, files: [...files] };
}

/** The file that an import map has for a name, seen from the script `from`. Null if it has none. */
export function lookUp(specifier, from, known) {
  const folder = Object.keys(known).filter((name) => name.endsWith("/") && specifier.startsWith(name));
  const [name] = specifier in known ? [specifier] : folder.sort((one, other) => other.length - one.length);
  if (name === undefined) return null;
  const file = path.posix.normalize(known[name].replace(/^\//, "") + specifier.slice(name.length));
  const way = path.posix.relative(path.posix.dirname(from), file);
  return way.startsWith(".") ? way : `./${way}`;
}

function resolve(specifier, from) {
  if (!/^\.{0,2}\//.test(specifier)) {
    throw new Error(
      `${from} imports "${specifier}", which is not a file of the game, and the page has no import map with it. ` +
        "Add it there, or bundle the game first (with esbuild, Vite or Rollup, for example) and pack what comes out",
    );
  }
  const name = specifier.startsWith("/")
    ? specifier.slice(1)
    : path.posix.join(path.posix.dirname(from), specifier);
  if (!/\.m?js$/.test(name)) throw new Error(`${from} imports "${specifier}": Spawn only runs .js files`);
  if (name.startsWith("../")) throw new Error(`${from} imports "${specifier}", which lies outside the page's folder`);
  return name;
}
