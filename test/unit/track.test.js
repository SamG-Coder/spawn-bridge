// The others in a room: how they move between two signs, and what is taken from somebody else's device.

import assert from "node:assert/strict";
import { test } from "node:test";
import "./engine.js";

const { Track } = await import("../../bridge/net/track.js");
const { plainName } = await import("../../bridge/net/names.js");

/** Two players in a room with a clock that the test moves. Signs take `delay(count)` milliseconds to the other. */
function room({ delay = () => 90, versions = [1, 1], angles = [] } = {}) {
  let now = 1000;
  const [signs, coming] = [new Map(), []];
  const all = ["ada", "ben"].map((id, index) => {
    const own = {
      people: () => ["ada", "ben"].map((one) => ({ id: one, name: one })),
      me: () => id,
      show: (bytes) => coming.push({ id, bytes, at: now + delay(coming.length) }),
      look: (one) => signs.get(one) ?? null,
    };
    // No two clocks show the same.
    return new Track(own, { version: versions[index], angles, clock: () => now + 5e6 * index });
  });
  const pass = (milliseconds, each = () => {}) => {
    for (const end = now + milliseconds; now < end; now += 10) {
      while (coming[0]?.at <= now) {
        const { id, bytes } = coming.shift();
        signs.set(id, bytes.length > 0 ? bytes : null);
      }
      each(now);
    }
  };
  return { ada: all[0], ben: all[1], pass, coming, signs };
}

test("somebody who walks evenly is seen walking evenly, although signs take now longer and now shorter", () => {
  const { ada, ben, pass, coming } = room({ delay: (count) => 80 + 40 * (count % 3) });
  const seen = [];
  pass(3000, (now) => {
    ada.show([now / 1000, 5]);
    const [other] = ben.others();
    if (now > 2000) seen.push(other.numbers[0] - now / 1000);
  });
  const [least, most] = [Math.min(...seen), Math.max(...seen)];
  // The signs themselves are up to 80 ms apart from each other.
  assert.ok(most - least < 0.03, `${least} to ${most}`);
  assert.ok(least > -0.3, `${-least} s behind`);
  assert.ok(coming.length < 4);
});

test("whoever stands still shows it rarely, and does not glide for long when they walk on", () => {
  const { ada, ben, pass } = room();
  let count = 0;
  const own = { people: () => [], me: () => "", show: () => (count += 1), look: () => null };
  const still = new Track(own, { clock: () => time });
  let time = 0;
  for (; time < 5000; time += 10) still.show([1, 2]);
  assert.equal(count, 10);
  pass(1200, () => ada.show([0]));
  const started = [];
  pass(500, (now) => {
    ada.show([1]);
    if (ben.others()[0].numbers[0] > 0) started.push(now);
    if (ben.others()[0].numbers[0] === 1 && !started.done) started.done = now;
  });
  assert.ok(started.done - started[0] <= 80, `${started.done - started[0]} ms`);
});

test("angles turn the short way round", () => {
  const { ada, ben, pass } = room({ angles: [0] });
  pass(500, () => ada.show([3.1]));
  let farthest = 0;
  pass(500, () => {
    ada.show([-3.1]);
    const [angle] = ben.others()[0].numbers;
    farthest = Math.max(farthest, Math.abs(Math.abs(angle) - Math.PI));
  });
  assert.ok(farthest < 0.05);
});

test("another version, bytes that mean nothing and silence are nobody", () => {
  const strange = room({ versions: [2, 1] });
  strange.pass(300, () => strange.ada.show([1]));
  assert.deepEqual(strange.ben.others(), []);

  const { ada, ben, pass, signs } = room();
  pass(300, () => ada.show([1], Uint8Array.of(7, 8)));
  assert.deepEqual(ben.others(), [{ id: "ada", name: "ada", numbers: [1], more: Uint8Array.of(7, 8) }]);
  const whole = signs.get("ada");
  const noNumber = whole.slice();
  new DataView(noNumber.buffer).setFloat32(12, NaN, true);
  for (const bytes of [Uint8Array.of(1, 0, 9), whole.slice(0, 14), noNumber]) {
    signs.set("ada", bytes);
    assert.deepEqual(ben.others(), []);
  }
  signs.set("ada", whole.slice());
  assert.equal(ben.others().length, 1);
  pass(9000);
  assert.equal(ben.others().length, 1);
  pass(1500);
  assert.equal(ben.others().length, 0);
});

test("whoever hides is gone at once, and may come back", () => {
  const { ada, ben, pass } = room();
  pass(300, () => ada.show([1]));
  ada.hide();
  pass(100);
  assert.deepEqual(ben.others(), []);
  pass(200, () => ada.show([4]));
  assert.deepEqual(ben.others()[0].numbers, [4]);
});

test("a name is one line of plain text", () => {
  assert.equal(plainName("  Ada\n\tLovelace "), "Ada Lovelace");
  assert.equal(plainName("a\u202eb\u200bc\u0000d"), "abcd");
  assert.equal(plainName("<b>x</b>"), "<b>x</b>");
  // Joined signs stay together.
  assert.equal(plainName("\u{1f469}\u200d\u{1f680}"), "\u{1f469}\u200d\u{1f680}");
  assert.equal([...plainName("\u{1f600}".repeat(1e5))].length, 40);
  for (const name of [undefined, 7, "", " \n", "\u200b\u202e", "\u200d"]) assert.equal(plainName(name), "");
});
