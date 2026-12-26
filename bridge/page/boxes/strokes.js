// Lines that move. A picture takes a few frames to arrive, and one that changes all the time never does. So where
// something in a drawing moves, its paths are laid out of boxes: rings that are cut down to arcs, bars, and discs for
// the round ends.

import { transitionStyle } from "../motion/transitions.js";
import { inherited } from "../style/look.js";
import { rounded, words } from "../style/text.js";
import { readPath } from "./path.js";

/** Boxes lie on whole pixels. These are laid out so many times too large and then made smaller, which is far finer. */
const FINENESS = 8;

/** Paths that boxes can show: straight lines and parts of circles, without anything inside them. */
const isSimple = (part) => part.localName === "path" && !/[csqtz]/i.test(part.getAttribute("d") ?? "z");

/** Whether the page moves a line of a drawing by itself, or a group around it. */
export function isMoving(part, drawing) {
  if (!isSimple(part)) return false;
  for (let at = part; at !== drawing; at = at.parentElement) if (at.motion) return true;
  return false;
}

/**
 * The boxes that paint a path as `{ name, style }`. `name` is that of the path, `scale` how many pixels a unit of the
 * drawing has, and `left` and `top` are where the drawing begins. `below` are the parts that were painted before it.
 */
export function strokesOf(path, name, { left, top, scale, below }) {
  const color = inherited(path, "stroke");
  // Every line has smooth edges. Where one lies exactly on another, that one would shine through its own.
  const extra = below.some((other) => isAlike(other, path)) ? 1 : 0;
  const width = Number(inherited(path, "stroke-width") ?? 1) * scale + extra;
  const isRound = inherited(path, "stroke-linecap") === "round";
  const lines = readPath(path.getAttribute("d"), (x, y) => [(x - left) * scale, (y - top) * scale], scale);
  const styles = [];
  for (const pieces of dashed(path, lines, scale, isRound)) {
    for (const piece of pieces) styles.push(piece.radius ? arc(piece, width, color) : bar(piece, width, color));
    // The corners between pieces are as round as the ends.
    const dots = isRound ? [pieces[0].start, ...pieces.map(({ end }) => end)] : [];
    for (const dot of dots) styles.push(`${around(dot, width, width)}border-radius:50%;background:${color};`);
  }
  const fade = fadeOf(path);
  return styles.map((style, index) => ({ name: `${name}.${index}`, style: style + fade }));
}

/** A length in the layout of these boxes. */
const fine = (length) => `${Math.round(length * FINENESS)}px`;

/** The place of a box with its middle at a point. */
function around([x, y], across, down) {
  const size = `width:${fine(across)};height:${fine(down)};`;
  // It is moved by half of the size that it really has.
  const half = (length) => Math.round(length * FINENESS) / FINENESS / 2;
  const corner = [x - half(across), y - half(down)].map((length) => `${rounded(length)}px`);
  const move = `transform-origin:0 0;transform:translate(${corner}) scale(${1 / FINENESS});`;
  return `display:block;position:absolute;left:0;top:0;${size}${move}`;
}

/** Whether two paths take the same way and are equally wide. */
function isAlike(one, other) {
  const widths = [one, other].map((path) => inherited(path, "stroke-width"));
  return one.getAttribute("d") === other.getAttribute("d") && widths[0] === widths[1];
}

/** How visible a path is, and how that changes. Drawings say it of a path or of the group around it, never of both. */
function fadeOf(path) {
  const looks = [path, path.parentElement].map(({ appearance }) => appearance.look);
  const look = looks.find((one) => one.get("opacity") || one.get("transition"));
  return look ? `opacity:${look.get("opacity", "1")};${transitionStyle(look)}` : "";
}

/** An arc is a ring of which everything else is cut away. */
function arc({ center, radius, from, turn }, width, color) {
  const reach = radius + width / 2;
  const steps = Math.max(Math.ceil(Math.abs(turn) / (Math.PI / 4)), 1);
  // The corners of the cut lie so far out that the sides between them stay clear of the ring.
  const far = (reach + 1) / Math.cos(turn / steps / 2);
  const corners = Array.from({ length: steps + 1 }, (_, index) => {
    const angle = from + (turn * index) / steps;
    return `${fine(reach + far * Math.cos(angle))} ${fine(reach + far * Math.sin(angle))}`;
  });
  const ring = `box-sizing:border-box;border:${fine(width)} solid ${color};border-radius:50%;`;
  const slice = `clip-path:polygon(${fine(reach)} ${fine(reach)},${corners});`;
  return around(center, 2 * reach, 2 * reach) + ring + slice;
}

/** Straight lines that go across or down. Slanted ones cannot be laid out of boxes. */
function bar({ start: [x1, y1], end: [x2, y2] }, width, color) {
  const [across, down] = y1 === y2 ? [Math.abs(x2 - x1), width] : [width, Math.abs(y2 - y1)];
  return `${around([(x1 + x2) / 2, (y1 + y2) / 2], across, down)}background:${color};`;
}

/** What the dashes of a path leave of its lines, as lists of pieces that hang together. */
function dashed(path, lines, scale, isRound) {
  const pattern = words(inherited(path, "stroke-dasharray") ?? "none").map(Number);
  if (Number.isNaN(pattern[0])) return lines;
  // Dashes are not measured in units of the drawing, but in parts of what it calls the length of the path.
  const measured = lines.flat().reduce((sum, piece) => sum + piece.measured(scale), 0);
  const unit = measured / Number(path.getAttribute("pathLength"));
  const dashes = (pattern.length % 2 === 0 ? pattern : [...pattern, ...pattern]).map((dash) => dash * unit);
  const offset = parseFloat(inherited(path, "stroke-dashoffset") ?? "0") * unit;
  return lines.flatMap((pieces) => {
    const length = pieces.reduce((sum, piece) => sum + piece.length, 0);
    return stretches(dashes, offset, length, isRound).map(([from, to]) => cut(pieces, from, to));
  });
}

/** From where to where the dashes on a line of some length go. */
function stretches(dashes, offset, length, isRound) {
  const period = dashes.reduce((sum, dash) => sum + dash);
  const found = [];
  let at = -(((offset % period) + period) % period);
  for (let index = 0; at <= length; index += 1) {
    const dash = dashes[index % dashes.length];
    const [from, to] = [Math.max(at, 0), Math.min(at + dash, length)];
    // A dash without a length is a dot, if its ends are round. At the end of another one nobody sees it.
    const isDot = dash === 0 && at >= 0 && isRound && found.at(-1)?.[1] !== to;
    if (index % 2 === 0 && (to > from || isDot)) found.push([from, to]);
    at += dash;
  }
  return found;
}

/** The pieces of a line between two distances from its beginning. There is always one, even if it has no length. */
function cut(pieces, from, to) {
  const found = [];
  let at = 0;
  for (const piece of pieces) {
    const [start, end] = [from, to].map((distance) => Math.min(Math.max((distance - at) / piece.length, 0), 1));
    if (end > start || (from === to && start < 1 && found.length === 0)) found.push(piece.between(start, end));
    at += piece.length;
  }
  return found;
}
