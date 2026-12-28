// What each pixel shows: one ray from the eye, a little aside in each picture. What the other passes need of it is
// packed into one texel.

import { size } from "./view.js";

export const textures = {
  tracedSeen: { format: "rgba32uint", size },
  tracedMoved: { format: "rgba16float", size },
};
export const passes = [{ label: "traced seen", shader: "tracedSees", target: ["tracedSeen", "tracedMoved"] }];

export const shader = `
var<storage, read> tracedTurn: TracedTurn;

// "tracedSeen": how far off it is, its normal, its colour with the roughness, and which thing it is, with 1 added and
// its face in the high bits. All is 0 for the sky. "tracedMoved": how far it has gone in the picture since the last
// one, and how far off it was then.
struct TracedSees { tracedSeen: vec4u, tracedMoved: vec4f }
fn tracedSees(p: Pixel) -> TracedSees {
  let way = tracedWayOf(p.px);
  let hit = tracedFind(tracedView.eye, way);
  if (hit.face == TRACED_NONE) {
    let before = tracedPlaceIn(tracedTurn.before, tracedTurn.before.eye.xyz + way);
    let now = tracedPlaceIn(tracedTurn.now, tracedView.eye + way);
    return TracedSees(vec4u(0u), vec4f(now.xy - before.xy, 0.0, 0.0));
  }
  let s = tracedSurface(hit, way, hit.t * tracedPixel());
  // Where this place of the thing was in the picture before.
  let thing = tracedThings[hit.thing];
  let was = tracedRows(thing.before, vec4f(tracedRows(thing.back, vec4f(s.at, 1.0)), 1.0));
  let before = tracedPlaceIn(tracedTurn.before, was);
  let now = tracedPlaceIn(tracedTurn.now, s.at);
  let packed = vec4u(bitcast<u32>(hit.t), tracedPackWay(s.n), pack4x8unorm(vec4f(sqrt(s.colour), s.rough)),
    (hit.thing + 1u) | (pack4x8snorm(vec4f(tracedSquareOf(s.ng), 0.0, 0.0)) << 16u));
  return TracedSees(packed, vec4f(now.xy - before.xy, length(was - tracedTurn.before.eye.xyz), 0.0));
}
`;
