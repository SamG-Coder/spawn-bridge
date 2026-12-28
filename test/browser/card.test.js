// The plain card draws files of Spawn's form. The processor does the work of the graphics card here, so that it runs
// everywhere.

import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Browser, serveCard } from "../../testing/index.js";

const PAGE = fileURLToPath(new URL("../pages/card", import.meta.url));
const BY_THE_PROCESSOR = ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader"];

test("files of Spawn's form are drawn on an ordinary page", async (t) => {
  const [browser, server] = await Promise.all([
    Browser.open({ flags: BY_THE_PROCESSOR }),
    serveCard(PAGE, { files: "files.js" }),
  ]);
  t.after(() => Promise.all([browser.close(), server.close()]));
  const page = await browser.page({ width: 64, height: 32 });
  await page.goto(server.address);
  if (!(await page.evaluate("navigator.gpu?.requestAdapter().then(Boolean)"))) return t.skip("no WebGPU here");

  const drawn = await page.evaluate(async () => {
    const { openCard } = await import("/spawn-bridge/testing/card/open.js");
    const { files } = await import("/files.js");
    const plain = await openCard({ size: [8, 4], load: () => files });
    const reds = [];
    for (let i = 0; i < 4; i++) {
      await plain.paced(i / 60, 1 / 60, { rests: i > 0 });
      const { bytes } = await plain.picture();
      // The display holds blue, green, red.
      reds.push(bytes[2]);
      if (bytes[4 * 7] !== 255) reds.push("the right half is not blue");
    }
    const sums = [...new Uint32Array(await plain.store.readBuffer("cardSums"))];
    return { reds, sums, errors: plain.errors, backward: plain.backward() };
  });
  // A fifth more with each picture, and never more than three.
  assert.deepEqual(drawn.reds, [51, 102, 153, 153]);
  assert.deepEqual(drawn.sums, [0, 10, 20, 30]);
  assert.deepEqual([drawn.errors, drawn.backward], [[], []]);
  await page.until("document.querySelector('pre').textContent.includes('ms')");
  assert.deepEqual(page.errors, []);
});
