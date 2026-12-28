// What surfaces mirror, and what is seen through glass: a ray for each pixel that needs one. Both are kept from picture
// to picture, as in `light.js`, but follow the image, which lies behind its mirror. A rough surface spreads its image,
// and its grain is smoothed out no farther than that.

import { remembers } from "./known.js";
import { size } from "./view.js";

const light = { format: "rgba16float", size };
const marks = { format: "rg32uint", size };

export const textures = {
  tracedMirror: light,
  tracedMirrorKept: light,
  tracedMirrorMarks: marks,
  tracedMirrorWide: light,
  tracedMirrorFine: light,
  tracedGlass: light,
  tracedGlassKept: light,
  tracedGlassMarks: marks,
};

export const passes = [
  { label: "traced mirror", shader: "tracedMirrors", target: "tracedMirror" },
  { label: "traced mirror kept", shader: "tracedKeepsMirror", target: ["tracedMirrorKept", "tracedMirrorMarks"] },
  { label: "traced mirror smooth 1", shader: "tracedSmoothsWide", target: "tracedMirrorWide" },
  { label: "traced mirror smooth 2", shader: "tracedSmoothsFine", target: "tracedMirrorFine" },
  { label: "traced glass", shader: "tracedGlasses", target: "tracedGlass" },
  { label: "traced glass kept", shader: "tracedKeepsGlass", target: ["tracedGlassKept", "tracedGlassMarks"] },
];

/** Goes on from what was kept of an image `far` behind its surface. A soft image stays with the surface instead. */
const keeps = (name, from, kept, marked, before) => `
struct ${name}Kept { ${kept}: vec4f, ${marked}: vec2u }
fn ${name}(p: Pixel) -> ${name}Kept {
  let seen = textureLoad(tracedSeen, p.px, 0);
  let now = textureLoad(${from}, p.px, 0);
  if (seen.x == 0u || now.a <= 0.0) { return ${name}Kept(now, vec2u(0u)); }
  let far = bitcast<f32>(seen.x);
  let way = tracedWayOf(p.px);
  let n = tracedUnpackWay(seen.y);
  let ng = tracedFaceOf(seen);
  let rough = unpack4x8unorm(seen.z).a;
  let moved = textureLoad(tracedMoved, p.px, 0);
  let slope = max(abs(dot(ng, way)), 0.03);
  let doubt = 2.0 * far * tracedPixel() / slope + 0.004 * far;
  var uv = p.uv - moved.xy;
  var was = moved.z;
  if (rough < 0.3) {
    // Where the image was, and there the place of the mirror before it.
    let image = tracedView.eye + (far + now.a) * way;
    let before = tracedPlaceIn(tracedTurn.before, image);
    let nowThere = tracedPlaceIn(tracedTurn.now, image);
    uv = p.uv - (nowThere.xy - before.xy);
    let eye = tracedTurn.before.eye.xyz;
    let there = normalize(image - eye);
    was = dot(tracedView.eye + far * way - eye, ng) / min(dot(there, ng), -0.001);
  }
  let old = ${before}(uv, was, n, doubt);
  if (old.count < 1.0) { return ${name}Kept(now, tracedMark(far, n, 1.0)); }
  var mean = vec4f(0.0);
  var square = vec4f(0.0);
  for (var y = -2; y <= 2; y++) {
    for (var x = -2; x <= 2; x++) {
      let q = clamp(vec2i(p.px) + vec2i(x, y), vec2i(0), vec2i(tracedView.size) - 1);
      let one = textureLoad(${from}, q, 0);
      mean += one / 25.0;
      square += one * one / 25.0;
    }
  }
  let rests = tracedView.rested > 0.0;
  let room = select(1.4 * sqrt(max(square - mean * mean, vec4f(0.0))) + 0.05 * mean + 1e-5, vec4f(1e9), rests);
  let kept = clamp(old.light, mean - room, mean + room);
  let fits = 1.0 - smoothstep(0.05, 0.5, tracedUnlike(kept.rgb, old.light.rgb));
  let most = select(24.0, 160.0, rests);
  let count = max(min(old.count * fits, most), 1.0);
  return ${name}Kept(vec4f(mix(kept.rgb, now.rgb, 1.0 / (count + 1.0)), now.a), tracedMark(far, n, count + 1.0));
}`;

/** One round of smoothing for images in rough surfaces. */
const smooths = (name, from, far) => `
fn ${name}(p: Pixel) -> vec4f {
  let seen = textureLoad(tracedSeen, p.px, 0);
  let here = textureLoad(${from}, p.px, 0);
  let rough = unpack4x8unorm(seen.z).a;
  if (seen.x == 0u || here.a <= 0.0 || rough < 0.06) { return here; }
  let off = bitcast<f32>(seen.x);
  let count = max(tracedMarkCount(textureLoad(tracedMirrorMarks, p.px, 0).xy), 1.0);
  // As many pixels as the image is spread there, and fewer the longer it is known.
  let spread = rough * rough * here.a / (off + here.a) / tracedPixel();
  let reach = ${far} * clamp(spread, 1.0, 12.0) * mix(0.3, 1.0, 1.0 / sqrt(count));
  let way = tracedWayOf(p.px);
  let at = tracedView.eye + off * way;
  let ng = tracedFaceOf(seen);
  let n = tracedUnpackWay(seen.y);
  let doubt = 2.5 / sqrt(count);
  let turn = tracedDice(p.px, 9u).x * 2.0 * TRACED_PI;
  var sum = vec4f(here.rgb, 1.0);
  for (var k = 0u; k < 8u; k++) {
    let angle = turn + f32(k) * 2.39996323;
    let q = vec2i(p.px) + vec2i(round(reach * sqrt((f32(k) + 0.7) / 8.0) * vec2f(cos(angle), sin(angle))));
    if (any(q < vec2i(0)) || any(q >= vec2i(tracedView.size))) { continue; }
    let one = textureLoad(${from}, q, 0);
    let there = textureLoad(tracedSeen, q, 0);
    if (one.a <= 0.0 || abs(unpack4x8unorm(there.z).a - rough) > 0.1) { continue; }
    let alike = tracedAlike(ng, n, at, there, tracedWayOf(vec2u(q)), 2.0 * off * tracedPixel());
    let unlike = tracedUnlike(one.rgb, here.rgb) / doubt;
    sum += alike * exp(-unlike * unlike) * vec4f(one.rgb, 1.0);
  }
  return vec4f(sum.rgb / sum.a, here.a);
}`;

