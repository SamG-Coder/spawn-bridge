// What a ray has met: the place, its normals, and what it is made of. And how surfaces mirror.

export const buffers = { tracedMaterials: new Float32Array(0) };
/** Numbers of a material. */
export const MATERIAL = 12;

export const shader = `
struct TracedMaterial {
  colour: vec3f, rough: f32, glow: vec3f, metal: f32, clear: f32, bends: f32, picture: f32, repeats: f32,
}
var<storage, read> tracedMaterials: array<TracedMaterial>;

// "ng" is the face itself, turned to where the ray came from, "n" the smooth normal. "rough" is as artists say it, and
// "isBack" tells that the ray came from within.
struct TracedSurface {
  at: vec3f, ng: vec3f, n: vec3f,
  colour: vec3f, glow: vec3f, rough: f32, metal: f32, clear: f32, bends: f32,
  thing: u32, isBack: bool,
}

// "wide": metres that the ray is wide there, which says how fine the picture has to be.
fn tracedSurface(hit: TracedHit, way: vec3f, wide: f32) -> TracedSurface {
  let thing = tracedThings[hit.thing];
  let m = tracedMaterials[thing.what.y];
  let e1 = tracedFaces[3u * hit.face + 1u].xyz;
  let e2 = tracedFaces[3u * hit.face + 2u].xyz;
  let p = tracedFaces[3u * hit.face].xyz + hit.b.x * e1 + hit.b.y * e2;
  let b = vec3f(1.0 - hit.b.x - hit.b.y, hit.b);
  let c0 = tracedCorners[3u * hit.face];
  let c1 = tracedCorners[3u * hit.face + 1u];
  let c2 = tracedCorners[3u * hit.face + 2u];
  var s: TracedSurface;
  s.at = tracedRows(thing.place, vec4f(p, 1.0));
  s.ng = normalize(tracedNormal(thing.back, cross(e1, e2)));
  s.isBack = dot(s.ng, way) > 0.0;
  let side = select(1.0, -1.0, s.isBack);
  s.ng *= side;
  let bent = b.x * tracedUnpackWay(c0.x) + b.y * tracedUnpackWay(c1.x) + b.z * tracedUnpackWay(c2.x);
  s.n = side * normalize(tracedNormal(thing.back, bent));
  // Where the smooth normal looks away from the eye although the face does not, it is bent back.
  let off = dot(s.n, way);
  if (off > -0.01) { s.n = normalize(s.n - (off + 0.01) * way); }
  s.colour = m.colour;
  s.glow = m.glow;
  s.rough = m.rough;
  s.metal = m.metal;
  s.clear = m.clear;
  s.bends = m.bends;
  s.thing = hit.thing;
  if (m.picture >= 0.0) {
    let t0 = unpack2x16float(c0.y);
    let t1 = unpack2x16float(c1.y);
    let t2 = unpack2x16float(c2.y);
    let uv = (b.x * t0 + b.y * t1 + b.z * t2) * m.repeats;
    let a = t1 - t0;
    let c = t2 - t0;
    let inWorld = cross(tracedRows(thing.place, vec4f(e1, 0.0)), tracedRows(thing.place, vec4f(e2, 0.0)));
    // Texels for a metre of the surface.
    let fine = sqrt(abs(a.x * c.y - a.y * c.x) / max(length(inWorld), 1e-12)) * m.repeats
      * f32(textureDimensions(tracedPictures).x);
    let seen = wide / sqrt(max(-dot(s.ng, way), 0.05));
    let level = log2(max(fine * seen, 1e-6));
    s.colour *= textureSampleLevel(tracedPictures, repeatSampler, uv, i32(m.picture), level).rgb;
  }
  return s;
}
// Normals go through the rows of the way back, lying down.
fn tracedNormal(back: array<vec4f, 3>, n: vec3f) -> vec3f {
  return n.x * back[0].xyz + n.y * back[1].xyz + n.z * back[2].xyz;
}

// How much is mirrored by whom one looks at straight, and how much of all that comes from around: Karis's fit.
fn tracedLeast(colour: vec3f, metal: f32) -> vec3f { return mix(vec3f(0.04), colour, metal); }
fn tracedMirrored(least: vec3f, rough: f32, facing: f32) -> vec3f {
  let r = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
  let a = min(r.x * r.x, exp2(-9.28 * facing)) * r.x + r.y;
  let fit = vec2f(-1.04, 1.04) * a + r.zw;
  return least * fit.x + fit.y;
}
fn tracedFresnel(least: vec3f, facing: f32) -> vec3f {
  let x = clamp(1.0 - facing, 0.0, 1.0);
  let x2 = x * x;
  return least + (1.0 - least) * x2 * x2 * x;
}
// The share that glass mirrors. "eta" is the index where the light comes from over that behind.
fn tracedGlassy(facing: f32, eta: f32) -> f32 {
  let inside = 1.0 - eta * eta * (1.0 - facing * facing);
  if (inside <= 0.0) { return 1.0; }
  let there = sqrt(inside);
  let a = (eta * facing - there) / (eta * facing + there);
  let b = (facing - eta * there) / (facing + eta * there);
  return 0.5 * (a * a + b * b);
}
`;
