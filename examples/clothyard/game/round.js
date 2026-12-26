// One round: six marks, three arrows for each, and the way from one to the next. Rules only, no pictures.

import { chance } from "./chance.js";
import { FASTEST, fly, loosed, meets } from "./shoot/flight.js";
import { pointsFor, strike } from "./shoot/marks.js";

export const ARROWS = 3;
export const EYE = 1.62;
/** Seconds that an arrow may fly. */
const LONGEST = 6;

/** The wind at a stand: metres in a second over x and z. The same for everybody who plays this day. */
export function windAt(seed, stand) {
  const random = chance(seed * 31 + stand * 7919);
  const [turn, strength] = [2 * Math.PI * random(), 0.8 + 5.2 * random()];
  return [Math.cos(turn) * strength, Math.sin(turn) * strength];
}

/** Lets an arrow fly until it meets something. Kept apart from the round, because friends' arrows fly as well. */
export class Shot {
  isOver = false;
  /** What it has met: `{ kind, stand?, u?, v?, ring? }`. */
  met = null;
  time = 0;

  constructor(plan, standIndex, { turn, tilt, drawn }, isOwn = true) {
    const stand = plan.stands[standIndex];
    const [x, z] = stand.at;
    this.plan = plan;
    this.stand = stand;
    this.isOwn = isOwn;
    this.wind = windAt(plan.seed, standIndex);
    this.from = [x, plan.height(x, z) + EYE, z];
    this.at = [...this.from];
    this.speed = loosed(stand.heading + turn, tilt, drawn);
    this.trunks = trunksNear(plan, stand);
  }

  /** `clock` is the time of the marks, which move. */
  step(seconds, clock) {
    if (this.isOver) return;
    const before = [...this.at];
    fly(this, this.wind, seconds);
    this.time += seconds;
    const hit = strike(before, this.at, this.stand, this.plan.height, clock);
    if (hit) {
      this.met = { kind: this.stand.kind, ...hit };
      this.#stop(before, hit.share);
      return;
    }
    for (const trunk of this.trunks) {
      const share = meets(before, this.at, trunk);
      if (share === null) continue;
      this.met = { kind: "wood", ring: 0 };
      this.#stop(before, share);
      return;
    }
    if (this.at[1] < this.plan.height(this.at[0], this.at[2]) || this.time > LONGEST) {
      this.met = { kind: "ground", ring: 0 };
      this.#stop(before, 1);
    }
  }

  #stop(before, share) {
    this.at = before.map((value, axis) => value + (this.at[axis] - value) * share);
    this.isOver = true;
  }
}

/** The trunks that an arrow from a stand could meet, turned and moved to where the trees are. */
function trunksNear({ trees, trunks, height }, { at, heading }) {
  if (!trunks) return [];
  const all = [];
  for (const { kind, x, z, turn, size } of trees) {
    const [dx, dz] = [x - at[0], z - at[1]];
    const ahead = dx * Math.sin(heading) - dz * Math.cos(heading);
    if (ahead < -5 || ahead > 125 || Math.abs(dx * Math.cos(heading) + dz * Math.sin(heading)) > 10 + ahead * 0.9)
      continue;
    const low = height(x, z) - 0.06;
    const place = (px, py, pz) => [
      x + (px * Math.cos(turn) + pz * Math.sin(turn)) * size,
      low + py * size,
      z + (pz * Math.cos(turn) - px * Math.sin(turn)) * size,
    ];
    for (const [ax, ay, az, bx, by, bz, radius] of trunks[kind]) {
      if (Math.min(ay, by) * size < 22) all.push([...place(ax, ay, az), ...place(bx, by, bz), radius * size]);
    }
  }
  return all;
}

export class Round {
  stand = 0;
  arrows = ARROWS;
  score = 0;
  hits = [];
  /** "aim", "fly", "walk" or "over". */
  state = "aim";
  /** Seconds in this state. */
  since = 0;
  shot = null;
  number = 0;

  constructor(plan) {
    this.plan = plan;
  }

  get now() {
    return this.plan.stands[this.stand];
  }

  #turn(state) {
    this.state = state;
    this.since = 0;
  }

  loose(aim) {
    if (this.state !== "aim") return null;
    this.arrows -= 1;
    this.number += 1;
    this.shot = new Shot(this.plan, this.stand, aim);
    this.#turn("fly");
    return this.shot;
  }

  /** Whether an arrow is going to hit well enough to be worth watching. */
  foresee(aim, clock) {
    const shot = new Shot(this.plan, this.stand, aim);
    while (!shot.isOver) shot.step(1 / 60, clock + shot.time);
    return (shot.met.ring ?? 0) >= 6 && this.now.distance > 30;
  }

  /** `seconds` is the time of the archer, `slow` how much slower the arrow flies. Returns what has just been hit. */
  step(seconds, slow, clock) {
    this.since += seconds;
    if (this.state === "fly" && !this.shot.isOver) {
      this.shot.step(seconds * slow, clock);
      if (!this.shot.isOver) return null;
      this.since = 0;
      const { ring } = this.shot.met;
      const points = pointsFor(ring, this.now.distance);
      this.score += points;
      this.hits.push(ring);
      return { ...this.shot.met, points };
    }
    if (this.state === "fly" && this.since > 1.5) this.#next();
    if (this.state === "walk" && this.since > this.walking) {
      this.stand += 1;
      this.arrows = ARROWS;
      this.#turn("aim");
    }
    return null;
  }

  /** Seconds that the way to the next stand takes. */
  get walking() {
    return 2.4 + this.now.distance * 0.045;
  }

  #next() {
    if (this.arrows > 0) this.#turn("aim");
    else if (this.stand < this.plan.stands.length - 1) this.#turn("walk");
    else this.#turn("over");
  }
}

/** The most that anybody can reach. */
export const most = (plan) => plan.stands.reduce((sum, { distance }) => sum + ARROWS * pointsFor(10, distance), 0);

export { FASTEST };
