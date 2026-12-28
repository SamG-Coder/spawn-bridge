// The renderer that follows rays draws a small scene: light, a shadow, a mirror, and a lamp that goes out. The
// processor does the work of the graphics card here, so that it runs everywhere.

import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Browser, serveCard } from "../../testing/index.js";

const PAGE = fileURLToPath(new URL("../pages/traced", import.meta.url));
const BY_THE_PROCESSOR = ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader"];

test("rays find light, shadows and what a mirror shows", async (t) => {
  const [browser, server] = await Promise.all([Browser.open({ flags: BY_THE_PROCESSOR }), serveCard(PAGE)]);
  t.after(() => Promise.all([browser.close(), server.close()]));
  const page = await browser.page({ width: 64, height: 32 });
  await page.goto(`${server.address}scene.js`);
  if (!(await page.evaluate("navigator.gpu?.requestAdapter().then(Boolean)"))) return t.skip("no WebGPU here");

  const drawn = await page.evaluate(async () => {
    const { host } = await import("/spawn-bridge/testing/card/host.js");
    const { camera, pixelOf, scene } = await import("/scene.js");
    const size = [96, 54];
    const renderer = await host.traced.renderer({ size });
    const { card } = renderer;
    // The test itself says when a picture is drawn, and how bright.
    globalThis.plainCard = null;
    renderer.pace = null;
    renderer.exposure = 1;
    renderer.enter(scene);
    let number = 0;
    const draws = async (count) => {
      for (let i = 0; i < count; i++, number++) {
        renderer.render(camera);
        await card.paced(number / 60, 1 / 60, { rests: false });
      }
      const { bytes } = await card.picture();
      // The display holds blue, green, red.
      const colour = (point) => {
        const [x, y] = pixelOf(point, size);
        const first = 4 * (y * size[0] + x);
        return [bytes[first + 2], bytes[first + 1], bytes[first]];
      };
      // The red one is behind the camera, and in the mirror it is as far behind the glass.
      return { lit: colour([1.3, 0, 0.7]), shade: colour([0, 0, 0.7]), mirrored: colour([0, 2.2, -6.8]) };
    };
    const lit = await draws(16);
    scene.lamps = [];
    const dark = await draws(70);
    return { lit, dark, errors: card.errors, backward: card.backward() };
  });
  const { lit, dark } = drawn;
  assert.deepEqual([drawn.errors, drawn.backward], [[], []]);
  assert.ok(lit.lit[1] > 100, `the floor is lit: ${lit.lit}`);
  assert.ok(lit.shade[1] < 0.5 * lit.lit[1], `the block throws a shadow: ${lit.shade}`);
  assert.ok(lit.mirrored[0] > 150 && lit.mirrored[1] < 90, `the mirror shows what is red: ${lit.mirrored}`);
  assert.ok(dark.lit[1] < 0.3 * lit.lit[1], `without the lamp it gets dark: ${dark.lit}`);
  // The shade had its light from around corners. That goes out as well, and does not linger.
  assert.ok(lit.shade[1] > 30 && dark.shade[1] < 4, `in the shade too: ${lit.shade}, then ${dark.shade}`);
  assert.ok(dark.mirrored[0] > 150, `but for what glows: ${dark.mirrored}`);
  assert.deepEqual(page.errors, []);
});
