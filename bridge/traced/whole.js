// All light of a pixel together, then gathered over time. Each picture looks at another place within its pixels, so
// that edges become smooth, and a view that rests gets as fine as one with many looks for each pixel.

import { size } from "./view.js";

export const textures = {
  tracedWhole: { format: "rgba16float", size },
  tracedStill: { format: "rgba16float", size },
};

export const passes = [
  { label: "traced whole", shader: "tracedAll", target: "tracedWhole" },
  { label: "traced still", shader: "tracedStills", target: "tracedStill" },
];

export const shader = `
fn tracedAll(p: Pixel) -> vec4f {
  let way = tracedWayOf(p.px);
  let seen = textureLoad(tracedSeen, p.px, 0);
  let far = select(bitcast<f32>(seen.x), TRACED_FAR, seen.x == 0u);
  let bulb = tracedBulb(tracedView.eye, way, far);
  if (bulb.w > 0.0) { return vec4f(tracedSound(bulb.rgb), 1.0); }
  if (seen.x == 0u) { return vec4f(tracedSound(tracedSky(way, true)), 1.0); }
  let s = tracedKnown(seen, way);
  let facing = max(-dot(s.n, way), 0.0);
  let image = textureLoad(tracedMirrorFine, p.px, 0).rgb;
  if (s.clear > 0.5) {
    let mirrored = tracedGlassy(facing, 1.0 / s.bends);
    return vec4f(tracedSound(s.glow + mirrored * image + textureLoad(tracedGlassKept, p.px, 0).rgb), 1.0);
  }
  let matte = s.colour * (1.0 - s.metal) * textureLoad(tracedSmooth, p.px, 0).rgb / TRACED_PI;
  let mirrors = tracedMirrored(tracedLeast(s.colour, s.metal), s.rough, facing);
  return vec4f(tracedSound(s.glow + matte + mirrors * image), 1.0);
}

// Bright specks may not outweigh everything around them.
fn tracedTame(c: vec3f) -> vec3f { return c / (1.0 + tracedLuma(c) / tracedView.brightest * 60.0); }
fn tracedWild(c: vec3f) -> vec3f { return c / max(1.0 - tracedLuma(c) / tracedView.brightest * 60.0, 1e-4); }
fn tracedToYcc(c: vec3f) -> vec3f {
  return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25)));
}
fn tracedFromYcc(c: vec3f) -> vec3f { return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }

// What is remembered at a place between pixels, by Catmull and Rom, with five looks.
fn tracedRemembered(uv: vec2f) -> vec4f {
  let at = uv * tracedView.size;
  let mid = floor(at - 0.5) + 0.5;
  let f = at - mid;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2;
  let a = (mid - 1.0) / tracedView.size;
  let b = (mid + w2 / w12) / tracedView.size;
  let c = (mid + 2.0) / tracedView.size;
  let sum = tracedStillAt(vec2f(b.x, a.y)) * (w12.x * w0.y) + tracedStillAt(vec2f(a.x, b.y)) * (w0.x * w12.y)
    + tracedStillAt(b) * (w12.x * w12.y)
    + tracedStillAt(vec2f(c.x, b.y)) * (w3.x * w12.y) + tracedStillAt(vec2f(b.x, c.y)) * (w12.x * w3.y);
  let all = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(sum / all, vec4f(0.0));
}
fn tracedStillAt(uv: vec2f) -> vec4f { return textureSampleLevel(tracedStill, linearSampler, uv, 0.0); }

// In "a": from how many pictures it is.
fn tracedStills(p: Pixel) -> vec4f {
  let last = vec2i(tracedView.size) - 1;
  var sum = vec3f(0.0);
  var weight = 0.0;
  var mean = vec3f(0.0);
  var square = vec3f(0.0);
  var nearest = TRACED_FAR;
  var ahead = vec2i(p.px);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let q = clamp(vec2i(p.px) + vec2i(x, y), vec2i(0), last);
      let c = tracedToYcc(tracedTame(textureLoad(tracedWhole, q, 0).rgb));
      let off = vec2f(vec2i(x, y)) + tracedView.jitter;
      let w = exp(-2.29 * dot(off, off));
      sum += w * c;
      weight += w;
      mean += c / 9.0;
      square += c * c / 9.0;
      // An edge moves with what is in front.
      let seen = textureLoad(tracedSeen, q, 0).x;
      let far = select(bitcast<f32>(seen), TRACED_FAR, seen == 0u);
      if (far < nearest) {
        nearest = far;
        ahead = q;
      }
    }
  }
  let now = sum / weight;
  let moved = textureLoad(tracedMoved, ahead, 0).xy;
  let uv = p.uv - moved;
  if (tracedView.fresh != 0u || any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) {
    return vec4f(tracedWild(tracedFromYcc(now)), 1.0);
  }
  let rests = tracedView.rested > 0.0 && all(abs(moved * tracedView.size) < vec2f(0.01));
  var old = textureLoad(tracedStill, p.px, 0);
  if (!rests) { old = vec4f(tracedRemembered(uv).rgb, tracedStillAt(uv).a); }
  let wide = sqrt(max(square - mean * mean, vec3f(0.0))) * select(1.0, 3.0, rests) + mean.x * select(0.01, 0.03, rests);
  let before = tracedToYcc(tracedTame(old.rgb));
  let q = (before - mean) / max(wide, vec3f(1e-6));
  let out = max(max(abs(q.x), abs(q.y)), max(abs(q.z), 1.0));
  let kept = mean + (before - mean) / out;
  let count = clamp(2.0 / out, 0.2, 1.0) * min(old.a, select(14.0, 200.0, rests));
  return vec4f(tracedWild(tracedFromYcc(mix(kept, now, 1.0 / (1.0 + count)))), count + 1.0);
}
`;
