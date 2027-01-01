// Which canvas of the page the card shows without a copy.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { document } = await import("../../bridge/page/names.js");
const { stage } = await import("../../bridge/page/stage.js");

test("the first canvas of the page that lets nothing shine through is painted on the stage", () => {
  document.body.innerHTML = "<canvas></canvas><canvas></canvas><canvas></canvas>";
  const [clear, first, second] = document.body.children;
  // One that is not in the page is for the game alone, such as a picture that is used again and again.
  const loose = document.createElement("canvas");
  loose.getContext("2d", { alpha: false });
  assert.notEqual(loose.surface, stage);
  // Through this one the page can be seen, so the picture has to be put together.
  clear.getContext("2d");
  assert.notEqual(clear.surface, stage);
  Object.assign(first, { width: 640, height: 360 });
  first.getContext("2d", { alpha: false });
  assert.equal(first.surface, stage);
  assert.deepEqual([stage.width, stage.height], [640, 360]);
  first.width = 320;
  assert.equal(stage.width, 320);
  second.getContext("2d", { alpha: false });
  assert.notEqual(second.surface, stage);
});
