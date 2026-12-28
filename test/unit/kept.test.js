// What a player has saved, on its way from the thing that everybody receives to the one that is for the player alone.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { bytesOf, isOwn, placeOf, textOf } = await import("../../bridge/page/browser/kept.js");
const { localStorage, remember } = await import("../../bridge/page/browser/storage.js");

const [SAVE, OWN] = ["bridge/things/save", "bridge/things/own"];
const ADA = { name: "Ada" };

/** The two things of a player as Spawn sends them: always other objects, with what has reached it. */
const common = (text = "") => ({ player: ADA, [SAVE]: { data: [...bytesOf(text)] } });
const alone = (text = "") => ({ player: ADA, [OWN]: { data: [...bytesOf(text)] } });
const says = (...things) => things.map((thing) => textOf((thing[SAVE] ?? thing[OWN]).data));

test("whoever has never played before saves where nobody else looks", () => {
  const [shown, own] = [common(), alone()];
  assert.equal(isOwn(shown), false);
  assert.equal(placeOf(shown, own), own[OWN]);
  assert.deepEqual(says(shown, own), ["null", ""]);
  // From now on nobody begins before their own thing is there.
  assert.equal(isOwn(shown), true);
});

test("an old save is copied at one start, and leaves the common thing at the next", () => {
  const [shown, own] = [common('{"a":"1"}'), alone()];
  const place = placeOf(shown, own);
  assert.equal(place, own[OWN]);
  assert.deepEqual(says(shown, own), ['{"a":"1"}\n', '{"a":"1"}']);
  assert.equal(isOwn(shown), true);
  place.data = bytesOf('{"a":"2"}');
  const [later, back] = [common(says(shown)[0]), alone(says(own)[0])];
  assert.equal(placeOf(later, back), back[OWN]);
  assert.deepEqual(says(later, back), ["null", '{"a":"2"}']);
});

test("wherever the move is broken off, the save is still there", () => {
  const [old, copied] = ['{"a":"1"}', '{"a":"1"}\n'];
  for (const [first, second, wanted] of [
    // Neither has reached Spawn, only the mark, or only the copy.
    [old, "", old],
    [copied, "", old],
    [old, old, old],
    // The second start was the last one that anybody heard of.
    [copied, '{"a":"2"}', '{"a":"2"}'],
    ["null", '{"a":"2"}', '{"a":"2"}'],
  ]) {
    const place = placeOf(common(first), alone(second));
    assert.deepEqual(JSON.parse(textOf(place.data)), JSON.parse(wanted), `${first} and ${second}`);
  }
});

test("a save stays where it is if there is nowhere to go, or no room for two of them", () => {
  const shown = common('{"a":"1"}');
  assert.equal(placeOf(shown, null), shown[SAVE]);
  const large = common(JSON.stringify({ a: "x".repeat(1_000_000) }));
  const own = alone();
  assert.equal(placeOf(large, own), large[SAVE]);
  assert.deepEqual([own[OWN].data.length, isOwn(large)], [0, false]);
});

test("a game finds its old save, in another room as well", (t) => {
  const rejoin = t.mock.method(room, "rejoin", () => {});
  const [shown, own] = [common('{"best":"7"}'), alone()];
  remember(shown, own);
  assert.equal(localStorage.getItem("best"), "7");
  localStorage.setItem("best", "8");
  assert.deepEqual(says(shown, own), ['{"best":"7"}\n', '{"best":"8"}']);
  // In the next room there are other things. What was stored last had not got to Spawn yet.
  const [there, mine] = [common('{"best":"7"}\n'), alone('{"best":"7"}')];
  remember(there, mine);
  assert.equal(localStorage.getItem("best"), "8");
  assert.deepEqual(says(there, mine), ["null", '{"best":"8"}']);
  assert.equal(rejoin.mock.callCount(), 0);
});

test("somebody else's things are never written to", (t) => {
  const rejoin = t.mock.method(room, "rejoin", () => {});
  const [shown, own] = [{ ...common("null"), player: "Ben" }, { ...alone('{"best":"3"}'), player: "Ben" }];
  remember(shown, own);
  localStorage.setItem("best", "9");
  assert.deepEqual([rejoin.mock.callCount(), ...says(shown, own)], [1, "null", '{"best":"3"}']);
});
