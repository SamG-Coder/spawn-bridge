// Several people in the stand: what each of them receives of the others, and what stays with its player.

import assert from "node:assert/strict";
import { test } from "node:test";
import { stand } from "./helpers.js";

/** Runs a script with the `window` of the game. */
const inGame = (page, script) =>
  page.evaluate(`import("/bridge/page/browser/window.js").then(({ window }) => (${script}))`);

const [SAVE, OWN] = ["bridge/things/save", "bridge/things/own"];

/** The properties of everything on a page that belongs to a player, as "name of the player: name of the property". */
const things = (page) =>
  page.evaluate(`[...stand.world].filter(({ player }) => player)
    .flatMap((thing) => thing.properties.map((name) => thing.player.name + ": " + name))`);

/** What the browser keeps in the place of Spawn, as a text. */
const drawer = (page, name, player) =>
  page.evaluate(`String.fromCharCode(...JSON.parse(localStorage.getItem("spawn-bridge ${name} ${player}") ?? "[]"))`);

test("what players save", async (t) => {
  const { open } = await stand(t, "test/pages/plain", "Dusk");

  await t.test("is there in every room, and nobody else receives it", async () => {
    const [ada, ben] = [await open({}, "?player=Ada"), await open({}, "?player=Ben")];
    await inGame(ada, 'window.localStorage.setItem("best", "7")');
    await ben.until(`[...stand.world].some(({ player }) => player?.name === "Ada")`);
    await ben.wait(200);
    const seen = await things(ben);
    assert.ok(seen.includes(`Ben: ${OWN}`) && seen.includes(`Ada: ${SAVE}`));
    assert.ok(!seen.includes(`Ada: ${OWN}`), seen.join(", "));
    const shown = `[...stand.world].find((one) => one.player?.name === "Ada" && one["${SAVE}"])["${SAVE}"].data`;
    assert.equal(await ben.evaluate(`String.fromCharCode(...${shown})`), "null");
    const other = await open({}, "?player=Ada&room=other");
    assert.equal(await inGame(other, 'window.localStorage.getItem("best")'), "7");
  });

  await t.test("moves off the thing that everybody receives in two visits", async () => {
    const page = await open({}, "?player=Eve");
    // Somebody whom only an older bridge knows.
    await page.evaluate(`localStorage.setItem("spawn-bridge save Cleo", JSON.stringify([...'{"best":"3"}'].map(
      (letter) => letter.charCodeAt(0))))`);
    const first = await open({}, "?player=Cleo");
    assert.equal(await inGame(first, 'window.localStorage.getItem("best")'), "3");
    assert.deepEqual([await drawer(first, "save", "Cleo"), await drawer(first, "own", "Cleo")], [
      '{"best":"3"}\n',
      '{"best":"3"}',
    ]);
    await first.close();
    const second = await open({}, "?player=Cleo&room=other");
    assert.equal(await inGame(second, 'window.localStorage.getItem("best")'), "3");
    assert.equal(await drawer(second, "save", "Cleo"), "null");
  });
});

test("things for sale", async (t) => {
  const { open } = await stand(t, "test/pages/fair", "Fair");

  await t.test("are bought in a window that takes no money here, and are still there later", async () => {
    const page = await open();
    await page.find("Hat: you have 0.");
    await page.press("Buy Hat for 20");
    await page.find("nothing is paid");
    await page.press("Not now");
    assert.ok(await page.says("Hat: you have 0."));
    await page.press("Buy Hat for 20");
    await page.press("css=dialog button");
    await page.find("Hat: you have 1.");
    for (let count = 1; count <= 2; count += 1) {
      await page.press("Buy Tea for 5");
      await page.press("css=dialog button");
      await page.find(`Tea: you have ${count}.`);
    }
    // The game behind the window has heard only of its own buttons.
    assert.ok(await page.says("4 presses"));
    assert.deepEqual(page.errors, []);
    const again = await open({}, "?room=other");
    await again.find("Hat: you have 1.");
    await again.press("Buy Hat for 20");
    assert.match(again.errors.join(), /sold once/);
  });

  await t.test("open their window only during a press", async () => {
    const page = await open({}, "?player=Ben");
    await inGame(page, 'window.host.shop.buy("hat")');
    assert.match(page.errors.join(), /only while a press is being handled/);
    assert.equal(await page.evaluate('document.querySelector("dialog")'), null);
  });

  await t.test("need an account", async () => {
    const page = await open({}, "?player=");
    await page.press("Sign in");
    await page.press("css=dialog button");
    await page.find("Hat: you have 1.");
    assert.equal(await page.evaluate("location.search"), "?player=Ada");
  });
});

test("a visit", async (t) => {
  const { open, browser } = await stand(t, "test/pages/fair", "Fair");
  const invite = `document.querySelector("dialog p")?.textContent`;

  await t.test("leads into a room of one's own, and an invited friend gets there", async () => {
    const [ada, stranger] = [await open(), await open({}, "?player=Cleo")];
    assert.equal(await inGame(ada, "window.host.room.isPrivate()"), false);
    await inGame(ada, "window.host.room.goPrivate() && null").catch(() => {});
    await ada.until(`location.search.includes("room=private-")`);
    await ada.find("Fair");
    assert.deepEqual(await inGame(ada, "[window.host.room.isPrivate(), window.host.room.isInvited()]"), [true, false]);
    // Only a press opens the window. This page has a button for something else, whose listener is borrowed here.
    await inGame(ada, 'void window.document.addEventListener("click", window.host.room.invite, { once: true })');
    await ada.press("Fair");
    const ben = await browser.page();
    await ben.goto(await ada.until(invite));
    await ben.find("Fair");
    assert.deepEqual(await inGame(ben, "[window.host.room.isPrivate(), window.host.room.isInvited()]"), [true, true]);

    const names = (page) => inGame(page, "window.host.room.people().map(({ name }) => name).join()");
    const show = (x) => `void setInterval(() => (window.track ??= window.host.room.track()).show([${x}]), 16)`;
    await Promise.all([inGame(ada, show(3)), inGame(ben, show(4))]);
    const seen = "(window.track.others()[0] ?? {}).numbers";
    await ada.until(`import("/bridge/page/browser/window.js").then(({ window }) => (${seen})?.[0] === 4)`);
    await ben.until(`import("/bridge/page/browser/window.js").then(({ window }) => (${seen})?.[0] === 3)`);
    assert.deepEqual([await names(ada), await names(stranger)], ["Ada,Ben", "Cleo"]);

    await inGame(ben, "window.host.room.leave() && null").catch(() => {});
    await ben.until(`location.search.includes("room=main")`);
    await ben.find("Fair");
    assert.equal(await inGame(ben, "window.host.room.isInvited()"), false);
    await ada.until(`import("/bridge/page/browser/window.js").then(({ window }) => !(${seen}))`);
  });
});
