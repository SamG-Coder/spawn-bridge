// What a game hears of the things for sale.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { openShop } = await import("../../bridge/net/shop.js");

const GOODS = { hat: { name: "Straw hat", price: 20 }, tea: { name: "Tea", price: 5, once: false } };

test("a shop says what is for sale, and what belongs to the player by now", (t) => {
  t.after(() => (globalThis.me = undefined));
  const shop = openShop(GOODS);
  const owned = () => shop.things().map((thing) => thing.owned);
  assert.deepEqual(shop.things()[0], { id: "hat", name: "Straw hat", price: 20, owned: null });
  globalThis.me = { guest: true };
  assert.deepEqual([shop.isGuest(), ...owned()], [true, null, null]);
  globalThis.me = { guest: false, owns: [] };
  assert.deepEqual([shop.isGuest(), ...owned()], [false, 0, 0]);
  // Something that the game does not sell any more is no reason to stumble.
  me.owns = ["tea", "hat", "tea", "scarf"];
  assert.deepEqual(owned(), [1, 2]);
});

test("a shop opens the windows of Spawn, and only for what it has", (t) => {
  const opened = [];
  globalThis.open = (address) => opened.push(address);
  t.after(() => delete globalThis.open);
  const shop = openShop(GOODS);
  shop.buy("hat");
  shop.signIn();
  assert.throws(() => shop.buy("toString"), /not for sale/);
  assert.deepEqual(opened, ["spawn:buy/hat", "spawn:signin"]);
});
