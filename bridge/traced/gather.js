// Fills the probes of `around.js`: each sends some rays all around and keeps the mean of many rounds. A few of them
// have their turn in each picture. Their light comes from what the others have found so far, so that it goes around
// corners.

import { PROBE } from "./around.js";
import { CLEAR } from "./rays.js";

/** How many probes there are, and how many have their turn now. The renderer says so. */
export const probes = { count: 0, now: 0 };

export const buffers = { tracedProbes: () => Math.max(probes.count, 1) * PROBE * 4 };

export const passes = [{ label: "traced gather", shader: "tracedGathers", count: () => probes.now }];

export const shader = `
var<storage, read_write> tracedProbes: array<vec4u>;
const TRACED_RAYS = 48u;

@compute @workgroup_size(8) fn tracedGathers(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= tracedView.probesNow || tracedView.probes == 0u) { return; }
  let i = (tracedView.probesFrom + id.x) % tracedView.probes;
  let count = tracedView.gridCount;
  let cell = vec3u(i % count.x, (i / count.x) % count.y, i / (count.x * count.y));
  let at = tracedProbeAt(cell);
  // The same ways for all probes of a round: then all are wrong alike, which nobody sees, and not each by itself.
  let dice = tracedChance(vec2u(tracedView.probesRound, 7u), 0u);
  let longest = 2.0 * tracedView.gridStep;
  var ways: array<vec3f, TRACED_RAYS>;
  var fars: array<f32, TRACED_RAYS>;
  var mean = vec3f(0.0);
  var x = vec3f(0.0);
  var y = vec3f(0.0);
  var z = vec3f(0.0);
  var within = 0.0;
  for (var k = 0u; k < TRACED_RAYS; k++) {
    // Evenly over the ball, along a spiral that lies differently each time.
    let high = 1.0 - 2.0 * (f32(k) + dice.x) / f32(TRACED_RAYS);
    let angle = 2.0 * TRACED_PI * fract(f32(k) * 0.61803399 + dice.y);
    let round = vec3f(sqrt(max(1.0 - high * high, 0.0)) * vec2f(cos(angle), sin(angle)), high);
    let turn = tracedView.probesRound % 3u;
    let way = select(select(round.zxy, round.yzx, turn == 1u), round, turn == 0u);
    var light: vec3f;
    var far = longest;
    let hit = tracedWalk(at, way, TRACED_FAR, ${CLEAR}u, false);
    if (hit.face == TRACED_NONE) {
      light = tracedSky(way, false);
    } else {
      let s = tracedSurface(hit, way, 0.1 * hit.t);
      far = min(hit.t, longest);
      if (s.isBack) {
        // The probe lies in something solid, or behind the only side of a wall.
        within += 1.0;
        light = vec3f(0.0);
        far *= 0.2;
      } else {
        let straight = tracedStraight(s, -way, vec4f(tracedDice(vec2u(i, k), tracedView.number), dice)).matte;
        light = s.glow + s.colour * (straight / TRACED_PI + 0.96 * tracedAround(s.at, s.n, -way));
      }
    }
    light = tracedSound(light);
    ways[k] = way;
    fars[k] = far;
    mean += light;
    x += light * way.x;
    y += light * way.y;
    z += light * way.z;
  }
  let one = 1.0 / f32(TRACED_RAYS);
  let probe = TRACED_PROBE * i;
  let rounds = min(bitcast<f32>(tracedProbes[probe].w), tracedView.probesMost);
  let fresh = 1.0 / (rounds + 1.0);
  let open = 1.0 - smoothstep(0.15, 0.3, within * one);
  let was = array<vec4f, 4>(bitcast<vec4f>(tracedProbes[probe]), bitcast<vec4f>(tracedProbes[probe + 1u]),
    bitcast<vec4f>(tracedProbes[probe + 2u]), bitcast<vec4f>(tracedProbes[probe + 3u]));
  tracedProbes[probe] = bitcast<vec4u>(vec4f(mix(was[0].rgb, mean * one, fresh), rounds + 1.0));
  tracedProbes[probe + 1u] = bitcast<vec4u>(vec4f(mix(was[1].rgb, x * one, fresh), open));
  tracedProbes[probe + 2u] = bitcast<vec4u>(vec4f(mix(was[2].rgb, y * one, fresh), 0.0));
  tracedProbes[probe + 3u] = bitcast<vec4u>(vec4f(mix(was[3].rgb, z * one, fresh), 0.0));
  for (var row = 0u; row < TRACED_WAYS * TRACED_WAYS / 4u; row++) {
    var kept = tracedProbes[probe + 4u + row];
    for (var j = 0u; j < 4u; j++) {
      let texel = 4u * row + j;
      let place = (vec2f(vec2u(texel % TRACED_WAYS, texel / TRACED_WAYS)) + 0.5) / f32(TRACED_WAYS);
      let to = tracedBallOf(2.0 * place - 1.0);
      var sum = vec3f(0.0);
      for (var k = 0u; k < TRACED_RAYS; k++) {
        let much = pow(max(dot(ways[k], to), 0.0), 40.0);
        sum += much * vec3f(fars[k], fars[k] * fars[k], 1.0);
      }
      if (sum.z < 1e-3) { continue; }
      let before = select(unpack2x16float(kept[j]), sum.xy / sum.z, rounds == 0.0);
      kept[j] = pack2x16float(mix(before, sum.xy / sum.z, fresh));
    }
    tracedProbes[probe + 4u + row] = kept;
  }
}
`;
