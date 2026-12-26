// The picture that the sun sees. Whatever it does not see lies in a shadow.

import { shadow } from "./settings.js";

/** The engine makes this before the game has said how large it wants it, and never looks again. */
export const textures = { threeShade: { format: "depth32float", size: [shadow, shadow] } };

export const shade = {
  /** Texels along each side. */
  size: shadow,
  /** In how many frames it still has to be drawn. */
  isDue: 1,
};

/** Whoever throws a shadow stands in a space of its own, where only this camera looks. */
export const SPACE = 2;

export function threeSun(view, out) {
  out.at.space = SPACE;
  out.at.x = out.at.y = out.at.z = 0;
  out.rotation.x = out.rotation.y = out.rotation.z = 0;
  out.size.x = out.size.y = out.size.z = 2;
  out.resolution.x = out.resolution.y = shade.size;
  out.fov = 0;
}

export const passes = [
  {
    label: "shadows",
    shader: "threeCasts",
    target: "threeShade",
    camera: threeSun,
    times: () => Math.min(shade.isDue, 1),
    pipeline: { cullMode: "none", depthCompare: "less", depthBias: 0, depthBiasSlopeScale: 0 },
  },
];
