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
