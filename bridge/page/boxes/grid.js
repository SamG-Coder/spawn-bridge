// Grids with named areas. Spawn's boxes only count lines.

import { remembering } from "../style/remembered.js";
import { words } from "../style/text.js";

/** Reads `"a b" 1fr "c c" auto / 2fr 1fr`: the sizes of rows and columns, and where the names are. */
const readTemplate = remembering((text) => {
  const [down, across] = splitAtSlash(text);
  const areas = [];
  const rows = [];
  for (const word of words(down)) {
    if (word.startsWith('"')) {
      areas.push(words(word.slice(1, -1)));
      rows.push("auto");
    } else if (areas.length > 0) rows[areas.length - 1] = word;
    else rows.push(word);
  }
  return { rows: rows.join(" "), columns: across, areas };
});

function splitAtSlash(text) {
  const slash = text.indexOf("/");
  return [text.slice(0, slash).trim(), text.slice(slash + 1).trim()];
}

/** The style for a `grid-template`. */
export function templateOf(text) {
  const { rows, columns } = readTemplate(text);
  return `grid-template-rows:${rows};grid-template-columns:${columns};`;
}

/** The style for a `grid-area` inside a grid with that template: a name, or the lines it begins at. */
export function lineOf(area, template) {
  if (area.includes("/")) {
    const [row, column] = area.split("/").map((line) => line.trim());
    return `grid-row:${row};grid-column:${column};`;
  }
  const { areas } = template ? readTemplate(template) : { areas: [] };
  const top = areas.findIndex((row) => row.includes(area));
  if (top < 0) return "";
  const bottom = areas.findLastIndex((row) => row.includes(area));
  const left = areas[top].indexOf(area);
  const right = areas[top].lastIndexOf(area);
  return `grid-row:${top + 1} / ${bottom + 2};grid-column:${left + 1} / ${right + 2};`;
}
