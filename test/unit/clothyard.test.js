// The rules of the example "Clothyard", which can be played without any page.

import assert from "node:assert/strict";
import { test } from "node:test";
import { chance } from "../../examples/clothyard/game/chance.js";
import { read, written } from "../../examples/clothyard/game/friends.js";
import { EYE, most, Round, Shot, windAt } from "../../examples/clothyard/game/round.js";
import { Aim } from "../../examples/clothyard/game/shoot/aim.js";
import { aimAt, FASTEST, fly, loosed, meets } from "../../examples/clothyard/game/shoot/flight.js";
import { middleOf, pointsFor, ringAt } from "../../examples/clothyard/game/shoot/marks.js";
import { distanceToPath, layout } from "../../examples/clothyard/game/world/layout.js";

const near = (value, wanted, by) => assert.ok(Math.abs(value - wanted) < by, `${value} instead of ${wanted}`);

/** How to aim at the middle of a mark that will have moved until the arrow is there. */
function aimed(plan, index, clock) {
  const stand = plan.stands[index];
  const [x, z] = stand.at;
  const eye = [x, plan.height(x, z) + EYE, z];
  let flight = stand.distance / FASTEST;
  let aim = null;
  for (let tries = 0; tries < 3; tries += 1) {
    const [turn, tilt] = aimAt(eye, middleOf(stand, plan.height, clock + flight), windAt(plan.seed, index));
    aim = { turn: turn - stand.heading, tilt, drawn: 1 };
    const shot = new Shot(plan, index, aim);
    while (!shot.isOver) shot.step(1 / 120, clock + shot.time);
    flight = shot.time;
  }
  return aim;
}

test("a wood is the same for everybody on the same day, and another one tomorrow", () => {
  const [one, same, other] = [layout(5), layout(5), layout(6)];
  assert.deepEqual(one.trees, same.trees);
  assert.notDeepEqual(one.trees, other.trees);
  assert.ok(one.trees.length > 200);
});

test("in the woods of forty days, every mark can be hit", () => {
  for (let day = 20800; day < 20840; day += 1) {
    const plan = layout(day);
    for (const { index, kind } of plan.stands) {
      const shot = new Shot(plan, index, aimed(plan, index, 5));
      while (!shot.isOver) shot.step(1 / 120, 5 + shot.time);
      assert.equal(shot.met.kind, kind, `day ${day}, mark ${index + 1}`);
      assert.ok(shot.met.ring >= 6, `day ${day}, mark ${index + 1}: only ${shot.met.ring}`);
    }
  }
});

test("no tree stands on the way", () => {
  const { trees, path } = layout(9);
  for (const { x, z } of trees) assert.ok(distanceToPath(path, x, z) > 3);
});

test("arrows fall, are slowed by the air and carried by the wind", () => {
  const arrow = { at: [0, 0, 0], speed: loosed(0, 0, 1) };
  fly(arrow, [5, 0], 1);
  assert.ok(arrow.at[1] < -4 && arrow.at[1] > -5);
  assert.ok(-arrow.at[2] > 45 && -arrow.at[2] < FASTEST);
  assert.ok(arrow.at[0] > 0.2 && arrow.at[0] < 1);
  assert.ok(Math.hypot(...loosed(0, 0, 0.4)) < FASTEST * 0.6);
});

test("an arrow flies the same however long a frame takes", () => {
  const [one, many] = [1, 2].map(() => ({ at: [0, 0, 0], speed: loosed(0.1, 0.1, 1) }));
  fly(one, [2, 1], 1);
  for (let frame = 0; frame < 60; frame += 1) fly(many, [2, 1], 1 / 60);
  one.at.forEach((value, axis) => near(many.at[axis], value, 0.01));
});

test("trunks stop arrows", () => {
  const trunk = [0, 0, -10, 0, 8, -10, 0.4];
  near(meets([0, 1, -9], [0, 1, -11], trunk), 0.3, 0.12);
  assert.equal(meets([2, 1, -9], [2, 1, -11], trunk), null);
});

test("rings count from the middle, and far marks count more", () => {
  assert.deepEqual(
    [0, 0.2, 0.3, 0.45, 0.6, 0.7].map((u) => ringAt("butt", u, 0)),
    [10, 8, 6, 4, 2, 0],
  );
  assert.equal(ringAt("man", 0, 0.62), 10);
  assert.equal(ringAt("boar", 0.2, -0.03), 10);
  assert.equal(ringAt("boar", 0, 0.6), 0);
  assert.ok(pointsFor(10, 78) > pointsFor(10, 18));
});

test("a round has eighteen arrows, and nobody gets more points than there are", () => {
  const plan = layout(20814);
  const round = new Round(plan);
  const random = chance(1);
  let clock = 0;
  let loosedArrows = 0;
  while (round.state !== "over" && clock < 400) {
    if (round.state === "aim") {
      const { turn, tilt } = aimed(plan, round.stand, clock);
      round.loose({ turn: turn + (random() - 0.5) * 0.004, tilt, drawn: 1 });
      loosedArrows += 1;
    }
    clock += 1 / 60;
    round.step(1 / 60, 1, clock);
  }
  assert.equal(loosedArrows, 18);
  assert.ok(round.score > most(plan) * 0.6 && round.score <= most(plan), `${round.score} of ${most(plan)}`);
});

test("whoever pulls before the arrow is on the string draws as soon as it is", async (t) => {
  const [window, view] = [new EventTarget(), new EventTarget()];
  Object.assign(globalThis, { window, document: {} });
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const shots = [];
  const aim = new Aim(view, (drawn) => shots.push(drawn));
  const point = (target, kind) => {
    target.dispatchEvent(Object.assign(new Event(kind), { pointerType: "touch", clientX: 5, clientY: 5 }));
  };
  aim.isPlayed = true;
  point(view, "pointerdown");
  aim.step(0.5);
  assert.equal(aim.drawn, 0);
  aim.isAllowed = true;
  for (const seconds of [0, 1]) aim.step(seconds);
  assert.equal(aim.drawn, 1);
  point(window, "pointerup");
  assert.deepEqual(shots, [1]);
  aim.step(1);
  assert.equal(aim.held, null);
});

test("friends read what a player has shown", () => {
  const shot = { number: 3, stand: 4, turn: 0.125, tilt: 0.0625, drawn: 1 };
  const shown = read(written({ stand: 4, turn: 0.1, tilt: -0.2, drawn: 0.5, score: 321, shot }));
  assert.deepEqual(shown.shot, shot);
  assert.equal(shown.score, 321);
  near(shown.turn, 0.1, 0.001);
  near(shown.tilt, -0.2, 0.001);
  assert.equal(read(new Uint8Array(3)), null);
});
