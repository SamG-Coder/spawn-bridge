// How a finger stays with an element, and when it lets go.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { document } = await import("../../bridge/page/names.js");
const { PageEvent } = await import("../../bridge/page/dom/events.js");
const { layout, Rect } = await import("../../bridge/page/dom/layout.js");
const { states } = await import("../../bridge/page/dom/states.js");
const { point } = await import("../../bridge/page/input/pointer.js");
const { dress, resize, restyle } = await import("../../bridge/page/style/restyle.js");
const { parseSheet } = await import("../../bridge/page/style/sheet.js");

document.screen = { isLocked: false };
dress(document, parseSheet(""));
resize(100, 50);
document.body.innerHTML = '<canvas id="left"></canvas><canvas id="right"></canvas>';
layout.rect = (element) => {
  if (element.id === "left") return new Rect(0, 0, 50, 50);
  if (element.id === "right") return new Rect(50, 0, 50, 50);
  return new Rect(0, 0, 100, 50);
};
restyle();

function touch(type, clientX) {
  const event = new PageEvent(type, { pointerId: 2, pointerType: "touch", button: 0, clientX, clientY: 25 });
  point(event);
  return event.target.id;
}

for (const end of ["pointerup", "pointercancel"]) {
  test(`preventDefault on ${end} still releases a finger`, () => {
    document.addEventListener(end, (event) => event.preventDefault(), { once: true });
    assert.equal(touch("pointerdown", 25), "left");
    assert.equal(touch(end, 75), "left");
    const active = states.active.size;
    // A new finger can have the same pointer id.
    const next = touch("pointerdown", 75);
    touch("pointerup", 75);
    assert.equal(next, "right");
    assert.equal(active, 0);
  });
}
