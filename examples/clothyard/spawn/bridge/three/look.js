// The wind, the haze and the light in the leaves, for Spawn. The same formulas as in `game/world/air.js`.
//
// `threeGame[0]` is `air.sway` and `threeGame[1]` is `air.sun`. The game sets both in every frame.

export const shader = `
  fn threeMove(at: vec3f, wind: vec4f, base: vec3f, time: f32) -> vec3f {
      let sway = threeGame[0];
      let own = dot(base.xz, vec2f(0.21, 0.33));
      let gust = sin(sway.w * 1.3 + own + dot(at.xz, vec2f(0.09, 0.07)));
      let bend = wind.x * sway.z * (0.10 + 0.09 * gust + 0.03 * sin(sway.w * 2.45 + at.y + own));
      let beat = sway.w * (7.0 + 4.0 * fract(own)) + wind.y * 6.283 + own;
      let flutter = vec3f(sin(beat), 0.6 * cos(beat * 1.3), sin(beat * 0.8 + 1.0)) * wind.z * 0.2 * sway.z;
      return at + vec3f(sway.x, -0.12, sway.y) * bend + flutter;
  }

  fn threeGlow(color: vec3f, normal: vec3f, toSun: vec3f, toEye: vec3f, sun: vec3f, wind: vec4f) -> vec3f {
      let behind = pow(max(dot(-toSun, toEye), 0.0), 3.0) + 0.28 * max(dot(-normal, toSun), 0.0);
      return sun * color * wind.w * behind * 0.3;
  }

  fn threeFog(color: vec3f, at: vec3f, eye: vec3f, fogColor: vec3f, amount: f32) -> vec3f {
      let way = at - eye;
      let far = max(length(way), 0.001);
      let sun = pow(max(dot(way / far, threeGame[1].xyz), 0.0), 6.0);
      let density = threeGame[1].w;
      let thick = 1.0 - exp(-far * density * (1.0 + 1.2 * exp(-max(at.y, 0.0) * 0.16)));
      return mix(color, fogColor + vec3f(1.0, 0.56, 0.22) * sun * 0.85, thick);
  }
`;
