// Rays through the scene. `tracedFind` returns the nearest triangle, `tracedIsFree` only whether nothing solid stands
// between two places. A tree over all things leads to the tree of each mesh (`tree.js`), in one loop with one stack.

/** Trees and triangles of all meshes, and the things. The tree over the things lies in front of the others. */
export const buffers = {
  tracedNodes: new Uint32Array(0),
  tracedFaces: new Float32Array(0),
  tracedCorners: new Uint32Array(0),
  tracedThings: new Float32Array(0),
};
/** Numbers of a thing, of a triangle, and of its three corners. */
export const [THING, FACE, CORNERS] = [40, 12, 6];

/** Marks of a thing: what rays go through on their way to a lamp. */
export const CLEAR = 1;

export const shader = `
// A thing: the rows that lead from the world to its mesh, those that lead back, and the same in the picture before.
// In "what": the root of its tree, its material, and its marks.
struct TracedThing { back: array<vec4f, 3>, place: array<vec4f, 3>, before: array<vec4f, 3>, what: vec4u }
var<storage, read> tracedNodes: array<vec4u>;
// A corner and the two edges from there. The next buffer has a normal and a place in the picture for each corner.
var<storage, read> tracedFaces: array<vec4f>;
var<storage, read> tracedCorners: array<vec2u>;
var<storage, read> tracedThings: array<TracedThing>;

const TRACED_LEAF = 0x80000000u;
// As deep as the deepest tree of a mesh and that over the things together, see tree.js.
const TRACED_DEEP = 56u;
// A card that never comes to an end takes the computer with it. No ray in a sound scene takes so many steps.
const TRACED_STEPS = 2048u;
const TRACED_FAR = 1e5;

// How far off, where on the triangle, which triangle, and which thing. "t" counts in lengths of the way.
struct TracedHit { t: f32, b: vec2f, face: u32, thing: u32 }

fn tracedRows(m: array<vec4f, 3>, p: vec4f) -> vec3f { return vec3f(dot(m[0], p), dot(m[1], p), dot(m[2], p)); }
fn tracedOver(way: vec3f) -> vec3f { return 1.0 / select(way, vec3f(1e-20), abs(way) < vec3f(1e-20)); }

// Things with one of the marks in "skips" are not there for this ray. With "toAny" the first triangle ends it.
fn tracedWalk(start: vec3f, way: vec3f, far: f32, skips: u32, toAny: bool) -> TracedHit {
  var hit = TracedHit(far, vec2f(0.0), TRACED_NONE, TRACED_NONE);
  var o = start;
  var d = way;
  var over = tracedOver(way);
  var stack: array<u32, TRACED_DEEP>;
  var depth = 0u;
  // The thing that the ray is in, and how high the stack was before.
  var thing = TRACED_NONE;
  var base = 0u;
  var at = tracedView.root;
  if (at == TRACED_NONE) { return hit; }
  for (var step = 0u; step < TRACED_STEPS; step++) {
    var next = TRACED_NONE;
    if ((at & TRACED_LEAF) == 0u) {
      let n0 = tracedNodes[4u * at];
      let n1 = tracedNodes[4u * at + 1u];
      let n2 = tracedNodes[4u * at + 2u];
      let n3 = tracedNodes[4u * at + 3u];
      let a0 = (bitcast<vec3f>(n0.xyz) - o) * over;
      let a1 = (bitcast<vec3f>(n1.xyz) - o) * over;
      let b0 = (bitcast<vec3f>(n2.xyz) - o) * over;
      let b1 = (bitcast<vec3f>(n3.xyz) - o) * over;
      let aLow = min(a0, a1);
      let aHigh = max(a0, a1);
      let bLow = min(b0, b1);
      let bHigh = max(b0, b1);
      let aNear = max(max(aLow.x, aLow.y), max(aLow.z, 0.0));
      let bNear = max(max(bLow.x, bLow.y), max(bLow.z, 0.0));
      let meetsA = aNear <= min(min(aHigh.x, aHigh.y), min(aHigh.z, hit.t));
      let meetsB = bNear <= min(min(bHigh.x, bHigh.y), min(bHigh.z, hit.t));
      if (meetsA && meetsB) {
        let isA = aNear <= bNear;
        next = select(n2.w, n0.w, isA);
        if (depth < TRACED_DEEP) {
          stack[depth] = select(n0.w, n2.w, isA);
          depth++;
        }
      } else if (meetsA) {
        next = n0.w;
      } else if (meetsB) {
        next = n2.w;
      }
    } else if (thing == TRACED_NONE) {
      let i = (at & 0x7fffffffu) >> 4u;
      if ((tracedThings[i].what.z & skips) == 0u) {
        let back = tracedThings[i].back;
        thing = i;
        base = depth;
        o = tracedRows(back, vec4f(start, 1.0));
        d = tracedRows(back, vec4f(way, 0.0));
        over = tracedOver(d);
        next = tracedThings[i].what.x;
      }
    } else {
      let first = (at & 0x7fffffffu) >> 4u;
      for (var face = first; face < first + (at & 15u); face++) {
        let e1 = tracedFaces[3u * face + 1u].xyz;
        let e2 = tracedFaces[3u * face + 2u].xyz;
        let p = cross(d, e2);
        let size = dot(e1, p);
        if (size == 0.0) { continue; }
        let to = o - tracedFaces[3u * face].xyz;
        let u = dot(to, p) / size;
        let q = cross(to, e1);
        let v = dot(d, q) / size;
        let t = dot(e2, q) / size;
        if (u >= 0.0 && v >= 0.0 && u + v <= 1.0 && t > 0.0 && t < hit.t) {
          hit = TracedHit(t, vec2f(u, v), face, thing);
          if (toAny) { return hit; }
        }
      }
    }
    if (next == TRACED_NONE) {
      if (thing != TRACED_NONE && depth == base) {
        thing = TRACED_NONE;
        o = start;
        d = way;
        over = tracedOver(way);
      }
      if (depth == 0u) { break; }
      depth--;
      next = stack[depth];
    }
    at = next;
  }
  return hit;
}
fn tracedFind(start: vec3f, way: vec3f) -> TracedHit { return tracedWalk(start, way, TRACED_FAR, 0u, false); }
// Glass throws no shadow.
fn tracedIsFree(start: vec3f, way: vec3f, far: f32) -> bool {
  return tracedWalk(start, way, far, ${CLEAR}u, true).face == TRACED_NONE;
}
// A place a little off a surface, so that a ray from there does not meet the surface itself.
fn tracedOff(at: vec3f, ng: vec3f) -> vec3f {
  let most = max(max(abs(at.x), abs(at.y)), abs(at.z));
  return at + ng * (2e-4 + 4e-6 * most);
}
`;
