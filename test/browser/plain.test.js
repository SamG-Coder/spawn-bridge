// A page with next to nothing on it: its ground, and what is to be read when it breaks.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compare, serveFolder } from "../../testing/index.js";
import { stand } from "./helpers.js";

const GAME = "test/pages/plain";

test("a plain page", async (t) => {
  const { browser, open } = await stand(t, GAME, "Dusk");
  const original = await serveFolder(path.join(fileURLToPath(new URL("../..", import.meta.url)), GAME));
  t.after(() => original.close());
  const [here, there] = await Promise.all([open(), browser.page()]);
  await there.goto(original.address);

  const difference = async () => {
    const pictures = await Promise.all([there.screenshot(), here.screenshot()]);
    return (await compare(there, ...pictures)).share;
  };

  await t.test("the ground of the body covers the display", async () => {
    assert.ok((await difference()) < 0.01);
  });

  await t.test("and does so when it changes", async () => {
    for (const page of [here, there]) {
      await page.press("Dusk");
      await page.point([600, 600]);
      await page.wait(200);
    }
    assert.ok((await difference()) < 0.01);
  });

  await t.test("players can read why there is no game", async () => {
    await here.press("Stop");
    await here.find("49 The page has stopped");
  });
});
