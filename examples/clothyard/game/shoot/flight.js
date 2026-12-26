// How an arrow flies. Real numbers: a war bow sends an arrow off at about 55 metres in a second.

export const FASTEST = 56;
export const GRAVITY = 9.81;
/** How much the air slows an arrow, for each metre of its way. */
const DRAG = 0.0032;
const STEP = 1 / 240;

/** Moves an arrow by some seconds. The air moves as well: `wind` is in metres in a second, over x and z. */
export function fly(arrow, wind, seconds) {
  const { at, speed } = arrow;
  for (let left = seconds; left > 1e-9; left -= STEP) {
    const step = Math.min(left, STEP);
    const [x, y, z] = [speed[0] - wind[0], speed[1], speed[2] - wind[1]];
    const drag = DRAG * Math.hypot(x, y, z);
    speed[0] -= x * drag * step;
    speed[1] -= (y * drag + GRAVITY) * step;
    speed[2] -= z * drag * step;
    for (let axis = 0; axis < 3; axis += 1) at[axis] += speed[axis] * step;
  }
}

/** Where a way from `from` to `to` meets a capsule `[ax, ay, az, bx, by, bz, radius]`: a share of the way, or null. */
export function meets(from, to, capsule) {
  const radius = capsule[6];
  const way = to.map((value, axis) => value - from[axis]);
  const parts = Math.max(1, Math.ceil(Math.hypot(...way) / (radius * 0.4)));
  for (let part = 0; part <= parts; part += 1) {
    const share = part / parts;
    const place = from.map((value, axis) => value + way[axis] * share);
    if (distanceToLine(place, capsule) < radius) return share;
  }
  return null;
}

function distanceToLine(place, [ax, ay, az, bx, by, bz]) {
  const line = [bx - ax, by - ay, bz - az];
  const own = [place[0] - ax, place[1] - ay, place[2] - az];
  const dot = own[0] * line[0] + own[1] * line[1] + own[2] * line[2];
  const share = Math.min(Math.max(dot / (line[0] ** 2 + line[1] ** 2 + line[2] ** 2 || 1), 0), 1);
  return Math.hypot(own[0] - line[0] * share, own[1] - line[1] * share, own[2] - line[2] * share);
}

/** The speed of an arrow that leaves with `turn` and `tilt`, drawn from 0 to 1. A half drawn bow is much weaker. */
export function loosed(turn, tilt, drawn) {
  const speed = FASTEST * (0.3 + 0.7 * drawn);
  return [Math.sin(turn) * Math.cos(tilt) * speed, Math.sin(tilt) * speed, -Math.cos(turn) * Math.cos(tilt) * speed];
}

/** How to aim so that an arrow meets a place: `[turn, tilt]`. Tries, looks where it went, and corrects. */
export function aimAt(from, to, wind, drawn = 1) {
  const [dx, dy, dz] = to.map((value, axis) => value - from[axis]);
  const far = Math.hypot(dx, dz);
  let [turn, tilt] = [Math.atan2(dx, -dz), Math.atan2(dy, far)];
  for (let tries = 0; tries < 8; tries += 1) {
    const arrow = { at: [...from], speed: loosed(turn, tilt, drawn) };
    while (Math.hypot(arrow.at[0] - from[0], arrow.at[2] - from[2]) < far && arrow.at[1] > from[1] - 60) {
      fly(arrow, wind, 1 / 240);
    }
    const [x, , z] = arrow.at.map((value, axis) => value - from[axis]);
    turn += Math.atan2(dx, -dz) - Math.atan2(x, -z);
    tilt += Math.atan2(to[1] - arrow.at[1], far);
  }
  return [turn, tilt];
}
