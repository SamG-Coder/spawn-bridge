// The picture behind the interface: every `<canvas>` of the page that is painted in two dimensions.
//
// Spawn has no canvas to put among its boxes, but it draws one of its own behind all of them. So everything that is to
// be seen of the page's canvases is painted onto a single one, the glass, which covers the display.
//
// Games that bring a renderer of their own (see `docs/webgpu.md`) put a file of the same name in place of this one. It
// has to export the same, and its shader has to know `bridgeScreen` and `bridgeScreenLight`.

import { window } from "./browser/window.js";
import { behind } from "./boxes/tree.js";
import { rect } from "./boxes/places.js";
import { news } from "./style/restyle.js";

const glass = new OffscreenCanvas(1, 1);
const pen = glass.getContext("2d");

/** Whether the picture is to be drawn. */
export const schema = { count: "u32" };
export const local = true;

export const instances = "bridge_page_picture_count";
export const vertexCount = 6;
export const pointerEvents = "none";
export const pipeline = { depthCompare: "always", depthWriteEnabled: false };
export const textures = { bridgeGlass: { source: glass } };

export const shader = `
  struct VertexOutput {
      @builtin(position) to: vec4f,
  }

  fn vertex(v: VertexInput, k: Thing) -> VertexOutput {
      return VertexOutput(vec4f(quad(v.vertexIndex) * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.5, 1.0));
  }

  // The picture at a place on the screen, given in pixels: colours as the screen holds them, and the same as light.
  // Boxes that fade as one ask for them as well, see boxes/veil.js.
  fn bridgeScreen(place: vec2f) -> vec3f {
      let light = bridgeScreenLight(place);
      let low = light * 12.92;
      let high = 1.055 * pow(max(light, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055;
      return select(high, low, light <= vec3f(0.0031308));
  }

  fn bridgeScreenLight(place: vec2f) -> vec3f {
      return textureSampleLevel(bridgeGlass, linearSampler, place / camera.display, 0.0).rgb;
  }

  // The engine knows both of these by name.
  fn overlayEncoded(c: VertexOutput) -> vec4f {
      return vec4f(bridgeScreen(c.to.xy), 1.0);
  }

  fn overlay(c: VertexOutput) -> vec4f {
      return vec4f(bridgeScreenLight(c.to.xy), 1.0);
  }
`;

const PICTURE = "bridge/page/picture";

/** The thing that shows the picture. Everything else on the screen lies in front of it. */
const thing = spawn({ [PICTURE]: { count: 0 }, at: [0, 0, 0, -1] });

/** Whether the page has a picture, so that its ground must not cover it. */
let isShown = false;
behind.isShown = () => isShown;

/** Paints what the canvases of the page show by now. Called in each frame in which the game may have painted. */
export function paint() {
  const { document } = window;
  const canvases = [...document.descendants()].filter(isSeen);
  if (canvases.length > 0 !== isShown) turn(!isShown);
  if (!canvases.some(({ surface }) => surface)) return;
  const { innerWidth, innerHeight } = window;
  const scale = canvases.reduce((most, canvas) => Math.max(most, density(canvas)), 1);
  const [width, height] = [innerWidth, innerHeight].map((side) => Math.round(side * scale));
  if (glass.width !== width || glass.height !== height) Object.assign(glass, { width, height });
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  pen.fillStyle = groundOf(document);
  pen.fillRect(0, 0, innerWidth, innerHeight);
  for (const canvas of canvases) if (canvas.surface) lay(canvas);
  if (thing[PICTURE].count !== 1) thing[PICTURE].count = 1;
}

/** Whether a canvas has anything to show. Those with a card draw by themselves, but the ground must not cover them. */
function isSeen(element) {
  if (element.localName !== "canvas" || !element.isPainted || !element.appearance) return false;
  const { width, height } = rect(element);
  return width > 0 && height > 0;
}

function turn(isOn) {
  isShown = isOn;
  if (!isOn) thing[PICTURE].count = 0;
  const { body, documentElement } = window.document;
  for (const element of [documentElement, body]) news.looks.add(element);
}

/** Pixels that a canvas has for each one of the page. No more are drawn than the display can show. */
function density(canvas) {
  if (!canvas.surface) return 1;
  return Math.min(canvas.surface.width / rect(canvas).width, window.devicePixelRatio);
}

/** The colour behind everything. What the page paints there with pictures or gradients is left out. */
function groundOf({ documentElement, body }) {
  for (const { appearance } of [body, documentElement]) {
    const look = appearance?.look;
    const color = look?.get("background-color") ?? look?.get("background");
    if (color && !/\(.*\(|url|gradient|none|transparent/.test(color)) return color;
  }
  return "#ffffff";
}

function lay(canvas) {
  const { left, top, width, height } = rect(canvas);
  const { look } = canvas.appearance;
  const { width: across, height: down } = canvas.surface;
  if (across === 0 || down === 0) return;
  pen.imageSmoothingEnabled = !/pixelated|crisp-edges/.test(look.get("image-rendering"));
  pen.globalAlpha = Number(look.get("opacity", "1"));
  pen.drawImage(canvas.surface, 0, 0, across, down, left, top, width, height);
  pen.globalAlpha = 1;
}
