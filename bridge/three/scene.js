// What all parts of the picture share: the numbers of the scene, and how a corner of it is found.

import "./light.js";
import "./look.js";
import "./shade.js";
import "./tone.js";

export const FRAME = 100;

export const buffers = {
  threeFrame: new Float32Array(FRAME),
  threeGame: new Float32Array(16),
  threeCorners: new Uint32Array(1),
  threeIndices: new Uint32Array(1),
  threeThings: new Float32Array(16),
  threeMaterials: new Float32Array(28),
  threeSolid: new Uint32Array(2),
  threeLeafy: new Uint32Array(2),
  threeGlass: new Uint32Array(2),
  threeCast: new Uint32Array(2),
};

export const shader = `
  struct ThreeSun { way: vec4f, color: vec4f }

  // The same order as in frame.js.
  struct ThreeFrame {
      clip: mat4x4f,
      shade: mat4x4f,
      eye: vec3f, time: f32,
      forward: vec3f, fogLast: f32,
      ambient: vec3f, exposure: f32,
      sky: vec3f, tone: f32,
      ground: vec3f, air: f32,
      up: vec3f, smoothing: f32,
      suns: array<ThreeSun, 3>,
      bias: f32, normalBias: f32, radius: f32, strength: f32,
      fog: vec3f, near: f32,
      far: f32, sunCount: f32, shadeSize: f32, hasShade: f32,
      back: vec4f,
      counts: vec4f,
  }

  // The same order as in materials.js.
  struct ThreeMaterial {
      color: vec3f, opacity: f32,
      glow: vec3f, alphaTest: f32,
      roughness: f32, metalness: f32, relief: vec2f,
      layers: vec4f,
      across: vec3f, kind: f32,
      down: vec3f, flags: f32,
      occlusion: vec4f,
  }

  struct ThreeThing { x: vec4f, y: vec4f, z: vec4f, paint: vec4f }

  var<uniform> threeFrame: ThreeFrame;
  var<uniform> threeGame: array<vec4f, 4>;
  var<storage, read> threeCorners: array<u32>;
  var<storage, read> threeIndices: array<u32>;
  var<storage, read> threeThings: array<ThreeThing>;
  var<storage, read> threeMaterials: array<ThreeMaterial>;
  var<storage, read> threeSolid: array<vec2u>;
  var<storage, read> threeLeafy: array<vec2u>;
  var<storage, read> threeGlass: array<vec2u>;
  var<storage, read> threeCast: array<vec2u>;

  struct ThreeCorner {
      at: vec3f, normal: vec3f, uv: vec2f, color: vec3f, wind: vec4f, material: f32, takesShade: f32
  }

  fn threeDirection(word: u32) -> vec3f {
      let flat_ = unpack2x16snorm(word);
      var way = vec3f(flat_, 1.0 - abs(flat_.x) - abs(flat_.y));
      if (way.z < 0.0) {
          let folded = (1.0 - abs(flat_.yx)) * select(vec2f(-1.0), vec2f(1.0), flat_ >= vec2f(0.0));
          way = vec3f(folded, way.z);
      }
      return normalize(way);
  }

  // One corner of a piece, where it is in the world. A piece is a thing and the first of its indices.
  fn threeCorner(piece: vec2u, number: u32) -> ThreeCorner {
      let thing = threeThings[piece.x];
      let x = vec3f(thing.x.x, thing.y.x, thing.z.x);
      let y = vec3f(thing.x.y, thing.y.y, thing.z.y);
      let z = vec3f(thing.x.z, thing.y.z, thing.z.z);
      let base = vec3f(thing.x.w, thing.y.w, thing.z.w);
      let isMirrored = dot(cross(x, y), z) < 0.0;
      // In a mirror, triangles run the other way round.
      let turned = select(number, number - number % 3u + 2u - number % 3u, isMirrored);
      let from_ = threeIndices[piece.y + turned] * 10u;
      let place = vec3f(
          bitcast<f32>(threeCorners[from_]),
          bitcast<f32>(threeCorners[from_ + 1u]),
          bitcast<f32>(threeCorners[from_ + 2u]),
      );
      let n = threeDirection(threeCorners[from_ + 3u]);
      let red = unpack2x16float(threeCorners[from_ + 6u]);
      let blue = unpack2x16float(threeCorners[from_ + 7u]);
      let which = thing.paint.w;
      let material = threeMaterials[u32(which * 0.5)];
      let flags = u32(material.flags);
      let spot = vec3f(bitcast<f32>(threeCorners[from_ + 4u]), bitcast<f32>(threeCorners[from_ + 5u]), 1.0);
      var corner: ThreeCorner;
      corner.wind = vec4f(unpack2x16float(threeCorners[from_ + 8u]), unpack2x16float(threeCorners[from_ + 9u]));
      corner.at = threeMove(base + x * place.x + y * place.y + z * place.z, corner.wind, base, threeFrame.time);
      corner.normal = normalize((cross(y, z) * n.x + cross(z, x) * n.y + cross(x, y) * n.z)
          * select(1.0, -1.0, isMirrored));
      corner.uv = vec2f(dot(material.across, spot), dot(material.down, spot));
      corner.color = thing.paint.rgb * select(vec3f(1.0), vec3f(red, blue.x), (flags & 4u) != 0u);
      corner.material = floor(which * 0.5);
      corner.takesShade = which % 2.0;
      return corner;
  }

  fn threeClip(at: vec3f) -> vec4f {
      return threeFrame.clip * vec4f(at, 1.0);
  }

  // Somewhere that nobody sees: the engine may draw more copies than there are.
  fn threeNowhere() -> vec4f {
      return vec4f(2.0, 2.0, 2.0, 1.0);
  }

  // The slopes have to be known before anybody decides what to look at, so they are handed over.
  fn threeColorAt(material: ThreeMaterial, uv: vec2f, dx: vec2f, dy: vec2f) -> vec4f {
      if (material.layers.x < 0.0) {
          return vec4f(1.0);
      }
      return textureSampleGrad(threeColors, repeatSampler, threeWithin(material, uv), i32(material.layers.x), dx, dy);
  }

  fn threeValueAt(material: ThreeMaterial, layer: f32, uv: vec2f, dx: vec2f, dy: vec2f) -> vec3f {
      if (layer < 0.0) {
          return vec3f(1.0);
      }
      return textureSampleGrad(threeValues, repeatSampler, threeWithin(material, uv), i32(layer), dx, dy).rgb;
  }

  // Pictures that are not to be repeated end at the middle of their last texel.
  fn threeWithin(material: ThreeMaterial, uv: vec2f) -> vec2f {
      let flags = u32(material.flags);
      let edge = 0.5 / vec2f(textureDimensions(threeColors));
      let clamped = clamp(uv, edge, 1.0 - edge);
      return select(uv, clamped, vec2<bool>((flags & 64u) != 0u, (flags & 128u) != 0u));
  }

  // Whether a side of a triangle is not meant to be seen.
  fn threeIsHidden(material: ThreeMaterial, isFront: bool) -> bool {
      let side = u32(material.flags) & 3u;
      return (side == 0u && !isFront) || (side == 1u && isFront);
  }
`;
