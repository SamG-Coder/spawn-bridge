// The colour behind everything: `scene.background`.

import "./scene.js";

export const schema = { count: "u32" };
export const local = true;
export const vertexCount = 6;
export const instances = "bridge_three_back_count";
export const pointerEvents = "none";
export const pipeline = { depthCompare: "always", depthWriteEnabled: false };

export const shader = `
  struct VertexOutput {
      @builtin(position) to: vec4f,
  }

  fn vertex(v: VertexInput, k: Thing) -> VertexOutput {
      return VertexOutput(vec4f(quad(v.vertexIndex) * 2.0 - 1.0, 0.5, 1.0));
  }

  fn fragment(c: VertexOutput) -> vec4f {
      return vec4f(threeFrame.back.rgb, 1.0);
  }
`;
