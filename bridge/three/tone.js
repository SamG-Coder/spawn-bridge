// The last steps: from the light of the scene to what a screen can show, with the curves of Three.js, and smooth edges.

export const shader = `
  // Light as the screen holds it, and back.
  fn threeShown(light: vec3f) -> vec3f {
      let high = 1.055 * pow(max(light, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055;
      return select(high, light * 12.92, light <= vec3f(0.0031308));
  }

  fn threeMeant(color: vec3f) -> vec3f {
      return select(pow((color + 0.055) / 1.055, vec3f(2.4)), color / 12.92, color <= vec3f(0.04045));
  }

  fn threeTone(light: vec3f) -> vec3f {
      let color = light * threeFrame.exposure;
      switch (i32(threeFrame.tone)) {
          case 1: { return saturate(color); }
          case 2: { return saturate(color / (vec3f(1.0) + color)); }
          case 3: {
              let low = max(vec3f(0.0), color - 0.004);
              return pow((low * (6.2 * low + 0.5)) / (low * (6.2 * low + 1.7) + 0.06), vec3f(2.2));
          }
          case 4: { return threeFilmic(color / 0.6); }
          case 6: { return threeAgx(color); }
          case 7: { return threeNeutral(color); }
          default: { return light; }
      }
  }

  fn threeFilmic(light: vec3f) -> vec3f {
      let inward = mat3x3f(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      let outward = mat3x3f(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      let v = inward * light;
      return saturate(outward * ((v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081)));
  }

  fn threeAgx(light: vec3f) -> vec3f {
      let wide = mat3x3f(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956);
      let narrow = mat3x3f(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187);
      let inset = mat3x3f(0.856627153, 0.137318973, 0.111898213, 0.095121241, 0.761241991, 0.076799419,
          0.048251606, 0.101439036, 0.811302368);
      let outset = mat3x3f(1.127100582, -0.141329763, -0.141329763, -0.110606643, 1.157823702, -0.110606643,
          -0.016493939, -0.016493939, 1.251936407);
      let x = saturate((log2(max(inset * (wide * light), vec3f(1e-10))) + 12.47393) / 16.499999);
      let y = x * x;
      let z = y * y;
      let curve = 15.5 * z * y - 40.14 * z * x + 31.96 * z - 6.868 * y * x + 0.4298 * y + 0.1191 * x - 0.00232;
      return saturate(narrow * pow(max(vec3f(0.0), outset * curve), vec3f(2.2)));
  }

  fn threeNeutral(light: vec3f) -> vec3f {
      let low = min(light.r, min(light.g, light.b));
      let color = light - select(0.04, low - 6.25 * low * low, low < 0.08);
      let peak = max(color.r, max(color.g, color.b));
      if (peak < 0.76) {
          return color;
      }
      let least = 1.0 - 0.0576 / (peak + 0.24 - 0.76);
      return mix(color * least / peak, vec3f(least), 1.0 - 1.0 / (0.15 * (peak - least) + 1.0));
  }

  // The picture as the eye weighs it, for finding edges.
  fn threeWeight(uv: vec2f) -> f32 {
      return sqrt(dot(scene(uv).rgb, vec3f(0.299, 0.587, 0.114)));
  }

  // Edges are found in the finished picture and mixed along their way, because the engine draws one sample a pixel.
  fn post(seen: vec3f, uv: vec2f) -> vec3f {
      if (threeFrame.smoothing < 0.5) {
          return seen;
      }
      let texel = 1.0 / camera.resolution;
      // A blade of grass that catches the sun in a single pixel would flicker. It gets no brighter than what is beside.
      let sides = max(max(threeWeight(uv - texel * vec2f(1.0, 0.0)), threeWeight(uv + texel * vec2f(1.0, 0.0))),
          max(threeWeight(uv - texel * vec2f(0.0, 1.0)), threeWeight(uv + texel * vec2f(0.0, 1.0))));
      let own = sqrt(dot(seen, vec3f(0.299, 0.587, 0.114)));
      let c = seen * pow(min(sides / max(own, 0.001), 1.0), 2.0);
      let a = threeWeight(uv + texel * vec2f(-0.5, -0.5));
      let b = threeWeight(uv + texel * vec2f(0.5, -0.5));
      let d = threeWeight(uv + texel * vec2f(-0.5, 0.5));
      let e = threeWeight(uv + texel * vec2f(0.5, 0.5));
      let middle = sqrt(dot(c, vec3f(0.299, 0.587, 0.114)));
      let least = min(middle, min(min(a, b), min(d, e)));
      let most = max(middle, max(max(a, b), max(d, e)));
      if (most - least < max(0.04, most * 0.12)) {
          return c;
      }
      var way = vec2f(-((a + b) - (d + e)), (a + d) - (b + e));
      let weak = max((a + b + d + e) * 0.03125, 0.0078125);
      way = clamp(way / (min(abs(way.x), abs(way.y)) + weak), vec2f(-8.0), vec2f(8.0)) * texel;
      let near = 0.5 * (scene(uv - way / 6.0).rgb + scene(uv + way / 6.0).rgb);
      let wide = near * 0.5 + 0.25 * (scene(uv - way * 0.5).rgb + scene(uv + way * 0.5).rgb);
      let weight = sqrt(dot(wide, vec3f(0.299, 0.587, 0.114)));
      return select(wide, near, weight < least || weight > most);
  }
`;
