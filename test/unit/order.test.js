// The order in which shaders are asked for.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Order } from "../../bridge/gpu/order.js";

const LAST = ["looking glass", "mirrors", "soft mirrors"];

test("a late pass does not run in the first picture, but soon after", (t) => {
  let now = 1000;
  t.mock.method(performance, "now", () => now);
  const times = new Order().late(() => 3);
  assert.equal(times(), 0);
  now += 100;
  assert.equal(times(), 0);
  now += 51;
  assert.equal(times(), 3);
});

test("one of the last is only asked for when nothing else is in the making", () => {
  const order = new Order(LAST, { cores: 16 });
  const times = order.last("looking glass");
  assert.deepEqual([times(), order.asks(false), times()], [0, false, 0]);
  assert.deepEqual([order.asks(true), times()], [true, 1]);
  assert.throws(() => order.last("something else"), /not among the last/);
});

test("the short one stands in until all that it stands for are made", () => {
  const order = new Order(LAST, { cores: 4 });
  const times = order.until("looking glass", "mirrors");
  // With four cores one is made at a time: asked for in one call, and known as made in the next.
  for (const due of [1, 1, 0]) {
    order.asks(true);
    assert.equal(times(), due);
  }
});

test("in the end all are made, and nothing is asked for any more", () => {
  for (const cores of [1, 4, 16, 64]) {
    const order = new Order(LAST, { cores });
    let calls = 0;
    while (!order.areAllMade && calls < 20) calls += Number(order.asks(true)) || 1;
    assert.ok(order.areAllMade);
    assert.equal(order.asks(true), false);
  }
});

test("where all shaders are made first, nothing waits and nothing stands in", () => {
  const order = new Order(LAST);
  order.asksAll();
  assert.ok(order.areAllMade);
  assert.deepEqual([order.last("mirrors")(), order.until("mirrors")(), order.late()()], [1, 0, 1]);
});
