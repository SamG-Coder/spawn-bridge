// A game on its way to the player: files that a server refuses, and devices for which there is no game.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { stand } from "./helpers.js";

const WORDS = "This game needs a keyboard. Please open it on a computer.";

test("loading", async (t) => {
  const { browser, address, out } = await stand(t, "test/pages/letters", "Letters", { notFor: { phone: WORDS } });
  const { listing } = await import(pathToFileURL(path.join(out, "bridge/files/listing.js")).href);

  await t.test("goes on when a file is refused a few times", async () => {
    const page = await browser.page();
    const refusal = await page.refuse(listing["data/one.txt"][0][0], { times: 2 });
    await page.goto(address);
    await page.find("the first letter has arrived");
    await page.find("so has the second");
    await page.find("69 of 69 bytes");
    assert.equal(refusal.left, 0);
    assert.deepEqual(page.errors, []);
  });

  await t.test("the page starts anew when the game's script is refused", async () => {
    const page = await browser.page();
    const refusal = await page.refuse("/game/letters.js", { times: 1 });
    await page.goto(address);
    await page.find("the first letter has arrived");
    assert.equal(refusal.left, 0);
  });

  await t.test("a device that cannot play loads nothing, and says so", async () => {
    const page = await browser.page({ width: 390, height: 844, touch: true });
    await page.send("Emulation.setUserAgentOverride", { userAgent: "Test", platform: "iPhone" });
    await page.goto(address);
    await page.find(WORDS);
    await page.wait(300);
    assert.ok(!(await page.says("Letters")));
    const loaded = await page.evaluate("performance.getEntriesByType('resource').map(({ name }) => name)");
    assert.deepEqual(loaded.filter((name) => /^[/](game|files)[/]/.test(new URL(name).pathname)), []);
  });
});
