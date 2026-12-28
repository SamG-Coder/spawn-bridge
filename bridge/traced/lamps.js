// Light that comes straight from lamps and from the sun. In each picture a place asks the sun and one of the lamps, by
// a ray to a place by chance on it: half shadows are as wide as lamps are large. Which lamp is drawn by how much each
// of them would give.

export const buffers = { tracedLamps: new Float32Array(0) };
/** Numbers of a lamp. */
export const LAMP = 16;

export const shader = `
// "at.w" is the radius, "light.w" whether the lamp itself can be seen. "towards" has the cosine in w from which on
// outwards nothing is lit, "inner" the one from which on inwards all is.
struct TracedLamp { at: vec4f, light: vec4f, towards: vec4f, inner: vec4f }
var<storage, read> tracedLamps: array<TracedLamp>;

// Light of one lamp as it comes to a place, on a face turned to it. "over": the lamp's radius over how far off it is.
struct TracedRay { way: vec3f, far: f32, light: vec3f, over: f32 }
fn tracedFrom(i: u32, at: vec3f) -> TracedRay {
  let lamp = tracedLamps[i];
  let to = lamp.at.xyz - at;
  let far = max(length(to), 1e-4);
  let way = to / far;
  let cone = smoothstep(lamp.towards.w, lamp.inner.x, -dot(way, lamp.towards.xyz));
  return TracedRay(way, far, lamp.light.rgb * cone / max(far * far, lamp.at.w * lamp.at.w), lamp.at.w / far);
}

// Light that has come to a surface: on it, for what is matte, and what it mirrors of the lamp itself.
struct TracedGiven { matte: vec3f, shine: vec3f }
fn tracedStraight(s: TracedSurface, wo: vec3f, dice: vec4f) -> TracedGiven {
  var sum = 0.0;
  var chosen = TracedRay(vec3f(0.0), 0.0, vec3f(0.0), 0.0);
  var its = 0.0;
  var die = dice.x;
  for (var i = 0u; i < tracedView.lamps; i++) {
    let one = tracedFrom(i, s.at);
    let much = tracedLuma(one.light) * max(dot(s.n, one.way), 0.0);
    if (dot(s.ng, one.way) <= 0.0 || much <= 0.0) { continue; }
    sum += much;
    // One die is enough: what is left of it is as good as a new one.
    let share = much / sum;
    if (die < share) {
      die /= share;
      chosen = one;
      its = much;
    } else {
      die = (die - share) / (1.0 - share);
    }
  }
  var given = TracedGiven(vec3f(0.0), vec3f(0.0));
  if (its > 0.0) {
    chosen.light *= sum / its;
    given = tracedArrives(s, wo, chosen, dice.yz);
  }
  // The sun has a ray of its own. It is so bright that otherwise nobody in a house would ever ask the lamps.
  let sun = TracedRay(tracedView.sunWay, TRACED_FAR, tracedView.sunLight, sin(tracedView.sunSize));
  if (tracedLuma(sun.light) > 0.0 && dot(s.ng, sun.way) > 0.0 && dot(s.n, sun.way) > 0.0) {
    let more = tracedArrives(s, wo, sun, dice.zw);
    given = TracedGiven(given.matte + more.matte, given.shine + more.shine);
  }
  return given;
}
// What of the light of a lamp gets to a surface: all of it or nothing, asked by one ray.
fn tracedArrives(s: TracedSurface, wo: vec3f, one: TracedRay, dice: vec2f) -> TracedGiven {
  let to = one.way + one.over * (tracedAcross(one.way) * tracedOnDisc(dice));
  let size = length(to);
  if (!tracedIsFree(tracedOff(s.at, s.ng), to / size, one.far * size)) {
    return TracedGiven(vec3f(0.0), vec3f(0.0));
  }
  let light = one.light * dot(s.n, one.way);
  return TracedGiven(light, light * tracedGloss(s, wo, one.way, one.over));
}
// What a surface that is not quite smooth mirrors of a lamp. A large lamp makes it wider.
fn tracedGloss(s: TracedSurface, wo: vec3f, wi: vec3f, over: f32) -> vec3f {
  if (s.rough < TRACED_SMOOTH) { return vec3f(0.0); }
  let alpha = s.rough * s.rough;
  let wide = min(alpha + 0.5 * over, 1.0);
  let h = normalize(wo + wi);
  let facing = max(dot(s.n, wo), 1e-3);
  let lit = max(dot(s.n, wi), 1e-3);
  let near = max(dot(s.n, h), 0.0);
  let square = alpha * alpha;
  let spread = square / (TRACED_PI * tracedSquare(near * near * (square - 1.0) + 1.0)) * tracedSquare(alpha / wide);
  let one = lit * sqrt(square + (1.0 - square) * facing * facing);
  let other = facing * sqrt(square + (1.0 - square) * lit * lit);
  return tracedFresnel(tracedLeast(s.colour, s.metal), dot(h, wo)) * spread * 0.5 / (one + other);
}
// Smoother than this, a surface shows lamps by the ray that follows its mirror image.
const TRACED_SMOOTH = 0.1;

// The nearest lamp that a ray sees, before "far": its light, and in w how far off it is. Below nothing there is none.
fn tracedBulb(start: vec3f, way: vec3f, far: f32) -> vec4f {
  var found = vec4f(0.0, 0.0, 0.0, -1.0);
  var least = far;
  for (var i = 0u; i < tracedView.lamps; i++) {
    let lamp = tracedLamps[i];
    if (lamp.light.w <= 0.0 || lamp.at.w <= 0.0) { continue; }
    let to = lamp.at.xyz - start;
    let ahead = dot(to, way);
    let off = to - ahead * way;
    let in2 = lamp.at.w * lamp.at.w - dot(off, off);
    if (in2 <= 0.0) { continue; }
    let t = ahead - sqrt(in2);
    if (t <= 0.0 || t >= least) { continue; }
    least = t;
    found = vec4f(lamp.light.rgb / (TRACED_PI * lamp.at.w * lamp.at.w), t);
  }
  return found;
}
`;
