// Sound that a game makes itself, as the browser hears it.

import assert from "node:assert/strict";
import { test } from "node:test";
import { stand } from "./helpers.js";

test("a tone that is worked out sample by sample has no gaps", async (t) => {
  const { open } = await stand(t, "test/pages/hum", "Hum");
  const page = await open();
  await page.press("Hum");
  await page.wait(2000);
  const { off, loud } = await page.evaluate(
    'import("/bridge/page/browser/window.js").then(({ window }) => window.listen())',
  );
  assert.ok(loud > 0.49 && loud < 0.51, `${loud} loud`);
  assert.ok(off < 0.001, `${off} off`);
  assert.deepEqual(page.errors, []);
});
