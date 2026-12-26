// Drawings: `<svg>` in the page becomes a picture in a box, with everything the style sheet says about its parts.

import { inherited } from "../style/look.js";
import { remembering } from "../style/remembered.js";
import { rounded } from "../style/text.js";
import { isMoving, strokesOf } from "./strokes.js";

/** Parts of drawings that leave paint. */
const PAINTED = ["path", "circle", "rect", "ellipse", "line", "polyline", "polygon", "text", "tspan", "image", "use"];
/** Parts that only hold others, or say how they are painted. */
const SILENT = [
  ...["svg", "g", "defs", "symbol", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern"],
  ...["filter", "textPath", "desc"],
];
const PARTS = new Set([...PAINTED, ...SILENT]);

/** Properties of paint that reach a drawing from everything around it. */
const INHERITED = [
  ...["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset"],
  ...["stroke-opacity", "stroke-miterlimit", "fill-opacity", "fill-rule", "paint-order", "text-anchor"],
  ...["font-style", "letter-spacing"],
];

/** Properties that change how a part of a drawing is painted. */
const PAINT = new Set([
  ...INHERITED,
  ...["opacity", "transform", "transform-origin", "vector-effect", "stop-color", "stop-opacity"],
]);

/** What the box around a drawing takes care of, rather than the drawing itself. */
const OUTSIDE = new Set(["opacity", "transform", "transform-origin"]);

/** Where a drawing lies in a box of another shape, and how large it is there, by its `preserveAspectRatio`. */
const FITS = { "xMidYMid meet": "center/contain", "xMidYMin slice": "top/cover", none: "center/100% 100%" };

/** Browsers count the size of a picture in whole pixels, so pictures are said to be this many times as large. */
const SHARPNESS = 100;

/** How far a drawing can reach over its edges, as a share of its size, where the style sheet lets it. */
const MARGIN = 0.25;

export function isDrawing(element) {
  return PARTS.has(element.localName);
}

/** The whole drawing that a part belongs to. */
export function drawingOf(part) {
  let drawing = part;
  while (isDrawing(drawing.parentElement)) drawing = drawing.parentElement;
  return drawing;
}

const reachesOver = (svg) => svg.appearance.look.get("overflow") === "visible";

/** How large browsers make a drawing that does not say it. */
const UNSAID = { width: 300, height: 150 };

/** A side of a drawing in pixels, as its attribute has it. */
const sideOf = (svg, side) => parseFloat(svg.getAttribute(side)) || null;

/** The part of the plane that a drawing shows, as `[left, top, width, height]`. */
function viewBox(svg) {
  const said = svg.getAttribute("viewBox");
  if (said) return said.trim().split(/[\s,]+/).map(Number);
  return [0, 0, sideOf(svg, "width") ?? UNSAID.width, sideOf(svg, "height") ?? UNSAID.height];
}

/** The style that a drawing adds to its own box. */
export function drawingStyle(svg) {
  const { look } = svg.appearance;
  const [left, top, width, height] = viewBox(svg);
  // Where only one side is given, the other follows from the drawing. A picture ends at the edge of its box anyway, and
  // grids leave no room for boxes that are told to hide the rest.
  let shape = `aspect-ratio:${width}/${height};overflow:visible;`;
  // One whose size is a share of what is around it asks for no room of its own.
  for (const side of ["width", "height"]) {
    if (look.get(side)?.includes("%")) shape += `min-${side}:0;`;
    if (!look.get(side) && sideOf(svg, side)) shape += `${side}:${sideOf(svg, side)}px;`;
  }
  if (look.get("display", "inline") === "inline") shape += "display:inline-block;";
  if (isPlain(svg)) return `${shape}${picture(svg, [left, top, width, height], partsIn(svg))}`;
  return look.get("position") ? shape : `${shape}position:relative;`;
}

/** Whether a drawing is one picture that ends where its box does, so that no other box is needed. */
const isPlain = (svg) => !reachesOver(svg) && !partsIn(svg).some((part) => isMoving(part, svg));

/** Everything in a drawing that leaves paint, from the back to the front. */
const partsIn = (svg) => [...svg.descendants()].filter(({ localName }) => PAINTED.includes(localName));

/** The boxes that a drawing needs besides its own as `{ name, style }`, from the back to the front. */
export function drawingParts(svg) {
  if (isPlain(svg)) return [];
  const [left, top, width, height] = viewBox(svg);
  const margin = reachesOver(svg) ? MARGIN : 0;
  const [across, down] = [width * margin, height * margin];
  const frame = [left - across, top - down, width + 2 * across, height + 2 * down];
  const place = `display:block;position:absolute;inset:${-margin * 100}%;`;
  const scale = parseFloat(svg.appearance.look.get("width")) / width;
  const parts = partsIn(svg);
  return layersOf(svg, parts).flatMap(({ still, stroke }, index) => {
    if (still) return { name: `picture.${index}`, style: place + picture(svg, frame, still) };
    return strokesOf(stroke, `stroke.${index}`, { left, top, scale, below: parts.slice(0, parts.indexOf(stroke)) });
  });
}

/** What a drawing is painted with: a `stroke` for each path that moves, and what is `still` between two of those. */
function layersOf(svg, parts) {
  const layers = [];
  for (const part of parts) {
    if (isMoving(part, svg)) layers.push({ stroke: part });
    else if (layers.at(-1)?.still) layers.at(-1).still.push(part);
    else layers.push({ still: [part] });
  }
  return layers;
}

const ESCAPED = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (text) => text.replace(/[&<>"]/g, (letter) => ESCAPED[letter]);

/** `btoa` only knows letters that fit into a byte. */
const inBytes = (text) => String.fromCharCode(...new TextEncoder().encode(text));

const addressOf = remembering((picture) => `data:image/svg+xml;base64,${btoa(inBytes(picture))}`);

/** The style that shows some of the parts of a drawing, in a frame on the plane they lie on. */
function picture(svg, frame, parts) {
  const [left, top, width, height] = frame.map(rounded);
  const size = `width="${width}" height="${height}"`;
  const natural = `width="${rounded(width * SHARPNESS)}" height="${rounded(height * SHARPNESS)}"`;
  // The ground of a drawing is part of its picture. Boxes would let the two fade one by one instead of together.
  const ground = svg.appearance.look.get("background");
  const isPlainGround = ground && !/url|gradient|none/.test(ground);
  const paper = isPlainGround ? `<rect x="${left}" y="${top}" ${size} style="fill:${ground};stroke:none;"/>` : "";
  const viewBox = `viewBox="${left} ${top} ${width} ${height}"`;
  const text = written(svg, parts, `xmlns="http://www.w3.org/2000/svg" ${viewBox} ${natural}`, paper);
  const fit = FITS[svg.getAttribute("preserveAspectRatio") ?? "xMidYMid meet"];
  return `background:url("${addressOf(text)}") ${fit} no-repeat;`;
}

/** Attributes that only mean something to the page. */
const FOR_THE_PAGE = /^(class|style|role|viewBox|xmlns|preserveAspectRatio|(aria|data)-.*)$/;

/**
 * A group and those of the `parts` that are in it, the way a file has them: with `extra` attributes, and something
 * `behind` it all.
 */
function written(part, parts, extra = "", behind = "") {
  if (!part.appearance || part.appearance.look.get("display") === "none") return "";
  const name = part.localName;
  if (PAINTED.includes(name) && !parts.includes(part) && !part.closest("defs, symbol")) return "";
  let text = `<${name} ${extra}`;
  for (const { name: key, value } of part.attributes) {
    // The picture has a size of its own.
    const isSaid = name === "svg" && (key === "width" || key === "height");
    if (!isSaid && !FOR_THE_PAGE.test(key)) text += ` ${key}="${escape(value)}"`;
  }
  text += ` style="${escape(paintOf(part))}">${behind}`;
  for (const child of part.childNodes) text += child.isElement ? written(child, parts) : escape(child.nodeValue);
  return `${text}</${name}>`;
}

function paintOf(part) {
  const { look } = part.appearance;
  const isOutermost = !isDrawing(part.parentElement);
  let style = `color:${look.color};${isOutermost ? paintAround(part) : ""}`;
  if (part.localName === "text" || part.localName === "tspan") {
    style += `font-family:${look.fontFamily};font-size:${rounded(look.fontSize)}px;font-weight:${look.fontWeight};`;
  }
  const add = (value, property) => {
    if (PAINT.has(property) && !(isOutermost && OUTSIDE.has(property))) style += `${property}:${value};`;
  };
  look.values.forEach(add);
  part.motion?.forEach(add);
  return style;
}

/** What a drawing inherits from the elements around it. The nearest one that says something counts. */
function paintAround(svg) {
  let style = "";
  for (const property of INHERITED) {
    const value = inherited(svg.parentElement, property);
    if (value) style += `${property}:${value};`;
  }
  return style;
}
