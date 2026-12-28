// How the passes after the first one read what a pixel shows, and how they find what is remembered of it from the last
// picture.

export const shader = `
fn tracedFarOf(px: vec2u) -> f32 { return bitcast<f32>(textureLoad(tracedSeen, px, 0).x); }
fn tracedFaceOf(seen: vec4u) -> vec3f { return tracedBallOf(unpack4x8snorm(seen.w >> 16u).xy); }

// The surface that a pixel shows. Only for pixels that show one.
fn tracedKnown(seen: vec4u, way: vec3f) -> TracedSurface {
  var s: TracedSurface;
  s.thing = (seen.w & 0xffffu) - 1u;
  let m = tracedMaterials[tracedThings[s.thing].what.y];
  let c = unpack4x8unorm(seen.z);
  s.at = tracedView.eye + bitcast<f32>(seen.x) * way;
  s.ng = tracedFaceOf(seen);
  s.n = tracedUnpackWay(seen.y);
  s.colour = c.rgb * c.rgb;
  s.rough = c.a;
  s.glow = m.glow;
  s.metal = m.metal;
  s.clear = m.clear;
  s.bends = m.bends;
  return s;
}

// What is remembered beside each kept texel: how far off its surface was, its normal, and from how many pictures it is.
fn tracedMark(far: f32, n: vec3f, count: f32) -> vec2u {
  let square = vec2u((tracedSquareOf(n) * 0.5 + 0.5) * 4095.0 + 0.5);
  return vec2u(bitcast<u32>(far), square.x | (square.y << 12u) | (u32(clamp(count, 0.0, 255.0)) << 24u));
}
fn tracedMarkWay(mark: vec2u) -> vec3f {
  return tracedBallOf(vec2f(vec2u(mark.y, mark.y >> 12u) & vec2u(0xfffu)) / 4095.0 * 2.0 - 1.0);
}
fn tracedMarkCount(mark: vec2u) -> f32 { return f32(mark.y >> 24u); }

// How much two values differ, from 0 to 1, and how much they may while few pictures are known.
fn tracedUnlike(a: vec3f, b: vec3f) -> f32 {
  let x = tracedLuma(a);
  let y = tracedLuma(b);
  return abs(x - y) / (x + y + 1e-5);
}
// How alike two surfaces are, from their normals and from how far a place lies off the plane of the other.
fn tracedAlike(ng: vec3f, n: vec3f, at: vec3f, seen: vec4u, way: vec3f, wide: f32) -> f32 {
  if (seen.x == 0u) { return 0.0; }
  let there = tracedView.eye + bitcast<f32>(seen.x) * way;
  let off = abs(dot(ng, there - at));
  return pow(max(dot(n, tracedUnpackWay(seen.y)), 0.0), 32.0) * exp(-off / max(wide, 1e-6));
}
`;

/**
 * WGSL of a function that finds what a pass has kept of a surface: `name(uv, far, n, doubt)`, where `far` is how far
 * off it was and `doubt` how many metres that may be wrong. It returns the light, and how many pictures count in
 * `count`.
 */
export const remembers = (name, kept, marks) => `
struct ${name}Told { light: vec4f, count: f32 }
fn ${name}(uv: vec2f, far: f32, n: vec3f, doubt: f32) -> ${name}Told {
  var told = ${name}Told(vec4f(0.0), 0.0);
  if (tracedView.fresh != 0u || any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return told; }
  let at = uv * tracedView.size - 0.5;
  let cell = vec2i(floor(at));
  let f = at - floor(at);
  var sum = 0.0;
  for (var k = 0; k < 4; k++) {
    let off = vec2i(k & 1, k >> 1u);
    let q = cell + off;
    if (any(q < vec2i(0)) || any(q >= vec2i(tracedView.size))) { continue; }
    let mark = textureLoad(${marks}, q, 0).xy;
    if (mark.x == 0u || abs(bitcast<f32>(mark.x) - far) > doubt || dot(tracedMarkWay(mark), n) < 0.85) { continue; }
    let part = mix(1.0 - f, f, vec2f(off));
    let much = part.x * part.y;
    told.light += much * textureLoad(${kept}, q, 0);
    told.count += much * tracedMarkCount(mark);
    sum += much;
  }
  if (sum < 0.05) { return ${name}Told(vec4f(0.0), 0.0); }
  return ${name}Told(told.light / sum, told.count / sum);
}
`;
