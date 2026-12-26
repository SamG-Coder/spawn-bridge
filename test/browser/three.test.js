// A scene of Three.js. The stand cannot run the engine's shaders, so what is tested here is everything around them.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compare, serveFolder } from "../../testing/index.js";
import { stand } from "./helpers.js";

const GAME = "test/pages/three";

test("a scene of Three.js", async (t) => {
  const { browser, open } = await stand(t, GAME, "Drawn");
  const original = await serveFolder(path.join(fileURLToPath(new URL("../..", import.meta.url)), GAME));
  t.after(() => original.close());
  const [here, there] = await Promise.all([open(), browser.page()]);
  await there.goto(original.address);
  await there.find("Drawn");
  await there.wait(300);

  await t.test("lies behind the page, with the page's canvases on it", async () => {
    const pictures = await Promise.all([there.screenshot(), here.screenshot()]);
    assert.ok((await compare(there, ...pictures)).share < 0.02);
  });

  await t.test("a button above it can be pressed, although the body has no height", async () => {
    await here.press("Move the sun");
    await here.find("Moved");
  });

  assert.deepEqual(here.errors, []);
});