export const shader = `
var<storage, read> tracedTurn: TracedTurn;
// From this roughness on no ray is sent: the light from all around says as much. Metals show it longer.
const TRACED_DULL = 0.55;

// One of the small slopes of a rough surface, drawn as often as one sees it (Heitz 2018).
fn tracedSlope(n: vec3f, wo: vec3f, alpha: f32, dice: vec2f) -> vec3f {
  let across = tracedAcross(n);
  let v = normalize(vec3f(alpha * dot(across[0], wo), alpha * dot(across[1], wo), max(dot(n, wo), 1e-3)));
  let size = dot(v.xy, v.xy);
  let a = select(vec3f(1.0, 0.0, 0.0), vec3f(-v.y, v.x, 0.0) / sqrt(max(size, 1e-12)), size > 1e-9);
  let b = cross(v, a);
  var t = tracedOnDisc(dice);
  let s = 0.5 * (1.0 + v.z);
  t.y = (1.0 - s) * sqrt(max(1.0 - t.x * t.x, 0.0)) + s * t.y;
  let h = t.x * a + t.y * b + sqrt(max(1.0 - dot(t, t), 0.0)) * v;
  return normalize(across * (alpha * h.xy) + max(h.z, 1e-4) * n);
}

// The light that comes back to the surface along its mirror image, and how long the way was. What the surface makes of
// it is added at the end, in whole.js.
fn tracedMirrors(p: Pixel) -> vec4f {
  let seen = textureLoad(tracedSeen, p.px, 0);
  if (seen.x == 0u) { return vec4f(0.0); }
  let way = tracedWayOf(p.px);
  let s = tracedKnown(seen, way);
  let isPlain = s.metal < 0.5 && s.clear < 0.5;
  let isDull = s.rough > select(0.8, TRACED_DULL, isPlain) || (tracedView.lean > 0u && isPlain);
  // Lamps that a surface mirrors have been found by the light pass.
  let facing = max(-dot(s.n, way), 0.0);
  let much = max(tracedLuma(tracedMirrored(tracedLeast(s.colour, s.metal), s.rough, facing)), 0.01);
  let shine = select(textureLoad(tracedShine, p.px, 0).rgb / much, vec3f(0.0), s.clear > 0.5);
  if (isDull) { return vec4f(tracedAroundIn(s.at, s.n, -way, reflect(way, s.n)) + shine, 1.0); }
  let alpha = s.rough * s.rough;
  var h = s.n;
  if (s.rough >= 0.03) { h = tracedSlope(s.n, -way, alpha, tracedDice(p.px, 4u)); }
  var to = reflect(way, h);
  let under = dot(to, s.ng);
  if (under <= 0.0) { to = normalize(to + (0.001 - under) * s.ng); }
  let dice = vec4f(tracedDice(p.px, 5u), tracedDice(p.px, 6u));
  let end = tracedFollow(tracedOff(s.at, s.ng), to, tracedPixel() + 0.3 * alpha, s.rough < TRACED_SMOOTH, dice);
  // A single ray to something far brighter than all around would be a speck for a long time.
  let most = select(6e4, tracedView.brightest * mix(1.0, 0.1, smoothstep(0.03, 0.4, s.rough)), s.rough >= 0.03);
  let light = end.light * min(1.0, most / max(tracedLuma(end.light), 1e-6));
  return vec4f(tracedSound(light + shine), clamp(end.far, 1e-3, 1e4));
}

// The way through the glass that a pixel shows.
fn tracedGlasses(p: Pixel) -> vec4f {
  let seen = textureLoad(tracedSeen, p.px, 0);
  if (seen.x == 0u) { return vec4f(0.0); }
  let way = tracedWayOf(p.px);
  let s = tracedKnown(seen, way);
  if (s.clear <= 0.5) { return vec4f(0.0); }
  let facing = max(-dot(s.n, way), 0.0);
  let mirrored = tracedGlassy(facing, 1.0 / s.bends);
  let dice = vec4f(tracedDice(p.px, 7u), tracedDice(p.px, 8u));
  let to = normalize(refract(way, s.n, 1.0 / s.bends));
  let end = tracedFollow(tracedOff(s.at, -s.ng), to, tracedPixel(), true, dice);
  return vec4f(tracedSound((1.0 - mirrored) * s.colour * end.light), clamp(end.far, 1e-3, 1e4));
}
${remembers("tracedMirrorBefore", "tracedMirrorKept", "tracedMirrorMarks")}
${remembers("tracedGlassBefore", "tracedGlassKept", "tracedGlassMarks")}
${keeps("tracedKeepsMirror", "tracedMirror", "tracedMirrorKept", "tracedMirrorMarks", "tracedMirrorBefore")}
${keeps("tracedKeepsGlass", "tracedGlass", "tracedGlassKept", "tracedGlassMarks", "tracedGlassBefore")}
${smooths("tracedSmoothsWide", "tracedMirrorKept", "1.0")}
${smooths("tracedSmoothsFine", "tracedMirrorWide", "0.5")}
`;
