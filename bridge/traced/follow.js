// What a ray brings back: through glass, from one looking glass to the next, and to a surface that it lights up there.

export const shader = `
// The light on a surface that the picture shows as well, from there: with 1 in w if it does.
fn tracedLitThere(s: TracedSurface) -> vec4f {
  let to = s.at - tracedView.eye;
  let ahead = dot(to, tracedView.ahead);
  if (ahead <= 0.0) { return vec4f(0.0); }
  let side = vec2f(dot(to, tracedView.right) / dot(tracedView.right, tracedView.right),
    dot(to, tracedView.up) / dot(tracedView.up, tracedView.up)) / ahead;
  let px = vec2i(floor((side * vec2f(0.5, -0.5) + 0.5) * tracedView.size));
  if (any(px < vec2i(0)) || any(px >= vec2i(tracedView.size))) { return vec4f(0.0); }
  let seen = textureLoad(tracedSeen, px, 0);
  if (seen.x == 0u || (seen.w & 0xffffu) != s.thing + 1u) { return vec4f(0.0); }
  let far = bitcast<f32>(seen.x);
  let there = tracedView.eye + far * tracedWayOf(vec2u(px));
  let isIt = distance(there, s.at) < 4.0 * far * tracedPixel() + 0.002 * far && dot(tracedUnpackWay(seen.y), s.n) > 0.9;
  return vec4f(textureLoad(tracedSmooth, px, 0).rgb, select(0.0, 1.0, isIt));
}
// What a surface sends to where one looks from, at the end of a ray.
fn tracedShaded(s: TracedSurface, wo: vec3f, dice: vec4f) -> vec3f {
  var light = tracedLitThere(s);
  var shine = vec3f(0.0);
  if (light.w == 0.0) {
    let given = tracedStraight(s, wo, dice);
    light = vec4f(given.matte + TRACED_PI * tracedAround(s.at, s.n, wo), 1.0);
    shine = given.shine;
  }
  let facing = max(dot(s.n, wo), 0.0);
  let mirrors = tracedMirrored(tracedLeast(s.colour, s.metal), s.rough, facing);
  let matte = s.colour * (1.0 - s.metal) * light.rgb / TRACED_PI;
  return s.glow + matte + shine + mirrors * tracedAroundIn(s.at, s.n, wo, reflect(-wo, s.n));
}

// Follows a ray to its end. "far" is how long the whole way was. "wide": metres that the ray grows wider with each
// metre. "sees" says whether lamps can be seen in what it shows, or have been counted already.
struct TracedEnd { light: vec3f, far: f32 }
const TRACED_TURNS = 7u;
fn tracedFollow(start: vec3f, first: vec3f, wide: f32, sees: bool, dice: vec4f) -> TracedEnd {
  var o = start;
  var way = first;
  var much = vec3f(1.0);
  var sum = vec3f(0.0);
  var far = 0.0;
  for (var turn = 0u; turn < TRACED_TURNS; turn++) {
    let hit = tracedFind(o, way);
    if (sees) {
      let bulb = tracedBulb(o, way, hit.t);
      if (bulb.w > 0.0) { return TracedEnd(sum + much * bulb.rgb, far + bulb.w); }
    }
    if (hit.face == TRACED_NONE) { return TracedEnd(sum + much * tracedSky(way, sees), far + 1e3); }
    far += hit.t;
    let s = tracedSurface(hit, way, far * wide);
    let facing = max(-dot(way, s.n), 0.0);
    if (s.clear > 0.5) {
      let eta = select(1.0 / s.bends, s.bends, s.isBack);
      let mirrored = tracedGlassy(facing, eta);
      if (mirrored >= 1.0) {
        way = reflect(way, s.n);
        o = tracedOff(s.at, s.ng);
        continue;
      }
      // What the glass mirrors on its way is not followed, only guessed.
      if (!s.isBack) { sum += much * mirrored * tracedAroundIn(s.at, s.n, -way, reflect(way, s.n)); }
      much *= (1.0 - mirrored) * select(vec3f(1.0), s.colour, !s.isBack);
      way = normalize(refract(way, s.n, eta));
      o = tracedOff(s.at, -s.ng);
      continue;
    }
    if (s.metal > 0.5 && s.rough < TRACED_SMOOTH && turn + 1u < TRACED_TURNS) {
      much *= tracedFresnel(s.colour, facing);
      way = reflect(way, s.n);
      o = tracedOff(s.at, s.ng);
      continue;
    }
    return TracedEnd(sum + much * tracedShaded(s, -way, dice), far);
  }
  return TracedEnd(sum, far);
}
`;
