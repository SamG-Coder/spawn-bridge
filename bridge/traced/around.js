// Light from all around: what walls, floors and the sky give to each other. A grid of places, the probes, keeps from
// where how much light comes, and how far one sees from there, so that no light goes through a wall. `gather.js` fills
// it. Without a grid, all has the same plain light.

/** Numbers of a probe: its light, and how far it sees, on the square of a ball of 8 by 8 ways. */
export const PROBE = 80;

export const shader = `
// For each probe: the mean light and how many rounds are in it, the same times x, y and z of its way, with the share of
// rays in w that did not end within something, and 64 times how far it is, with the square of that.
var<storage, read> tracedProbes: array<vec4u>;
const TRACED_PROBE = ${PROBE / 4}u;
const TRACED_WAYS = 8u;

fn tracedProbeAt(cell: vec3u) -> vec3f { return tracedView.gridStart + tracedView.gridStep * vec3f(cell); }
fn tracedProbeOf(cell: vec3u) -> u32 {
  return TRACED_PROBE * (cell.x + tracedView.gridCount.x * (cell.y + tracedView.gridCount.y * cell.z));
}
// How far a probe sees along a way, and the square of it.
fn tracedSeesFar(probe: u32, way: vec3f) -> vec2f {
  let last = f32(TRACED_WAYS) - 1.001;
  let at = clamp((tracedSquareOf(way) * 0.5 + 0.5) * f32(TRACED_WAYS) - 0.5, vec2f(0.0), vec2f(last));
  let cell = vec2u(at);
  let f = fract(at);
  var sum = vec2f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let off = vec2u(k & 1u, k >> 1u);
    let i = cell.x + off.x + TRACED_WAYS * (cell.y + off.y);
    let part = mix(1.0 - f, f, vec2f(off));
    sum += part.x * part.y * unpack2x16float(tracedProbes[probe + 4u + (i >> 2u)][i & 3u]);
  }
  return sum;
}
// The light that comes to a surface from all around: what a white one would send back.
fn tracedAround(at: vec3f, n: vec3f, wo: vec3f) -> vec3f { return tracedAsked(at, n, wo, n, 2.0); }
// The same, but what a rough surface mirrors.
fn tracedAroundIn(at: vec3f, n: vec3f, wo: vec3f, way: vec3f) -> vec3f { return tracedAsked(at, n, wo, way, 2.4); }

fn tracedAsked(at: vec3f, n: vec3f, wo: vec3f, way: vec3f, sharp: f32) -> vec3f {
  if (tracedView.probes == 0u) { return tracedView.around; }
  // A little away from the surface, or the probes behind it would count as much as those before it.
  let begin = at + tracedView.gridStep * (0.2 * n + 0.1 * wo);
  let g = clamp((begin - tracedView.gridStart) / tracedView.gridStep, vec3f(0.0), vec3f(tracedView.gridCount) - 1.001);
  let cell = vec3u(max(g, vec3f(0.0)));
  let f = g - vec3f(cell);
  var sum = vec4f(0.0);
  for (var k = 0u; k < 8u; k++) {
    let off = vec3u(k & 1u, (k >> 1u) & 1u, k >> 2u);
    let there = min(cell + off, tracedView.gridCount - 1u);
    let probe = tracedProbeOf(there);
    let mean = bitcast<vec4f>(tracedProbes[probe]);
    if (mean.w == 0.0) { continue; }
    let x = bitcast<vec4f>(tracedProbes[probe + 1u]);
    let y = bitcast<vec4f>(tracedProbes[probe + 2u]);
    let z = bitcast<vec4f>(tracedProbes[probe + 3u]);
    let place = tracedProbeAt(there);
    let part = mix(1.0 - f, f, vec3f(off));
    let turned = dot(normalize(place - at), n) * 0.5 + 0.5;
    var much = part.x * part.y * part.z * (turned * turned + 0.05) * x.w;
    let to = begin - place;
    let far = length(to);
    let sees = tracedSeesFar(probe, to / max(far, 1e-4));
    if (far > sees.x) {
      let uneven = abs(sees.y - sees.x * sees.x) + 1e-5;
      let free = uneven / (uneven + tracedSquare(far - sees.x));
      much *= max(free * free * free, 1e-4);
    }
    much += 1e-7;
    let light = max(mean.rgb + sharp * (way.x * x.rgb + way.y * y.rgb + way.z * z.rgb), 0.05 * mean.rgb);
    sum += vec4f(much * light, much);
  }
  if (sum.w <= 0.0) { return tracedView.around; }
  return sum.rgb / sum.w;
}
`;
