// The picture once more, laid over boxes that fade as one.
//
// Whatever lies straight on the picture may stay as it is while it fades, if the picture is laid over it: at a strength
// of 30 % that looks exactly like fading everything below, as one, to 70 %. Where there is nothing below, the picture
// over itself changes nothing.

import { clock } from "../browser/clock.js";
import { opacityOf } from "../motion/fading.js";
import { display } from "../style/look.js";
import { boxesOf, depthOf, faders } from "./tree.js";

/** The rectangle it covers, in pixels of the screen, and how strong it is. */
export const schema = { left: "f32", top: "f32", right: "f32", bottom: "f32", strength: "f32" };
export const local = true;

export const vertexCount = 6;
export const pointerEvents = "none";
export const pipeline = { depthCompare: "always", depthWriteEnabled: false, blend: "alpha" };

// `bridgeScreen` and `bridgeScreenLight` are what draws the picture itself: see `../picture.js`.
export const shader = `
  struct VertexOutput {
      @builtin(position) to: vec4f,
      @interpolate(flat, either) strength: f32,
  }

  fn vertex(v: VertexInput, k: Thing) -> VertexOutput {
      let from = vec2f(bridge_page_boxes_veil_left(k), bridge_page_boxes_veil_top(k));
      let to = vec2f(bridge_page_boxes_veil_right(k), bridge_page_boxes_veil_bottom(k));
      let at = mix(from, to, quad(v.vertexIndex)) / camera.display;
      let place = vec4f(at * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.5, 1.0);
      return VertexOutput(place, bridge_page_boxes_veil_strength(k));
  }

  // The engine knows both of these by name: colours as the screen holds them, and the same as light.
  fn overlayEncoded(c: VertexOutput) -> vec4f {
      return vec4f(bridgeScreen(c.to.xy), c.strength);
  }

  fn overlay(c: VertexOutput) -> vec4f {
      return vec4f(bridgeScreenLight(c.to.xy), c.strength);
  }
`;

const VEIL = "bridge/page/boxes/veil";

const NOWHERE = { left: 0, top: 0, right: 0, bottom: 0, strength: 0 };

/** How long a veil stays after an element is gone, in milliseconds: its boxes may take a moment to disappear. */
const LINGER = 200;

/** How far shadows reach beyond the boxes, in `rem`. */
const SHADOWS = 1.5;

/** The veils by element, each a thing of its own that is there all the time: Spawn needs a while for a first one. */
const veils = new Map();

/** Lays a veil over every element that is partly faded. Called in each frame once the boxes are up to date. */
export function layVeils() {
  for (const [element, { thing }] of veils) {
    if (faders.has(element)) continue;
    destroy(thing);
    veils.delete(element);
  }
  for (const element of faders) {
    if (!veils.has(element)) veils.set(element, new Veil());
    veils.get(element).follow(element);
  }
}

class Veil {
  thing = spawn({ [VEIL]: NOWHERE, at: [0, 0, 0, 0] });
  #isLaid = false;
  /** When something of the element was to be seen for the last time. */
  #seen = -Infinity;

  follow(element) {
    const opacity = opacityOf(element);
    if (opacity > 0) this.#seen = clock.now;
    const reach = opacity < 1 && clock.now - this.#seen < LINGER ? reachOf(element) : null;
    if (reach) {
      this.thing.at.z = depthOf(element) + 0.5;
      this.#lay({ ...reach, strength: 1 - opacity });
    } else if (this.#isLaid) {
      this.#lay(NOWHERE);
    }
  }

  #lay(place) {
    this.#isLaid = place !== NOWHERE;
    Object.assign(this.thing[VEIL], place);
  }
}

/** The rectangle around everything an element shows. Null as long as nothing of it has been laid out. */
function reachOf(element) {
  const reach = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  widen(reach, element);
  if (reach.left > reach.right) return null;
  const more = SHADOWS * display.rem * element.appearance.look.zoom;
  return { left: reach.left - more, top: reach.top - more, right: reach.right + more, bottom: reach.bottom + more };
}

function widen(reach, element) {
  const known = boxesOf(element);
  if (!known) return;
  const { at, size } = known.own.thing;
  if (size.x > 0 && size.y > 0) {
    reach.left = Math.min(reach.left, at.x - size.x / 2);
    reach.top = Math.min(reach.top, at.y - size.y / 2);
    reach.right = Math.max(reach.right, at.x + size.x / 2);
    reach.bottom = Math.max(reach.bottom, at.y + size.y / 2);
  }
  const { left, top, right, bottom } = reach;
  if (left <= 0 && top <= 0 && right >= display.width && bottom >= display.height) return;
  for (const child of element.childNodes) if (child.isElement) widen(reach, child);
}
