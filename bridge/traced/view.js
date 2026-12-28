// What every shader of the traced renderer knows: the camera, how large the inner picture is, sun and sky, and how to
// pack ways and to throw dice. `renderer.js` tells it before each picture.

/** Numbers of `tracedView`, and the size of the inner picture, which all targets have. */
export const VIEW = 56;
export const inner = { size: [1, 1] };
export const size = () => inner.size;

export const buffers = { tracedView: new Float32Array(VIEW), tracedTurn: () => 144 };

export const passes = [{ label: "traced turn", shader: "tracedTurns", count: 1 }];

export const shader = `
struct TracedView {
  eye: vec3f, number: u32,
  // Half the width and half the height of the picture, one metre ahead.
  right: vec3f, fresh: u32,
  up: vec3f, lean: u32,
  ahead: vec3f, lamps: u32,
  size: vec2f, jitter: vec2f,
  sunWay: vec3f, sunSize: f32,
  sunLight: vec3f, rested: f32,
  skyAbove: vec3f, exposure: f32,
  skyEdge: vec3f, dt: f32,
  skyGround: vec3f, root: u32,
  around: vec3f, probesRound: u32,
  gridStart: vec3f, gridStep: f32,
  gridCount: vec3u, probes: u32,
  probesFrom: u32, probesNow: u32, probesMost: f32, brightest: f32,
}
var<uniform> tracedView: TracedView;

struct TracedCamera { eye: vec4f, right: vec4f, up: vec4f, ahead: vec4f }
struct TracedTurn { now: TracedCamera, before: TracedCamera, number: u32 }
var<storage, read_write> tracedTurn: TracedTurn;

// Which picture was the one before. Spawn leaves some out and draws others twice, so only the card can know.
@compute @workgroup_size(1) fn tracedTurns() {
  if (tracedTurn.number == tracedView.number) { return; }
  tracedTurn.number = tracedView.number;
  tracedTurn.before = tracedTurn.now;
  tracedTurn.now = TracedCamera(vec4f(tracedView.eye, 0.0), vec4f(tracedView.right, 0.0), vec4f(tracedView.up, 0.0),
    vec4f(tracedView.ahead, 0.0));
}

const TRACED_PI = 3.14159265;
const TRACED_NONE = 0xffffffffu;

fn tracedSquare(x: f32) -> f32 { return x * x; }
fn tracedLuma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }

// The way from the eye through a place of the picture, one metre long.
fn tracedWayAt(uv: vec2f) -> vec3f {
  let to = uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
  return normalize(tracedView.ahead + to.x * tracedView.right + to.y * tracedView.up);
}
fn tracedWayOf(px: vec2u) -> vec3f { return tracedWayAt((vec2f(px) + 0.5 + tracedView.jitter) / tracedView.size); }
// Metres that a pixel is wide, one metre ahead.
fn tracedPixel() -> f32 { return 2.0 * length(tracedView.up) / tracedView.size.y; }
// Where a place is in the picture. In z how far ahead it is: below nothing it lies behind.
fn tracedPlaceIn(c: TracedCamera, at: vec3f) -> vec3f {
  let to = at - c.eye.xyz;
  let far = dot(to, c.ahead.xyz);
  let side = vec2f(dot(to, c.right.xyz) / dot(c.right, c.right), dot(to, c.up.xyz) / dot(c.up, c.up)) / max(far, 1e-6);
  return vec3f(side * vec2f(0.5, -0.5) + 0.5, far);
}

// A way in 32 bits, by laying the ball out on a square (octahedral mapping).
fn tracedPackWay(n: vec3f) -> u32 { return pack2x16snorm(tracedSquareOf(n)); }
fn tracedSquareOf(n: vec3f) -> vec2f {
  let p = n.xy / (abs(n.x) + abs(n.y) + abs(n.z));
  let turned = (1.0 - abs(p.yx)) * select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0));
  return select(turned, p, n.z >= 0.0);
}
fn tracedUnpackWay(w: u32) -> vec3f { return tracedBallOf(unpack2x16snorm(w)); }
fn tracedBallOf(p: vec2f) -> vec3f {
  let z = 1.0 - abs(p.x) - abs(p.y);
  let turned = (1.0 - abs(p.yx)) * select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0));
  return normalize(vec3f(select(turned, p, z >= 0.0), z));
}

// Numbers by chance between 0 and 1, always the same for the same three.
fn tracedChance(px: vec2u, salt: u32) -> vec2f {
  var v = vec3u(px, salt) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> vec3u(16u);
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec2f(v.xy >> vec2u(8u)) / 16777216.0;
}
// The same, with another start for each pixel and from picture to picture spread evenly.
fn tracedDice(px: vec2u, salt: u32) -> vec2f {
  let turn = vec2f((vec2u(12664745u, 9560333u) * (tracedView.number & 0xffffu)) & vec2u(0xffffffu)) / 16777216.0;
  return fract(tracedChance(px, salt) + turn);
}
// A place by chance on a disc of radius 1.
fn tracedOnDisc(dice: vec2f) -> vec2f {
  let angle = 2.0 * TRACED_PI * dice.y;
  return sqrt(dice.x) * vec2f(cos(angle), sin(angle));
}
// Two ways across another one.
fn tracedAcross(n: vec3f) -> mat2x3f {
  let side = select(-1.0, 1.0, n.z >= 0.0);
  let a = -1.0 / (side + n.z);
  let b = n.x * n.y * a;
  return mat2x3f(vec3f(1.0 + side * n.x * n.x * a, side * b, -side * n.x), vec3f(b, side + n.y * n.y * a, -n.y));
}
// Light that a texture can hold. No number that is none may get into what is remembered.
fn tracedSound(c: vec3f) -> vec3f {
  let isNumber = (bitcast<vec3u>(c) & vec3u(0x7f800000u)) != vec3u(0x7f800000u);
  return select(vec3f(0.0), clamp(c, vec3f(0.0), vec3f(6e4)), all(isNumber));
}

// What the sky looks like. The sun itself is only there for those who look straight at it.
fn tracedSky(way: vec3f, hasSun: bool) -> vec3f {
  let up = way.y;
  let over = mix(tracedView.skyEdge, tracedView.skyAbove, pow(max(up, 0.0), 0.5));
  let sky = select(mix(tracedView.skyEdge, tracedView.skyGround, smoothstep(0.0, 0.05, -up)), over, up >= 0.0);
  if (!hasSun || tracedView.sunSize <= 0.0) { return sky; }
  let wide = 1.0 - cos(tracedView.sunSize);
  let isIn = 1.0 - dot(way, tracedView.sunWay) < wide;
  return sky + select(vec3f(0.0), tracedView.sunLight / (2.0 * TRACED_PI * wide), isIn);
}
`;
