// Gives every element that can be seen a box, and keeps the boxes up to date.
//
// Spawn draws everything in one root box together. But the veil over an element that fades as one (see `veil.js`) has
// to come after the boxes of that element and before those of whatever is painted later. So the page is cut into layers
// there, and each layer gets a root box of its own. The elements around it have a box in each of the layers.

import { fadesAsOne, opacityOf } from "../motion/fading.js";
import { animationStyle } from "../motion/keyframes.js";
import { transitionStyle } from "../motion/transitions.js";
import { named, news } from "../style/restyle.js";
import { isVariable } from "../style/variables.js";
import { balance, isBalanced } from "./balance.js";
import { Box } from "./box.js";
import { styleOf } from "./dialect.js";
import { drawingOf, drawingStyle, isDrawing } from "./drawing.js";
import { extrasOf, isAnchor } from "./extras.js";
import { fieldStyle, fieldText, isField, watchField } from "./field.js";
import { groundStyle, isPage } from "./ground.js";
import { canvasStyle, imageStyle, isCanvas, isImage } from "./image.js";
import { isSlider, SLIDER } from "./slider.js";
import { isSubgrid, subgridStyle } from "./subgrid.js";
import { isTick, TICK } from "./tick.js";

/**
 * By element: its own box, that box's style without what moves (`still`), the boxes of its parts by name, and the twins
 * of its own box in the layers above.
 */
const boxes = new Map();
/** The boxes of words that stand beside elements. */
const wordBoxes = new Map();

/** The elements that fade as one, each in a layer for itself. */
export const faders = new Set();

/** What the boxes have to know about the picture behind them. Filled in by `picture.js`. */
export const behind = { isShown: () => false };

/** Stands between two boxes that belong into different layers. */
const CUT = Symbol("cut");

/** The boxes of an element: its `own`, and those of its `parts` by name. Nothing for what cannot be seen. */
export function boxesOf(element) {
  return boxes.get(element);
}

/** How many layers of the page lie below the topmost box of an element. */
export function depthOf(element) {
  const depth = (box, { parentElement }) => {
    if (!parentElement) return 0;
    const around = boxes.get(parentElement);
    const at = [around.own, ...around.twins].findIndex((one) => one.holds(box));
    return at + depth(around.own, parentElement);
  };
  const { own, twins } = boxes.get(element);
  return depth(own, element) + twins.length;
}

/** Brings the boxes up to date with everything that has happened since the last time. */
export function draw(root) {
  if (!boxes.has(root)) make(root);
  for (const element of balance((one) => boxes.get(one).parts.get("room").thing.size.x)) news.looks.add(element);
  const fresh = new Set();
  for (const element of news.lists) if (boxes.has(element)) refill(element, fresh);
  // The page may be painted with what its body says.
  if ([...news.looks].some(isPage)) news.looks.add(root);
  const [looks, motions] = [news.looks, news.motions].map((list) => new Set([...list].map(boxed)));
  for (const element of looks) if (element && !fresh.has(element)) paint(element);
  for (const element of motions) if (element && !fresh.has(element) && !looks.has(element)) move(element);
  for (const node of news.words) write(node);
  for (const list of Object.values(news)) list.clear();
}

/** The element whose box shows an element: for a part of a drawing that is the whole drawing. */
function boxed(element) {
  const drawing = isDrawing(element) ? drawingOf(element) : element;
  return drawing.appearance && boxes.has(drawing) ? drawing : null;
}

function make(element, fresh = new Set()) {
  const still = stillStyle(element);
  const own = new Box(still + motionStyle(element), undefined, abilitiesOf(element));
  const known = { own, still, parts: new Map(), twins: [] };
  boxes.set(element, known);
  if (fadesAsOne(element.appearance.look)) faders.add(element);
  fresh.add(element);
  fill(element, fresh);
  return known;
}

/** What the box of an element can do besides showing something. */
function abilitiesOf(element) {
  if (isField(element)) {
    watchField(element);
    return { textInput: {} };
  }
  const { look } = element.appearance;
  const rolls = ["overflow", "overflow-y", "overflow-x"].some((property) => /auto|scroll/.test(look.get(property)));
  return rolls ? { scroll: {} } : {};
}

/** The style of an element's own box, without what the page moves by itself. */
function stillStyle(element) {
  const { look } = element.appearance;
  const around = element.parentElement?.appearance.look;
  let style = styleOf(look, around) + subgridStyle(element);
  if (isAnchor(look) && !look.get("position")) style += "position:relative;";
  style += transitionStyle(look) + animationStyle(look, named.keyframes);
  if (isDrawing(element)) style += drawingStyle(element);
  if (isSlider(element)) style += SLIDER;
  if (isTick(element)) style += TICK;
  if (isImage(element)) style += imageStyle(element);
  if (isCanvas(element)) style += canvasStyle(element);
  if (isField(element)) style += fieldStyle(element);
  // The ground of the page would cover the picture behind it, which is painted on the same ground: see `picture.js`.
  if (isPage(element)) style += groundStyle(element, behind.isShown());
  return style;
}

/** What the page moves by itself, which is stronger than everything but what is `!important`. */
function motionStyle(element) {
  const { appearance, motion } = element;
  const fixed = appearance.declared.get("")?.important;
  const isVeiled = fadesAsOne(appearance.look);
  // Under a veil everything stays as it is until nothing of it is left.
  let style = isVeiled ? `opacity:${Math.ceil(opacityOf(element))};` : "";
  for (const [property, value] of motion ?? []) {
    if (isVariable(property) || fixed?.has(property) || (isVeiled && property === "opacity")) continue;
    style += `${property}:${appearance.look.resolve(value)};`;
  }
  return style;
}

