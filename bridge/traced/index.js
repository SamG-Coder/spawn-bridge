// What a game finds in `window.host.traced`, if its settings say `traced: true`.

// On Spawn a file with passes has only to be imported, and they run.
import "./files.js";
import { ready } from "../gpu/ready.js";
import { Renderer } from "./renderer.js";

let renderer = null;

export const traced = {
  /** Makes the renderer. There is one for the whole page. */
  renderer(options) {
    renderer = new Renderer(options);
    return renderer;
  },
};

/** Whether the shaders for what the game has drawn are not there yet. */
export const isBusy = () => Boolean(renderer) && !ready.shaders;
