// A grid whose items share the columns of the grid around it. Boxes cannot do that, so such items lie directly in the
// grid around, beside the box of what holds them.

import { inWholePixels } from "./lengths.js";

const COLUMNS = "grid-template-columns";

/** Whether an element puts its children into the columns of its parent. */
export function isSubgrid(element) {
  return element.appearance?.look?.get(COLUMNS) === "subgrid";
}

/** Where an element lies that is a row of such a grid, or something in one. Nothing for any other element. */
export function subgridStyle(element) {
  if (isSubgrid(element)) return `grid-row:${place(element)};`;
  const row = element.parentElement;
  if (!row || !isSubgrid(row)) return "";
  const { look } = row.appearance;
  // What is in a row lies below the line on top of it.
  const line = inWholePixels(look.get("border-top", "0"));
  const within = `align-self:${look.get("align-items", "stretch")};margin-top:${parseFloat(line)}px;`;
  return `grid-row:${place(row)};grid-column:${place(element)};${within}`;
}

/** Counts from 1, like lines of a grid. */
function place(element) {
  return element.parentElement.children.indexOf(element) + 1;
}
