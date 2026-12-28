// `window.host.traced` for an ordinary page: the same renderer as on Spawn (bridge/traced), drawn by the plain card. A
// page that `spawn-bridge card` serves finds this at /spawn-bridge/testing/card/host.js.

import { openCard } from "./open.js";

export const host = {
  traced: {
    /**
     * Makes the renderer for a canvas, whose picture gets as large as its place on the page. On Spawn the same call
     * needs no waiting. `size` is for tests: the picture then has always this size, and `card.picture()` returns it.
     */
    async renderer({ canvas = null, size = null, ...options } = {}) {
      const fit = () => {
        const { clientWidth, clientHeight } = canvas;
        const sides = [clientWidth, clientHeight].map((side) => Math.max(Math.round(side * devicePixelRatio), 1));
        [canvas.width, canvas.height] = sides;
        return sides;
      };
      let made;
      const card = await openCard({
        canvas,
        size: size ?? fit(),
        async load() {
          const { files } = await import("../../bridge/traced/files.js");
          made = (await import("../../bridge/traced/index.js")).traced;
          return files;
        },
      });
      if (!size) new ResizeObserver(() => (card.size = fit())).observe(canvas);
      globalThis.plainCard = { draws: (now, dt) => card.frame(now, dt) };
      return Object.assign(made.renderer(options), { card });
    },
  },
};
