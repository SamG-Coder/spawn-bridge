// Everything a player can do with the controls of a page.

import assert from "node:assert/strict";
import { test } from "node:test";
import { stand } from "./helpers.js";

const GAME = "test/pages/gallery";

/** What an element of the game says, asked through the bridge. */
const read = (page, id) =>
  page.evaluate(`import("/bridge/page/browser/window.js").then(({ window }) =>
    window.document.getElementById(${JSON.stringify(id)}).textContent)`);

const placeOf = (page, id) =>
  page.evaluate(`import("/bridge/page/browser/window.js").then(({ window }) =>
    ({ ...window.document.getElementById(${JSON.stringify(id)}).getBoundingClientRect() }))`);

const scrolled = (page) =>
  page.evaluate(`import("/bridge/page/browser/window.js").then(({ window }) =>
    window.document.getElementById("list").scrollTop)`);

test("controls", async (t) => {
  const { open } = await stand(t, GAME, "Pressed 0");
  const [desk, phone] = await Promise.all([open(), open({ touch: true }, "?player=Ben")]);

  await t.test("a button hears of the mouse, and what it stores is there after a reload", async () => {
    await desk.press("Pressed 0");
    await desk.press("Pressed 1");
    assert.equal(await read(desk, "count"), "Pressed 2");
    assert.equal(await read(desk, "over"), "yes");
    await desk.wait(200);
    await desk.evaluate("location.reload()");
    await desk.find("Kept 2");
    await desk.wait(300);
  });

  await t.test("a button that is switched off hears nothing", async () => {
    await desk.press("Off");
    assert.equal(await read(desk, "off"), "Off");
  });

  await t.test("a box can be ticked, and its label ticks it as well", async () => {
    await desk.press("Ticked no");
    assert.equal(await read(desk, "ticked"), "yes");
    await desk.press("Ticked yes");
    assert.equal(await read(desk, "ticked"), "no");
  });

  await t.test("a slider can be dragged", async () => {
    const { left, top, width, height } = await placeOf(desk, "volume");
    const [x, y] = [left + width / 4, top + height / 2];
    await desk.drag([x, y], [x + 40, y]);
    assert.ok(Number(await read(desk, "shown")) > 40);
  });

  await t.test("a field takes what is written, up to its length", async () => {
    await desk.press("Hello");
    await desk.press("css=textarea");
    await desk.type(" there, you");
    await desk.wait(100);
    assert.equal(await read(desk, "echo"), "Hello ther");
    assert.equal(await read(desk, "key"), "none");
  });

  await t.test("keys reach the page", async () => {
    await desk.key("KeyW");
    assert.equal(await read(desk, "key"), "KeyW");
  });

  await t.test("Enter and the space bar press the button that has the focus", async () => {
    const before = Number((await read(desk, "count")).replace("Pressed ", ""));
    await desk.press("Pressed");
    await desk.key("Enter");
    await desk.key("Space");
    assert.equal(await read(desk, "count"), `Pressed ${before + 3}`);
  });

  await t.test("the page hears when it fills the display", async () => {
    await desk.evaluate(`import("/bridge/page/browser/window.js").then(({ window: { document } }) => {
      const say = () => (document.getElementById("key").textContent = String(document.fullscreenElement !== null));
      document.addEventListener("fullscreenchange", say);
      const fill = () => document.body.requestFullscreen();
      document.getElementById("count").addEventListener("click", fill, { once: true });
    })`);
    await desk.press("Pressed");
    await desk.wait(500);
    assert.equal(await read(desk, "key"), "true");
    await desk.evaluate("document.exitFullscreen()");
    await desk.wait(500);
    assert.equal(await read(desk, "key"), "false");
  });

  await t.test("a list moves with the wheel", async () => {
    await desk.wheel("Second", 40);
    await desk.wait(100);
    assert.equal(await scrolled(desk), 40);
  });

  await t.test("a list moves under a finger", async () => {
    const place = await phone.find("Second");
    await phone.drag(place, [place[0], place[1] - 40]);
    assert.ok((await scrolled(phone)) > 25);
  });

  assert.deepEqual([...desk.errors, ...phone.errors], []);
});
