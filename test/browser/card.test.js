// The plain card draws files of Spawn's form. The processor does the work of the graphics card here, so that it runs
// everywhere.

import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Browser, serveCard } from "../../testing/index.js";
import { BY_THE_PROCESSOR } from "./helpers.js";

const PAGE = fileURLToPath(new URL("../pages/card", import.meta.url));

/** A page at a script of the folder, so that nothing else draws, and the address of the page with the canvas. */
async function open(t) {
  const [browser, server] = await Promise.all([
    Browser.open({ flags: BY_THE_PROCESSOR }),
    serveCard(PAGE, { files: "files.js" }),
  ]);
  t.after(() => Promise.all([browser.close(), server.close()]));
  const page = await browser.page({ width: 64, height: 32 });
  await page.goto(`${server.address}files.js`);
  return { page, address: server.address };
}

test("files of Spawn's form are drawn", async (t) => {
  const { page } = await open(t);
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
  assert.deepEqual(page.errors, []);
});

/**
 * Whether the browser can show on a canvas what WebGPU has drawn. On Linux without a graphics card it cannot: the part
 * of it that draws ends, and the page loses its card.
 */
async function shows() {
  const device = await (await navigator.gpu?.requestAdapter())?.requestDevice();
  if (!device) return false;
  const canvas = document.body.appendChild(document.createElement("canvas"));
  const context = canvas.getContext("webgpu");
  context.configure({ device, format: navigator.gpu.getPreferredCanvasFormat() });
  const drawn = (async () => {
    for (let i = 0; i < 5; i++) {
      const encoder = device.createCommandEncoder();
      const target = { view: context.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store" };
      encoder.beginRenderPass({ colorAttachments: [target] }).end();
      device.queue.submit([encoder.finish()]);
      await device.queue.onSubmittedWorkDone();
      await new Promise(requestAnimationFrame);
    }
    return true;
  })();
  const tooLong = new Promise((done) => setTimeout(done, 10_000, false));
  return Promise.race([drawn, device.lost.then(() => false), tooLong]).catch(() => false);
}

test("the page of the card shows them, and how long they take", async (t) => {
  const { page, address } = await open(t);
  if (!(await page.evaluate(shows))) return t.skip("this browser cannot show WebGPU on a canvas");
  await page.goto(address);
  await page.until("document.querySelector('pre').textContent.includes('ms')");
  assert.deepEqual(page.errors, []);
});
