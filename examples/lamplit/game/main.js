// A small room in lamplight. The whole picture comes from the renderer that follows rays: docs/traced.md.

import { put, room, turning } from "./room.js";
import { Walk } from "./walk.js";

const HELP = "Drag to look, W A S D to walk. L: lamps, N: sun";
/** Where the plain card is, when the game runs in a browser and `spawn-bridge card` serves it. */
const PLAIN = "/spawn-bridge/testing/card/host.js";

async function begin() {
  // On Spawn the bridge brings the renderer. Everywhere else the plain card draws the same passes.
  const { traced } = window.host ?? (await import(PLAIN)).host;
  const renderer = await traced.renderer({ canvas: document.querySelector("#room") });
  const scene = room();
  renderer.enter(scene);
  const walk = new Walk(window);
  const thing = scene.things.find((it) => it.name === turning);
  const [x, y, z] = thing.place.slice(12);
  const { sun, sky, lamps } = scene;
  const dark = { above: [0.02, 0.03, 0.06], edge: [0.03, 0.035, 0.05], ground: [0.005, 0.005, 0.005] };

  window.addEventListener("keydown", ({ code }) => {
    if (code === "KeyL") scene.lamps = scene.lamps.length > 0 ? [] : lamps;
    if (code === "KeyN") Object.assign(scene, scene.sun ? { sun: null, sky: dark } : { sun, sky });
  });
  document.querySelector("#help").textContent = HELP;

  // With ?calm in the address nothing moves by itself, so that pictures can be compared.
  const isCalm = new URLSearchParams(location.search).has("calm");
  let last = performance.now();
  const draw = (now) => {
    const seconds = Math.min(Math.max(now - last, 0) / 1000, 0.1);
    last = now;
    if (!isCalm) thing.place = put(x, y, z, now / 2500);
    renderer.render(walk.goes(seconds));
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

begin().catch((error) => {
  document.querySelector("#help").textContent = `This needs a browser with WebGPU: ${error.message}`;
  throw error;
});
