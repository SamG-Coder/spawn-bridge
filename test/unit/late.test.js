// Scripts that are loaded later, and what happens if they do not arrive.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { late } = await import("../../bridge/files/late.js");

const settle = () => new Promise(setImmediate);

/** Calls `late(load)` with a clock and a room that only this test has, and says what became of it. */
function begin(context, load) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const rejoin = context.mock.method(room, "rejoin", () => {});
  context.mock.method(console, "error", () => {});
  const state = { isBack: false, script: null, joined: () => rejoin.mock.callCount() };
  late(load).then((script) => Object.assign(state, { isBack: true, script }));
  state.wait = async (seconds) => {
    await settle();
    context.mock.timers.tick(seconds * 1000);
    await settle();
  };
  return state;
}

test("a script that arrives is handed on, and the page stays", async (context) => {
  const script = { ready: true };
  const state = begin(context, async () => script);
  await state.wait(60);
  await state.wait(60);
  assert.equal(state.script, script);
  assert.equal(state.joined(), 0);
});

test("the page starts anew if a script is refused", async (context) => {
  const state = begin(context, () => Promise.reject(new Error("400")));
  await state.wait(0);
  assert.equal(state.joined(), 0);
  await state.wait(5);
  assert.equal(state.joined(), 1);
  // Whoever waits for the script must not go on without it.
  assert.equal(state.isBack, false);
});

test("the page starts anew if a script never comes", async (context) => {
  const state = begin(context, () => new Promise(() => {}));
  await state.wait(10);
  assert.equal(state.joined(), 0);
  await state.wait(15);
  await state.wait(5);
  assert.equal(state.joined(), 1);
  assert.equal(state.isBack, false);
});
