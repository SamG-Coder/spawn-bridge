// What a game finds in `window.host.three`, if its settings say `three: true`.

import { ready } from "../gpu/ready.js";
import { areThere } from "./pictures.js";
import { Renderer } from "./renderer.js";

let renderer = null;

export const three = {
  /** Makes something that is used like a `THREE.WebGLRenderer`. `options` are the same, and `THREE` itself. */
  renderer(options) {
    // The stand-in for Spawn cannot run the engine's shaders. It has a real `WebGLRenderer` instead.
    if (globalThis.standThree) return globalThis.standThree(options);
    renderer = new Renderer(options);
    return renderer;
  },
};

/** Whether the shaders or the pictures for what the game has drawn are not there yet. */
export const isBusy = () => Boolean(renderer?.info.render.frame) && !(ready.shaders && areThere());
