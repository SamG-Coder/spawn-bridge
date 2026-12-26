// The picture behind the interface for games with Three.js: what the engine has drawn of the scene, and on it every
// `<canvas>` of the page that is painted in two dimensions.
//
// The packer puts this file in place of `bridge/page/picture.js`. Without such a canvas it draws nothing.

import { glass, painter } from "../page/canvases.js";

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
      let uv = place / camera.display;
      let above = textureSampleLevel(bridgeGlass, linearSampler, uv, 0.0);
      // Browsers mix colours the way the screen holds them.
      return mix(threeShown(post(scene(uv).rgb, uv)), threeShown(above.rgb), above.a);
  }

  fn bridgeScreenLight(place: vec2f) -> vec3f {
      return threeMeant(bridgeScreen(place));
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
export const paint = painter("bridge/page/picture", { isClear: true });
