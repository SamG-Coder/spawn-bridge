// Everything that throws a shadow, as the sun sees it. Only its picture shows this.

import "./scene.js";

export const schema = { count: "u32" };
export const local = true;
export const vertexCount = 192;
export const instances = "bridge_three_cast_count";
export const pointerEvents = "none";

export const shader = `
  struct VertexOutput {
      @builtin(position) to: vec4f,
      uv: vec2f,
      which: f32,
  }

  fn vertex(v: VertexInput, k: Thing, j: u32) -> VertexOutput {
      if (j >= u32(threeFrame.counts.w)) {
          return VertexOutput(threeNowhere(), vec2f(0.0), 0.0);
      }
      let corner = threeCorner(threeCast[j], v.vertexIndex);
      let seat = threeFrame.shade * vec4f(corner.at, 1.0);
      return VertexOutput(vec4f(seat.xy * 2.0 - seat.w, seat.zw), corner.uv, corner.material);
  }

  @diagnostic(off, derivative_uniformity)
  fn threeCasts(c: VertexOutput) -> bool {
      let material = threeMaterials[u32(c.which + 0.5)];
      let base = threeColorAt(material, c.uv, dpdx(c.uv), dpdy(c.uv));
      let side = (u32(material.flags) >> 9u) & 3u;
      if ((side == 0u && !c.frontFacing) || (side == 1u && c.frontFacing)) {
          return false;
      }
      return base.a * material.opacity >= material.alphaTest;
  }

  fn fragment(c: VertexOutput) -> vec4f {
      return vec4f(1.0);
  }
`;