/** Tells the box of an element how it looks now, and those of its pseudo-elements. */
function paint(element) {
  boxes.get(element).still = stillStyle(element);
  dress(element);
  refill(element);
}

/** Tells the box of an element where its motions have brought it. In drawings that is part of what they show. */
function move(element) {
  if (isDrawing(element)) paint(element);
  else dress(element);
}

/** Twins only hold what is in an element. What it shows itself lies in the lowest of its layers. */
const BARE = "background:none;border-color:transparent;box-shadow:none;";

/** Gives an element's own box and its twins their style. The layers of the page lie one above the other. */
function dress(element) {
  const { own, twins, still } = boxes.get(element);
  const style = still + motionStyle(element);
  const isRoot = !element.parentElement;
  [own, ...twins].forEach((box, layer) => {
    box.style = style + (layer > 0 ? BARE : "") + (isRoot ? `z-index:${layer};` : "");
  });
}

/** Fills an element again. What is around it has to know if it needs more or fewer layers than before. */
function refill(element, fresh) {
  const { twins } = boxes.get(element);
  const before = twins.length;
  fill(element, fresh);
  if (twins.length !== before && element.parentElement) refill(element.parentElement, fresh);
}

/** Puts into the box of an element what belongs there. */
function fill(element, fresh) {
  const { own, parts } = boxes.get(element);
  const { behind, before } = extrasOf(element);
  const wanted = new Set();
  const extra = ({ name, style, text }) => {
    wanted.add(name);
    let box = parts.get(name);
    if (!box) parts.set(name, (box = new Box(style, text)));
    box.style = style;
    if (text !== undefined) box.text = text;
    return box;
  };
  const inside = [...behind, ...pseudo(element, "before")].map(extra);
  if (!isDrawing(element) && !isSubgrid(element)) inside.push(...content(element, own, fresh));
  inside.push(...[...pseudo(element, "after"), ...before].map(extra));
  spread(element, inside);
  for (const [name, box] of parts) {
    if (wanted.has(name)) continue;
    box.destroy();
    parts.delete(name);
  }
}

/** Puts boxes into the box of an element, and those behind each cut into its twin in the next layer. */
function spread(element, inside) {
  const { own, twins } = boxes.get(element);
  const layers = [[]];
  for (const box of inside) {
    if (box !== CUT) layers.at(-1).push(box);
    else if (layers.at(-1).length > 0) layers.push([]);
  }
  if (layers.length > 1 && layers.at(-1).length === 0) layers.pop();
  while (twins.length >= layers.length) twins.pop().destroy();
  if (twins.length < layers.length - 1) {
    while (twins.length < layers.length - 1) twins.push(new Box(""));
    dress(element);
  }
  [own, ...twins].forEach((box, at) => (box.children = layers[at]));
}

/** The boxes for what is written in an element. Where that is nothing but words, its own box shows them. */
function content(element, own, fresh) {
  if (isBalanced(element)) return [];
  if (isField(element)) {
    own.text = fieldText(element);
    return [];
  }
  const holdsItems = /flex|grid/.test(element.appearance.look.get("display"));
  const [only] = element.childNodes;
  const isPlain = element.childNodes.length === 1 && !only.isElement && !holdsItems;
  if (isPlain && !hasWords(element, "before") && !hasWords(element, "after")) {
    forgetWords(only);
    own.text = only.nodeValue;
    return [];
  }
  own.text = "";
  const inside = [];
  for (const child of element.childNodes) {
    inside.push(...(child.isElement ? shown(child, fresh) : wordBox(child, holdsItems)));
    if (child.isElement && isSubgrid(child)) inside.push(...child.children.flatMap((item) => shown(item, fresh)));
  }
  return inside;
}

/** What shows an element, with cuts between its layers. Nothing for what cannot be seen. */
function shown(element, fresh) {
  const look = element.appearance?.look;
  if (!look || look.get("display") === "none") return [];
  const { own, twins } = boxes.get(element) ?? make(element, fresh);
  const all = [own, ...twins.flatMap((twin) => [CUT, twin])];
  return fadesAsOne(look) ? [CUT, ...all, CUT] : all;
}

function hasWords(element, part) {
  return element.appearance.parts.get(part)?.words(named.counters()) != null;
}

/** The box of `::before` or `::after` as `{ name, text, style }` in a list, which is empty if there is none. */
function pseudo(element, name) {
  const { look, parts } = element.appearance;
  const own = parts.get(name);
  const text = own?.words(named.counters()) ?? null;
  if (text === null || own.get("display") === "none") return [];
  return [{ name, text, style: styleOf(own, look) + transitionStyle(own) + animationStyle(own, named.keyframes) }];
}

/** The box for words that have elements beside them, or that a flexible box or grid lays out like one, in a list. */
function wordBox(node, isItem) {
  if (!/\S/.test(node.nodeValue) && isItem) return [];
  let box = wordBoxes.get(node);
  if (!box) wordBoxes.set(node, (box = new Box(`display:${isItem ? "block" : "inline"};`, node.nodeValue)));
  return [box];
}

/** Tells the box that shows some words what they are now. Balanced elements look after theirs by themselves. */
function write(node) {
  const { parentElement } = node;
  if (!boxes.has(parentElement) || isBalanced(parentElement) || isField(parentElement)) return;
  const box = wordBoxes.get(node) ?? boxes.get(parentElement).own;
  box.text = node.nodeValue;
}

function forgetWords(node) {
  wordBoxes.get(node)?.destroy();
  wordBoxes.delete(node);
}

/** Takes away the boxes of a node that cannot be seen any more. */
export function erase(node) {
  forgetWords(node);
  const gone = boxes.get(node);
  if (!gone) return;
  boxes.delete(node);
  faders.delete(node);
  for (const box of [gone.own, ...gone.twins, ...gone.parts.values()]) box.destroy();
}
