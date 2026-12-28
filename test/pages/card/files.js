// A small renderer in Spawn's form for the tests of the plain card: a buffer that the card fills, a picture that builds
// on the one before, a part with corners of its own, and the display.

const numbers = {
  buffers: { cardSums: () => 16 },
  passes: [{ label: "sums", shader: "cardSum", count: 4 }],
  shader: `
    var<storage, read_write> cardSums: array<u32>;
    @compute @workgroup_size(4) fn cardSum(@builtin(global_invocation_id) id: vec3u) { cardSums[id.x] = 10u * id.x; }
  `,
};

const grows = {
  textures: { cardGrown: { format: "rgba8unorm", size: [8, 8] } },
  passes: [{ label: "grows", shader: "cardGrow", target: "cardGrown" }],
  // One step more in each picture, up to what the buffer says.
  shader: `
    var<storage, read> cardSums: array<u32>;
    fn cardGrow(p: Pixel) -> vec4f {
      let before = textureLoad(cardGrown, p.px, 0);
      return vec4f(min(before.r + 0.2, f32(cardSums[3]) / 50.0), p.uv, 1.0);
    }
  `,
};

/** The left half of the display is red as far as the picture has grown, the right half is blue. */
const shows = {
  vertexCount: 6,
  instances: () => 2,
  pipeline: { depthCompare: "always", depthWriteEnabled: false },
  shader: `
    struct VertexOutput { @builtin(position) to: vec4f, side: u32 }
    fn vertex(v: VertexInput, k: Thing, j: u32) -> VertexOutput {
      let corner = array<vec2f, 6>(
        vec2f(0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0));
      let at = corner[v.vertexIndex];
      return VertexOutput(vec4f(at.x - 1.0 + f32(j), at.y * 2.0 - 1.0, 0.5, 1.0), j);
    }
    fn overlay(c: VertexOutput) -> vec4f {
      if (c.side == 1u) { return vec4f(0.0, 0.0, 1.0, 1.0); }
      return vec4f(textureLoad(cardGrown, vec2u(0u), 0).r, 0.0, 0.0, 1.0);
    }
  `,
};

export const files = { "numbers.js": numbers, "grows.js": grows, "shows.js": shows };
