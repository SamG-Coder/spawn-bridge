// Opens the pages of the tests, packed and unpacked.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pack } from "../../packer/pack.js";
import { readSettings } from "../../packer/settings.js";
import { Browser, serveStand } from "../../testing/index.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Packs the game in a folder of this repository and serves it. Returns the `browser`, the `address` of the stand, and
 * `open(display, query)` for a page of the game that has begun. Everything is gone after the tests in `t`. `more` are
 * settings beside those of the game.
 */
export async function stand(t, game, begun, more = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "spawn-bridge-test-"));
  await pack({ ...(await readSettings(path.join(ROOT, game))), ...more, out });
  const [browser, server] = await Promise.all([Browser.open(), serveStand(out)]);
  t.after(async () => {
    await Promise.all([browser.close(), server.close()]);
    fs.rmSync(out, { recursive: true, force: true });
  });
  const open = async (display = {}, query = "") => {
    const page = await browser.page(display);
    await page.goto(`${server.address}${query}`);
    await page.find(begun);
    await page.wait(300);
    return page;
  };
  return { browser, address: server.address, open, out };
}

/**
 * What a browser is told so that the processor does the work of the graphics card. That can take many seconds, which a
 * browser believes to be a card that hangs, and it would begin anew in the middle of a test.
 */
export const BY_THE_PROCESSOR = [
  "--enable-unsafe-webgpu",
  "--use-webgpu-adapter=swiftshader",
  "--disable-gpu-watchdog",
];
