// The marks as rules: how each one moves, and what a hit is worth. How they look is in `../world/things.js`.

/** How each mark hangs or stands. `high` is its middle above the ground, `half` how far its board goes. */
export const KINDS = {
  butt: { high: 1.15, rings: 0.61, name: "the straw butt" },
  shield: { high: 1.9, rings: 0.44, name: "the swinging shield" },
  man: { high: 1.3, name: "the straw man" },
  boar: { high: 0.62, name: "the running boar" },
  bell: { high: 3.1, rings: 0.34, name: "the bell" },
};

/** Where the middle of a mark is, and how it is turned: `side` metres across, `swing` in radians. */
export function moved(kind, time) {
  if (kind === "shield") return { side: 0, swing: Math.sin(time * 1.5) * 0.42 };
  if (kind === "boar") return { side: Math.sin(time * 0.62) * 3.1, swing: Math.sin(time * 7) * 0.03 };
  if (kind === "bell") return { side: 0, swing: Math.sin(time * 1.1) * 0.05 };
  return { side: 0, swing: 0 };
}

/** Everything that swings hangs from this height above its own middle. */
const ROPE = 1.5;

/** The middle of a mark in the world. `stand` comes from the layout. */
export function middleOf(stand, height, time) {
  const { high } = KINDS[stand.kind];
  const { side, swing } = moved(stand.kind, time);
  const across = side + Math.sin(swing) * ROPE;
  const [x, z] = [stand.mark[0] + Math.cos(stand.heading) * across, stand.mark[1] + Math.sin(stand.heading) * across];
  return [x, height(...stand.mark) + high + (1 - Math.cos(swing)) * ROPE, z];
}

/** What a hit is worth, `u` metres right of the middle and `v` above it: 10 in the middle, 0 for a miss. */
export function ringAt(kind, u, v) {
  const { rings } = KINDS[kind];
  if (rings) {
    const away = Math.hypot(u, v) / rings;
    return away > 1 ? 0 : 10 - 2 * Math.min(Math.floor(away * 5), 4);
  }
  if (kind === "man") {
    if (Math.hypot(u, v - 0.62) < 0.15) return 10;
    if (Math.abs(u) < 0.25 && v > -0.42 && v < 0.46) return Math.hypot(u, v - 0.12) < 0.13 ? 10 : 6;
    return Math.abs(v - 0.3) < 0.07 && Math.abs(u) < 0.62 ? 4 : 0;
  }
  // The boar runs to the right. Its heart is behind the shoulder.
  const body = Math.hypot(u / 0.62, v / 0.34);
  if (body < 1) return Math.hypot(u - 0.2, v + 0.03) < 0.12 ? 10 : 6;
  return Math.hypot((u - 0.66) / 0.24, (v + 0.02) / 0.19) < 1 ? 4 : 0;
}

/** Points: the ring, once for every ten metres. So the bell far away is worth more than the butt in front of you. */
export const pointsFor = (ring, distance) => Math.round((ring * distance) / 10);

/** Where the way of an arrow goes through the board of a mark: `{ share, u, v, ring }`, or null. */
export function strike(from, to, stand, height, time) {
  const middle = middleOf(stand, height, time);
  const [fx, fz] = [Math.sin(stand.heading), -Math.cos(stand.heading)];
  const before = (from[0] - middle[0]) * fx + (from[2] - middle[2]) * fz;
  const after = (to[0] - middle[0]) * fx + (to[2] - middle[2]) * fz;
  if (before > 0 || after < 0 || before === after) return null;
  const share = before / (before - after);
  const [x, y, z] = from.map((value, axis) => value + (to[axis] - value) * share - middle[axis]);
  const { swing } = moved(stand.kind, time);
  const across = x * Math.cos(stand.heading) + z * Math.sin(stand.heading);
  const u = across * Math.cos(swing) + y * Math.sin(swing);
  const v = y * Math.cos(swing) - across * Math.sin(swing);
  const ring = ringAt(stand.kind, u, v);
  return ring > 0 ? { share, u, v, ring } : null;
}
