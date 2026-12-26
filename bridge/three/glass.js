// What can be seen through. The renderer has put it in order, the farthest first.

import "./scene.js";

export const schema = { count: "u32" };
export const local = true;
export const vertexCount = 192;
export const instances = "bridge_three_glass_count";
export const pointerEvents = "none";

/** Its own light is added, and what is behind it is dimmed by how much it covers. */
const OVER = { srcFactor: "one", dstFactor: "one-minus-src-alpha" };
export const pipeline = { cullMode: "none", depthWriteEnabled: false, blend: { color: OVER, alpha: OVER } };

export const shader = `
  struct VertexOutput {
      @builtin(position) to: vec4f,
      place: vec3f,
      normal: vec3f,
      uv: vec2f,
      color: vec3f,
      wind: vec4f,
      which: vec2f,
  }

  fn vertex(v: VertexInput, k: Thing, j: u32) -> VertexOutput {
      if (j >= u32(threeFrame.counts.z)) {
          return VertexOutput(threeNowhere(), vec3f(0.0), vec3f(0.0), vec2f(0.0), vec3f(0.0), vec4f(0.0), vec2f(0.0));
      }
      let o = threeCorner(threeGlass[j], v.vertexIndex);
      return VertexOutput(threeClip(o.at), o.at, o.normal, o.uv, o.color, o.wind, vec2f(o.material, o.takesShade));
  }

  @diagnostic(off, derivative_uniformity)
  fn fragment(c: VertexOutput) -> vec4f {
      let material = threeMaterials[u32(c.which.x + 0.5)];
      // Three.js counts rows of pixels from below.
      let slopes = mat2x3f(dpdx(c.place), -dpdy(c.place));
      let steps = mat2x2f(dpdx(c.uv), -dpdy(c.uv));
      let base = threeColorAt(material, c.uv, steps[0], steps[1]);
      if (threeIsHidden(material, c.frontFacing) || base.a * material.opacity < material.alphaTest) {
          discard;
      }
      let surface = ThreeSurface(c.place, c.normal, c.uv, c.color, c.wind, vec2f(c.pixel), c.which.y > 0.5);
      let seen = threeSurface(surface, material, base, c.frontFacing, slopes, steps);
      // Light that is only added, such as that of a flame, covers nothing.
      return vec4f(seen.rgb * seen.a, select(seen.a, 0.0, (u32(material.flags) & 256u) != 0u));
  }
`;
