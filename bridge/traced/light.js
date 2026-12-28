// All light that comes to a surface: straight from lamps and the sun, and from all around. That takes two or three rays
// for each pixel, and the first picture is all grain. So it is kept from picture to picture, and what then is left of
// the grain is smoothed out among neighbours on the same surface, the less the longer a place is known.

import { remembers } from "./known.js";
import { size } from "./view.js";

const light = { format: "rgba16float", size };

export const textures = {
  tracedLight: light,
  tracedShine: light,
  tracedKept: light,
  tracedKeptMarks: { format: "rg32uint", size },
  tracedSmoothA: light,
  tracedSmoothB: light,
  tracedSmooth: light,
};

export const passes = [
  { label: "traced light", shader: "tracedLights", target: ["tracedLight", "tracedShine"] },
  { label: "traced light kept", shader: "tracedKeeps", target: ["tracedKept", "tracedKeptMarks"] },
  { label: "traced smooth 1", shader: "tracedSmooths4", target: "tracedSmoothA" },
  { label: "traced smooth 2", shader: "tracedSmooths2", target: "tracedSmoothB" },
  { label: "traced smooth 3", shader: "tracedSmooths1", target: "tracedSmooth" },
];

/** One round of smoothing: nine places, so many pixels apart. */
const smooths = (step, from) => `
fn tracedSmooths${step}(p: Pixel) -> vec4f {
  let seen = textureLoad(tracedSeen, p.px, 0);
  let here = textureLoad(${from}, p.px, 0);
  if (seen.x == 0u) { return here; }
  let far = bitcast<f32>(seen.x);
  let at = tracedView.eye + far * tracedWayOf(p.px);
  let ng = tracedFaceOf(seen);
  let n = tracedUnpackWay(seen.y);
  let count = max(tracedMarkCount(textureLoad(tracedKeptMarks, p.px, 0).xy), 1.0);
  let doubt = 1.6 / sqrt(count);
  var sum = vec4f(here);
  var all = 1.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let q = vec2i(p.px) + ${step} * vec2i(x, y);
      if ((x == 0 && y == 0) || any(q < vec2i(0)) || any(q >= vec2i(tracedView.size))) { continue; }
      let one = textureLoad(${from}, q, 0);
      let there = textureLoad(tracedSeen, q, 0);
      let alike = tracedAlike(ng, n, at, there, tracedWayOf(vec2u(q)), 2.0 * far * tracedPixel());
      let unlike = tracedUnlike(one.rgb, here.rgb) / doubt;
      let much = select(0.5, 0.75, x == 0 || y == 0) * alike * exp(-unlike * unlike);
      sum += much * one;
      all += much;
    }
  }
  return sum / all;
}`;

export const shader = `
struct TracedLights { tracedLight: vec4f, tracedShine: vec4f }
fn tracedLights(p: Pixel) -> TracedLights {
  let seen = textureLoad(tracedSeen, p.px, 0);
  let nothing = TracedLights(vec4f(0.0, 0.0, 0.0, 1.0), vec4f(0.0, 0.0, 0.0, 1.0));
  if (seen.x == 0u) { return nothing; }
  let way = tracedWayOf(p.px);
  let s = tracedKnown(seen, way);
  if (s.clear > 0.5) { return nothing; }
  let given = tracedStraight(s, -way, vec4f(tracedDice(p.px, 1u), tracedDice(p.px, 2u)));
  // How open the place is, by how far a short ray gets that goes where most light would come from. The probes are asked
  // from its end, which is another place each time: so nobody sees where they lie.
  let disc = tracedOnDisc(tracedDice(p.px, 3u));
  let up = normalize(tracedAcross(s.n) * disc + sqrt(max(1.0 - dot(disc, disc), 0.0)) * s.n);
  let reach = clamp(1.5 * tracedView.gridStep, 0.2, 1.0);
  let hit = tracedWalk(tracedOff(s.at, s.ng), up, reach, 1u, false);
  let around = tracedAround(s.at + 0.8 * hit.t * up, s.n, -way) * mix(0.2, 1.0, smoothstep(0.0, 1.0, hit.t / reach));
  return TracedLights(vec4f(tracedSound(given.matte + TRACED_PI * around), 1.0), vec4f(tracedSound(given.shine), 1.0));
}

${remembers("tracedLightBefore", "tracedKept", "tracedKeptMarks")}

struct TracedKeeps { tracedKept: vec4f, tracedKeptMarks: vec2u }
fn tracedKeeps(p: Pixel) -> TracedKeeps {
  let seen = textureLoad(tracedSeen, p.px, 0);
  let now = textureLoad(tracedLight, p.px, 0);
  if (seen.x == 0u) { return TracedKeeps(now, vec2u(0u)); }
  let far = bitcast<f32>(seen.x);
  let n = tracedUnpackWay(seen.y);
  let moved = textureLoad(tracedMoved, p.px, 0);
  let slope = max(abs(dot(tracedFaceOf(seen), tracedWayOf(p.px))), 0.03);
  let old = tracedLightBefore(p.uv - moved.xy, moved.z, n, 2.0 * far * tracedPixel() / slope + 0.004 * far);
  if (old.count < 1.0) { return TracedKeeps(now, tracedMark(far, n, 1.0)); }
  // What the neighbours have now says how far what is remembered can be right. Where a lamp goes out, it is not.
  var mean = vec4f(0.0);
  var square = vec4f(0.0);
  for (var y = -2; y <= 2; y++) {
    for (var x = -2; x <= 2; x++) {
      let q = clamp(vec2i(p.px) + vec2i(x, y), vec2i(0), vec2i(tracedView.size) - 1);
      let one = textureLoad(tracedLight, q, 0);
      mean += one / 25.0;
      square += one * one / 25.0;
    }
  }
  let rests = tracedView.rested > 0.0;
  let room = select(1.1 * sqrt(max(square - mean * mean, vec4f(0.0))) + 0.03 * mean + 1e-5, vec4f(1e9), rests);
  let kept = clamp(old.light, mean - room, mean + room);
  let fits = 1.0 - smoothstep(0.02, 0.3, tracedUnlike(kept.rgb, old.light.rgb));
  let most = select(32.0, 160.0, rests);
  let count = max(min(old.count * fits, most), 1.0);
  return TracedKeeps(mix(kept, now, 1.0 / (count + 1.0)), tracedMark(far, n, count + 1.0));
}
${smooths(4, "tracedKept")}
${smooths(2, "tracedSmoothA")}
${smooths(1, "tracedSmoothB")}
`;
