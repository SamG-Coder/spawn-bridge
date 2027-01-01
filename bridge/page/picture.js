// The picture behind the interface: every `<canvas>` of the page that is painted in two dimensions.
//
// Spawn has no canvas to put among its boxes, but it draws one of its own behind all of them. So everything that is to
// be seen of the page's canvases is painted onto a single one, the glass, which covers the display: see `canvases.js`.
//
// Games that bring a renderer of their own (see `docs/webgpu.md`) put a file of the same name in place of this one. It
// has to export the same, and its shader has to know `bridgeScreen` and `bridgeScreenLight`.

import { glass, painter } from "./canvases.js";
import { stage } from "./stage.js";

/** Whether the picture is to be drawn. */
export const schema = { count: "u32" };
export const local = true;

export const instances = "bridge_page_picture_count";
export const vertexCount = 6;
export const pointerEvents = "none";
export const pipeline = { depthCompare: "always", depthWriteEnabled: false };
export const textures = { bridgeGlass: { source: glass }, bridgeStage: { source: stage } };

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
      let at = place / camera.display;
      // A glass of a single point says that the stage is the whole picture: see canvases.js.
      if (textureDimensions(bridgeGlass).x == 1u) {
          return textureSampleLevel(bridgeStage, linearSampler, at, 0.0).rgb;
      }
      return textureSampleLevel(bridgeGlass, linearSampler, at, 0.0).rgb;
  }

  // The engine knows both of these by name.
  fn overlayEncoded(c: VertexOutput) -> vec4f {
      return vec4f(bridgeScreen(c.to.xy), 1.0);
  }

  fn overlay(c: VertexOutput) -> vec4f {
      return vec4f(bridgeScreenLight(c.to.xy), 1.0);
  }
`;

/** Paints what the canvases of the page show by now. Called in each frame in which the game may have painted. */
export const paint = painter("bridge/page/picture", { knowsStage: true });
