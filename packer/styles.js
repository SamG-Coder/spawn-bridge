// Puts the style sheets of the game together into a single one.

import path from "node:path";

const TYPES = {
  ...{ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" },
  ...{ svg: "image/svg+xml", avif: "image/avif" },
};
const COMMENT = /\/\*[\s\S]*?\*\//g;
const IMPORT = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/g;
/** A picture that is written into the styles may have quotes, brackets and further addresses of its own. */
const ADDRESS = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"'()\s]+))\s*\)/g;
const isElsewhere = (address) => /^(data:|https?:|#)/.test(address);

/**
 * Reads a style sheet and everything it imports. `load(name)` returns the bytes of a file. Pictures are written into
 * the style sheet. Typefaces stay files, whose names are added to `files`.
 */
export function readStyles(name, load, files) {
  return resolveStyles(load(name).toString("utf8"), name, load, files);
}

/** The same for styles that are written into the page. `name` is the file they are in. */
export function resolveStyles(css, name, load, files) {
  const near = (address) => path.posix.join(path.posix.dirname(name), address.replace(/[?#].*$/, ""));
  const imported = [];
  const own = css.replace(COMMENT, "").replace(IMPORT, (_, address, condition) => {
    if (isElsewhere(address)) throw new Error(`${name} imports ${address}: games on Spawn load nothing from elsewhere`);
    const inner = readStyles(near(address), load, files);
    imported.push(condition.trim() ? `@media ${condition.trim()} {\n${inner}\n}` : inner);
    return "";
  });
  const text = own.replace(ADDRESS, (whole, ...found) => {
    const address = found.slice(0, 3).find(Boolean) ?? "";
    if (!address || isElsewhere(address)) return whole;
    const file = near(address);
    const type = TYPES[path.posix.extname(file).slice(1).toLowerCase()];
    if (type) return `url("data:${type};base64,${load(file).toString("base64")}")`;
    files.add(file);
    return `url("${file}")`;
  });
  // Style sheets may only import something before they say anything themselves.
  return [...imported, text].join("\n");
}
