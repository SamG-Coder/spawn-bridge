// When a game may begin: not before what has been saved is there.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { Player } = await import("../../bridge/player.js");
const { localStorage, remember } = await import("../../bridge/page/browser/storage.js");

const [SAVE, OWN] = ["bridge/things/save", "bridge/things/own"];
const bytes = (text) => [...new TextEncoder().encode(text)];
const textOf = ({ data }) => new TextDecoder().decode(Uint8Array.from(data));

let things = [];
globalThis.me = { name: "Ada" };
globalThis.having = (...names) => things.filter((thing) => names.every((name) => thing[name]));
time.now = 1;

const common = (text) => {
  return { player: me, "bridge/things/keys": {}, "bridge/things/room": {}, [SAVE]: { data: bytes(text) } };
};
const alone = (text) => ({ player: me, [OWN]: { data: bytes(text) } });
const looks = () => new Player({ arrives() {}, settles: remember });

test("whoever has no thing of their own waits a moment, and if it comes with something later, all begins anew", (t) => {
  const rejoin = t.mock.method(room, "rejoin", () => {});
  const player = looks();
  assert.equal(player.find(10), false);
  things = [common('{"best":"1"}'), { ...alone('{"best":"0"}'), player: { name: "Ben" } }];
  assert.deepEqual([player.find(20), player.find(21), player.find(22.5)], [false, false, true]);
  assert.equal(localStorage.getItem("best"), "1");
  things.push(alone('{"best":"2"}'));
  player.find(23);
  assert.equal(rejoin.mock.callCount(), 1);
  localStorage.setItem("best", "5");
  assert.deepEqual([textOf(things[0][SAVE]), textOf(things[2][OWN])], ["null", '{"best":"2"}']);
});

test("whoever has saved on their own thing never begins without it", () => {
  const player = looks();
  things = [common("null")];
  assert.deepEqual([player.find(30), player.find(40), player.find(50)], [false, false, false]);
  things.push(alone('{"best":"3"}'));
  assert.equal(player.find(51), true);
});

test("in another room the things of that room count", () => {
  const heard = [];
  const player = new Player({ arrives: (thing) => heard.push(thing), settles: (...both) => heard.push(both) });
  const [first, second] = [[common("null"), alone("{}")], [common("null"), alone("{}")]];
  things = first;
  player.find(1);
  me = { name: "Ada" };
  things = [];
  assert.equal(player.find(2), false);
  things = second.map((thing) => Object.assign(thing, { player: me }));
  assert.equal(player.find(3), true);
  assert.deepEqual(heard, [first[0], first, null, second[0], second]);
});
