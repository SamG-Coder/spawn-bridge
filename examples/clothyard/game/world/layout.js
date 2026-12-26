// Where everything stands: the way through the wood, the marks, and every tree. Only numbers, no pictures, so tests can
// ask whether each mark can be seen and hit.
//
// This is how archers "roved" in the Middle Ages: shoot at a mark, walk there, and choose the next one from where the
// last one stood.

import { between, chance } from "../chance.js";

/** What there is to shoot at, and how far away, in metres. */
export const MARKS = [
  { kind: "butt", distance: 18 },
  { kind: "shield", distance: 27 },
  { kind: "man", distance: 36 },
  { kind: "boar", distance: 42 },
  { kind: "butt", distance: 60 },
  { kind: "bell", distance: 78 },
];

/** No trunk stands closer than this to the way of an arrow. */
const LANE = 3.1;
/** The same around a mark, some of which are wide. */
const FREE = 6;
/** How far the wood goes on both sides of the way. */
const DEEP = 62;
const TREES = 270;

export function layout(seed) {
  const random = chance(seed);
  const stands = way(random);
  const last = stands.at(-1);
  // The way goes on a little behind the last mark, so that the wood does not end there.
  const path = [...stands.map(({ at }) => at), last.mark];
  const marks = stands.map(({ mark }) => mark);
  const land = { random: chance(seed + 1), path };
  const height = ground(land);
  const plan = { seed, stands, path, height };
  plan.trees = trees(random, path, marks);
  plan.shrubs = scatter(random, path, 150, [4.6, 34], 1.6);
  plan.bracken = scatter(random, path, 1300, [2.1, 26], 0.5);
  plan.rocks = scatter(random, path, 46, [6.5, 28], 2);
  return plan;
}

/** Each stand has the archer at one end and the mark at the other. */
function way(random) {
  let at = [0, 0];
  let heading = 0;
  let side = random() < 0.5 ? -1 : 1;
  return MARKS.map(({ kind, distance }, index) => {
    if (index > 0) heading += side * between(random, 0.35, 0.75);
    side = -side;
    const mark = [at[0] + Math.sin(heading) * distance, at[1] - Math.cos(heading) * distance];
    const stand = { index, kind, distance, heading, at, mark };
    // The archer walks past the mark, on the side to which the way turns next, so that it is out of the picture.
    const [on, across] = [3.4, side * 1.7];
    at = [
      mark[0] + Math.sin(heading) * on + Math.cos(heading) * across,
      mark[1] - Math.cos(heading) * on + Math.sin(heading) * across,
    ];
    return stand;
  });
}

export function distanceToPath(path, x, z) {
  let nearest = Infinity;
  for (let index = 1; index < path.length; index += 1) {
    const [[ax, az], [bx, bz]] = [path[index - 1], path[index]];
    const [dx, dz] = [bx - ax, bz - az];
    const share = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0), 1);
    nearest = Math.min(nearest, Math.hypot(x - ax - dx * share, z - az - dz * share));
  }
  return nearest;
}

/** Hills beside the way. The way itself is nearly flat, or a hill could hide a mark. */
function ground({ random, path }) {
  const waves = Array.from({ length: 5 }, (_, index) => {
    const angle = 2 * Math.PI * random();
    const length = 34 / (index + 1) ** 0.8;
    return { x: Math.cos(angle) / length, z: Math.sin(angle) / length, from: 6 * random(), high: 1.5 / (index + 1) };
  });
  return (x, z) => {
    const rough = waves.reduce((sum, wave) => sum + Math.sin(x * wave.x + z * wave.z + wave.from) * wave.high, 0);
    const away = Math.min(Math.max((distanceToPath(path, x, z) - 2.5) / 16, 0), 1);
    return rough * (0.1 + 0.9 * away * away * (3 - 2 * away)) + away * 1.1;
  };
}

/** A place anywhere along the way, up to `far` metres beside it. */
function beside(random, path, far) {
  const [left, right] = [0, 1].map((axis) => Math.min(...path.map((at) => at[axis])) - far);
  const [wide, deep] = [0, 1].map((axis) => Math.max(...path.map((at) => at[axis])) + far - [left, right][axis]);
  return [left + wide * random(), right + deep * random()];
}

function trees(random, path, marks) {
  const all = [];
  for (let tries = 0; all.length < TREES && tries < 40000; tries += 1) {
    const [x, z] = beside(random, path, DEEP);
    const away = distanceToPath(path, x, z);
    if (away < LANE || away > DEEP) continue;
    if (marks.some((mark) => Math.hypot(mark[0] - x, mark[1] - z) < FREE)) continue;
    const roll = random();
    // Birches like light, so they stand at the way. Oaks and beeches are deeper in the wood.
    const kind = away < 9 && roll < 0.45 ? "birch" : roll < 0.68 ? "beech" : "oak";
    const room = kind === "birch" ? 3 : 5.4;
    if (all.some((other) => Math.hypot(other.x - x, other.z - z) < (room + other.room) / 2)) continue;
    all.push({ kind, x, z, room, turn: 2 * Math.PI * random(), size: between(random, 0.78, 1.18) });
  }
  return all;
}

function scatter(random, path, count, [near, far], room) {
  const all = [];
  for (let tries = 0; all.length < count && tries < count * 30; tries += 1) {
    const [x, z] = beside(random, path, far);
    const away = distanceToPath(path, x, z);
    if (away < near || away > far) continue;
    if (room > 1 && all.some((other) => Math.hypot(other.x - x, other.z - z) < room)) continue;
    all.push({ x, z, turn: 2 * Math.PI * random(), size: between(random, 0.65, 1.25) });
  }
  return all;
}
