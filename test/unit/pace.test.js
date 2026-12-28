// How many pixels a slower card gets, played with imagined cards.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Pace } from "../../bridge/gpu/pace.js";

/**
 * Plays so many seconds. `takes(share)` returns the milliseconds for a picture that costs this share of a whole one,
 * and `own` are those that the page works.
 */
function plays(pace, seconds, takes, { from = 0, ...how } = {}) {
  let now = from;
  const levels = [];
  while (now < from + 1000 * seconds) {
    now += takes(pace.costs(), now);
    pace.ticks(now, how);
    if (levels.at(-1) !== pace.level) levels.push(pace.level);
  }
  return { now, levels };
}
/** A display of 60 pictures a second before a card that works so long on all pixels. */
const card = (all) => (share) => Math.max(all * share, 1000 / 60);

test("a card that is fast enough keeps all pixels", () => {
  assert.deepEqual(plays(new Pace(), 120, card(12)).levels, [0]);
});

test("a slow card has enough pixels less within two seconds, at once and not in steps", () => {
  const pace = new Pace();
  assert.deepEqual(plays(pace, 2, card(24)).levels, [0, 2]);
  assert.deepEqual(pace.size([2560, 1440]), [2048, 1152]);
  assert.deepEqual(plays(new Pace(), 3, card(60)).levels, [0, 3]);
});

test("it goes up again in steps, tries seldom, and only while the view moves", () => {
  const pace = new Pace();
  let { now } = plays(pace, 3, card(24));
  assert.deepEqual(plays(pace, 60, card(12), { from: now, hides: false }).levels, [2]);
  assert.deepEqual(plays(pace, 60, card(12), { from: now + 60_000 }).levels, [2, 1, 0]);
  const slow = new Pace();
  ({ now } = plays(slow, 3, card(24)));
  const { levels } = plays(slow, 600, card(24), { from: now });
  assert.ok(levels.length <= 13, `${levels.length - 1} changes in ten minutes`);
  assert.equal(slow.level, 2);
});

test("fewer pixels are given back when they do not help", () => {
  const pace = new Pace();
  const { levels } = plays(pace, 15, () => 33);
  assert.deepEqual(levels, [0, 3, 0]);
});

test("a card that gets more to do while pictures are counted is not taken for one that does not help", () => {
  const pace = new Pace();
  const { now } = plays(pace, 0.7, card(12));
  const { levels } = plays(pace, 120, card(75), { from: now });
  assert.equal(levels[0], 0);
  assert.ok(!levels.slice(1).includes(0), `back to all pixels: ${levels}`);
  assert.ok(75 * pace.costs() < 1000 / 28);
});

test("while files come, only a card that is slow by itself has fewer pixels", () => {
  assert.deepEqual(plays(new Pace(), 20, () => 32, { loads: true }).levels, [0]);
  assert.deepEqual(plays(new Pace(), 5, card(45), { loads: true }).levels, [0, 3]);
  assert.deepEqual(plays(new Pace(), 5, card(75), { loads: true }).levels, [0, 4]);
});

/** Milliseconds that a picture takes besides on its way through engine and browser. */
const WAY = 13;
/** On Spawn a picture begins when the one before is there, so page, way and card come one after the other. */
const both = (page, ms, way = WAY) => (share) => page + way + ms * share;

test("a busy processor is no slow card", () => {
  for (const page of [30, 50, 100]) {
    assert.deepEqual(plays(new Pace(), 600, both(page, 10), { own: page }).levels, [0], String(page));
  }
});

test("a slow card is one on a page that works too, and gets fewer pixels once and for all", () => {
  assert.deepEqual(plays(new Pace(), 60, card(75), { own: 10 }).levels, [0, 4]);
  // Its pictures come faster than before, so the share of the page grows with a step that was right.
  assert.deepEqual(plays(new Pace(), 60, card(55), { own: 15 }).levels, [0, 3]);
  for (const ms of [30, 40, 75, 120]) {
    const { levels } = plays(new Pace(), 600, both(40, ms), { own: 40 });
    assert.ok(levels.length <= 3 && levels.every((it, i) => i === 0 || it > levels[i - 1]), `${ms} ms: ${levels}`);
  }
});

test("a step that hardly helps is tried again later and later, from any level", () => {
  const { levels } = plays(new Pace(), 600, both(15, 30), { own: 15 });
  assert.ok(levels.length <= 14, String(levels));
});

test("a page that is quiet again gives back what it was taken for", () => {
  const pace = new Pace();
  let { now, levels } = plays(pace, 1.1, both(9, 10, 2), { own: 9 });
  assert.ok(levels.at(-1) > 0);
  ({ now } = plays(pace, 30, both(40, 10), { from: now, own: 40 }));
  ({ levels } = plays(pace, 120, both(5, 10, 0), { from: now, own: 5 }));
  assert.equal(levels.at(-1), 0);
});

test("loading and other tabs do not count", () => {
  const pace = new Pace();
  let k = 0;
  assert.deepEqual(plays(pace, 60, () => (++k % 50 === 0 ? 180 : k % 211 === 0 ? 4000 : 1000 / 60)).levels, [0]);
});

/** A renderer that can also do with less work for each pixel. */
const lean = () => new Pace({
  widths: [1, 0.9, 0.8, 0.71, 0.6, 0.5, 0.42, 0.35], lean: [0, 0, 0, 0, 1, 1, 2, 2], left: [1, 0.56, 0.4],
});

test("a very slow card comes to thirty pictures a second within three seconds, at once, and stays there", () => {
  const pace = lean();
  const { now, levels } = plays(pace, 3, card(163));
  assert.deepEqual(levels, [0, 5]);
  assert.equal(pace.lean, 1);
  assert.ok(163 * pace.costs() < 1000 / 30);
  assert.deepEqual(plays(pace, 600, card(163), { from: now }).levels, [5]);
});

test("a card that needs more than a gap for each picture is counted too", () => {
  const pace = new Pace();
  assert.deepEqual(plays(pace, 4, card(400)).levels, [0, 7]);
});

test("work is left out for each pixel only when half the pixels are not enough", () => {
  for (const all of [30, 45, 60]) {
    const pace = lean();
    plays(pace, 600, card(all));
    assert.equal(pace.lean, 0, `${all} ms`);
  }
});

test("a card that was busy with something else comes back to all pixels", () => {
  const pace = lean();
  const { now } = plays(pace, 5, card(200));
  assert.ok(pace.lean > 0);
  assert.equal(plays(pace, 60, card(9), { from: now }).levels.at(-1), 0);
});

test("a page that nobody sees is woken once a second, and that is no slow card", () => {
  assert.deepEqual(plays(new Pace(), 60, () => 1000).levels, [0]);
});

test("each level costs less than the one before", () => {
  const pace = lean();
  for (let i = 1; i < 8; i++) assert.ok(pace.costs(i) < pace.costs(i - 1));
});
