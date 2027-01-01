// How a finger stays with an element, and when it lets go.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { document } = await import("../../bridge/page/names.js");
const { PageEvent } = await import("../../bridge/page/dom/events.js");
const { layout, Rect } = await import("../../bridge/page/dom/layout.js");
const { states } = await import("../../bridge/page/dom/states.js");
const { point, tellLate } = await import("../../bridge/page/input/pointer.js");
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

// Browsers make no click of a finger that has strayed, and some tell of none at all.
for (const [name, { strays = 0, tells = false, leaves = false, off = false, clicks }] of Object.entries({
  "a finger that strays within a button presses it": { strays: 20, clicks: 1 },
  "a click the browser tells of is not told twice": { tells: true, clicks: 1 },
  "a finger that leaves the button does not press it": { leaves: true, clicks: 0 },
  "a button that is switched off is not pressed": { strays: 20, off: true, clicks: 0 },
})) {
  test(name, () => {
    document.body.innerHTML = '<button id="left">Play</button><canvas id="right"></canvas>';
    restyle();
    const button = document.getElementById("left");
    button.disabled = off;
    const heard = [];
    for (const type of ["mousedown", "mouseup", "click"]) button.addEventListener(type, () => heard.push(type));
    const at = leaves ? 75 : 25 + strays;
    touch("pointerdown", 25);
    if (strays || leaves) touch("pointermove", at);
    touch("pointerup", at);
    const mouse = () => ["mousedown", "mouseup", "click"].forEach((type) => touchMouse(type, at));
    if (tells) mouse();
    for (let frame = 0; frame < 10; frame += 1) tellLate();
    assert.equal(heard.filter((type) => type === "click").length, clicks);
    // What comes even later is the same press.
    if (!tells && clicks) mouse();
    assert.deepEqual(heard, clicks ? ["mousedown", "mouseup", "click"] : []);
  });
}

test("a button answers after the page has prevented a press somewhere else", () => {
  document.body.innerHTML = '<button id="left">Once more</button><canvas id="right"></canvas>';
  restyle();
  let clicks = 0;
  document.getElementById("left").addEventListener("click", () => (clicks += 1));
  document.getElementById("right").addEventListener("pointerdown", (event) => event.preventDefault());
  // Browsers tell of no `mousedown` then, some not even of the next one.
  const press = (at) => ["pointerdown", "pointerup", "click"].forEach((type) => touchMouse(type, at));
  press(75);
  press(25);
  assert.equal(clicks, 1);
});

function touchMouse(type, clientX) {
  point(new PageEvent(type, { pointerId: 2, pointerType: "touch", button: 0, clientX, clientY: 25 }));
}
