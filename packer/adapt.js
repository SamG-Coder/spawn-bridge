// Fits a script of the game into Spawn, where there is no page and no window: whatever it takes from one comes from
// `bridge/page/names.js` instead. Nothing else about the script changes.

import path from "node:path";
import { declaredIn } from "./declared.js";
import { scan, textOf } from "./scan.js";
import { inOnePiece, waits } from "./waiting.js";

/** Everything that `bridge/page/names.js` has to offer. A test compares the two. */
export const NAMES = new Set([
  ...["window", "self", "globalThis", "document", "navigator", "location", "localStorage", "sessionStorage"],
  ...["performance", "console", "fetch", "Request", "Response", "Blob", "URLSearchParams", "DOMException"],
  ...["requestAnimationFrame", "cancelAnimationFrame", "queueMicrotask", "setTimeout", "setInterval"],
  ...["innerWidth", "innerHeight", "devicePixelRatio"],
  ...["addEventListener", "removeEventListener", "dispatchEvent", "matchMedia", "getComputedStyle"],
  ...["createImageBitmap", "Image", "Audio", "AudioContext", "Event", "CustomEvent", "Gamepad", "Window"],
  ...["Node", "Element", "HTMLElement", "HTMLCanvasElement", "HTMLImageElement", "HTMLInputElement"],
  ...["HTMLAudioElement", "CanvasRenderingContext2D"],
]);

/** The folder of the page, in addresses that a script works out by itself. The bridge's `fetch` knows it. */
export const ORIGIN = "https://game.invalid/";

/** The folder of scripts that run in workers. They are other ones than those of the page, even if both use a file. */
export const WORKERS = "workers/";

/** WebAssembly that arrives as a stream needs a real answer of the browser. Every loader can also do without. */
const STREAMING = /typeof WebAssembly\.instantiateStreaming\s*===?\s*(["'])function\1/g;

/**
 * Returns the script the way Spawn can run it, and what else it needs: `imports` are the modules it asks for, and
 * `files` those it names with `new URL("…", import.meta.url)`, both as it writes them. `workers` are the scripts that
 * it begins as workers, by their names seen from the folder of the page.
 *
 * `name` is where the script lies, seen from the folder of the page. `lookUp(specifier)` returns what to import instead
 * of a name such as "three", or null. With `isBeside` the script runs in a worker, where nothing stands in for the
 * browser.
 */
export function adapt(source, name, lookUp = () => null, isBeside = false) {
  const code = source.replace(STREAMING, "false");
  const tokens = scan(code);
  const [declared, used] = [declaredIn(tokens), new Set()];
  const [imports, files, workers, changes] = [[], [], [], []];
  let end = 0;

  tokens.forEach((token, index) => {
    if (token.start < end) return;
    const [before, after] = [tokens[index - 1], tokens[index + 1]];
    const worker = declared.has("Worker") ? null : workerAt(tokens, index, name);
    if (worker) {
      workers.push(worker.name);
      changes.push({ ...worker.place, text: JSON.stringify(`${WORKERS}${worker.name}`) });
      end = worker.place.end;
      return;
    }
    if (token.kind === "string" && isSpecifier(tokens, index)) {
      const specifier = textOf(token);
      const other = lookUp(specifier);
      imports.push(specifier);
      if (other) changes.push({ start: token.start, end: token.end, text: JSON.stringify(other) });
    }
    if (token.kind !== "name" || before?.text === "." || before?.text === "?.") return;
    if (token.text === "import" && after?.text === "." && tokens[index + 2]?.text === "meta") {
      readMeta(tokens, index, { name, files, changes });
    } else if (isBeside) {
      // Workers have the real thing, as far as there is any.
    } else if (token.text === "Math" && after?.text === "." && tokens[index + 2]?.text === "random") {
      if (declared.has("Math")) return;
      used.add("chance");
      changes.push({ start: token.start, end: tokens[index + 2].end, text: "chance" });
    } else if (token.text === "webkitAudioContext") {
      used.add("AudioContext");
      changes.push({ start: token.start, end: token.end, text: "AudioContext" });
    } else if (NAMES.has(token.text) && !declared.has(token.text) && !isKey(before, after)) {
      used.add(token.text);
    }
  });

  const changed = applied(code, changes);
  const text = waits(tokens) ? inOnePiece(changed, scan(changed), name) : changed;
  const others = { imports, files, workers };
  if (used.size === 0) return { text, ...others };
  const up = path.posix.relative(path.posix.dirname(`game/${name}`), "bridge/page/names.js");
  return { text: `import { ${[...used].sort().join(", ")} } from "${up}";\n${text}`, ...others };
}

/**
 * The script that `new Worker("…", { type: "module" })` begins at this place, if there is one, or the same with
 * `new URL("…", import.meta.url)`. Spawn's server finds it by reading the call, so its whole name has to stand there.
 */
function workerAt(tokens, index, from) {
  const texts = (first, count) => tokens.slice(index + first, index + first + count).map(({ text }) => text).join(" ");
  if (texts(0, 1) !== "Worker" || texts(-1, 1) !== "new" || texts(1, 1) !== "(") return null;
  const isSeenFromHere = texts(2, 3) === "new URL (" && texts(6, 7) === ", import . meta . url )";
  const [string, last] = isSeenFromHere ? [tokens[index + 5], index + 12] : [tokens[index + 2], index + 2];
  const isModule = /^, \{ type : ["']module["'] \}/.test(texts(last + 1 - index, 6));
  if (string?.kind !== "string" || !isModule) return null;
  const name = path.posix.join(isSeenFromHere ? path.posix.dirname(from) : ".", textOf(string));
  return { name, place: { start: tokens[index + 2].start, end: tokens[last].end } };
}

/** Whether a string says which module to import. */
function isSpecifier(tokens, index) {
  const [first, second] = [tokens[index - 1], tokens[index - 2]];
  if (first?.text === "import") return true;
  if (first?.text === "(") return second?.text === "import" && tokens[index - 3]?.text !== ".";
  if (first?.text !== "from") return false;
  // `from` is no keyword: in `import … from` and `export … from` a bracket, a star or a name is before it.
  return second?.text === "}" || second?.text === "*" || second?.kind === "name";
}

/** `{ window: 1 }` only names a field. `a ? window : b` means the window. */
const isKey = (before, after) => after?.text === ":" && (before?.text === "{" || before?.text === ",");

/** Puts the address of the script in place of `import.meta.url`, and remembers which file it asks for with it. */
function readMeta(tokens, index, { name, files, changes }) {
  const url = tokens[index + 4];
  if (url?.text !== "url") throw new Error(`${name}: only import.meta.url means something on Spawn`);
  changes.push({ start: tokens[index].start, end: url.end, text: JSON.stringify(ORIGIN + name) });
  const [string, comma] = [tokens[index - 2], tokens[index - 1]];
  if (comma?.text === "," && string?.kind === "string" && tokens[index - 4]?.text === "URL") files.push(textOf(string));
}

function applied(code, changes) {
  let [text, at] = ["", 0];
  for (const change of changes) {
    text += code.slice(at, change.start) + change.text;
    at = change.end;
  }
  return text + code.slice(at);
}
