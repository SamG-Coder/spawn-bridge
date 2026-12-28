// The picture behind the page for games with the traced renderer. The passes draw it by themselves (`show.js`). The
// packer puts this file in place of `bridge/page/picture.js`, so that the ground of the page does not cover it, and so
// that boxes which fade as one know its colours (`boxes/veil.js`). Other canvases of the page are not shown.

export { findCanvases as paint } from "../page/canvases.js";

export const shader = `
  fn bridgeScreen(place: vec2f) -> vec3f { return tracedShown(place / camera.display); }
  fn bridgeScreenLight(place: vec2f) -> vec3f { return tracedMeant(bridgeScreen(place)); }
`;
