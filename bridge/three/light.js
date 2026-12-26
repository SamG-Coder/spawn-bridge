// Light on surfaces, worked out the way Three.js does it, so that a game looks the same in a browser and on Spawn.

import "./pictures.js";

export const shader = `
  const THREE_PI = 3.141592653589793;

  struct ThreeSurface {
      at: vec3f, normal: vec3f, uv: vec2f, color: vec3f, wind: vec4f, pixel: vec2f, takesShade: bool
  }

  // Five looks at the shadows around a place, turned a little differently for each pixel.
  fn threeShadow(at: vec3f, normal: vec3f, pixel: vec2f) -> f32 {
      let seat = threeFrame.shade * vec4f(at + normal * threeFrame.normalBias, 1.0);
      let place = seat.xyz / seat.w;
      let depth_ = place.z + threeFrame.bias;
      if (any(place.xy < vec2f(0.0)) || any(place.xy > vec2f(1.0)) || depth_ > 1.0) {
          return 1.0;
      }
      let turn = fract(52.9829189 * fract(dot(pixel, vec2f(0.06711056, 0.00583715)))) * 2.0 * THREE_PI;
      let wide = threeFrame.radius / threeFrame.shadeSize;
      var sum = 0.0;
      for (var look = 0; look < 5; look++) {
          let angle = f32(look) * 2.399963229728653 + turn;
          let aside = vec2f(cos(angle), sin(angle)) * sqrt((f32(look) + 0.5) / 5.0) * wide;
          let to = vec2f(place.x + aside.x, 1.0 - place.y - aside.y);
          sum += textureSampleCompareLevel(threeShade, shadowSampler, to, depth_);
      }
      return mix(1.0, sum / 5.0, threeFrame.strength);
  }

  fn threeFresnel(least: vec3f, angle: f32) -> vec3f {
      let share = exp2((-5.55473 * angle - 6.98316) * angle);
      return least * (1.0 - share) + share;
  }

  // How much a rough surface mirrors of what comes from everywhere: Karis's fit of the table that Three.js has.
  fn threeMirrored(roughness: f32, facing: f32) -> vec2f {
      let r = roughness * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
      let a = min(r.x * r.x, exp2(-9.28 * facing)) * r.x + r.y;
      return vec2f(-1.04, 1.04) * a + r.zw;
  }

  fn threeGloss(way: vec3f, view: vec3f, normal: vec3f, least: vec3f, roughness: f32) -> vec3f {
      let alpha = pow(max(roughness, 0.045), 2.0);
      let square = alpha * alpha;
      let between = normalize(way + view);
      let toLight = saturate(dot(normal, way));
      let toEye = saturate(dot(normal, view));
      let toBetween = saturate(dot(normal, between));
      let one = toLight * sqrt(square + (1.0 - square) * toEye * toEye);
      let other = toEye * sqrt(square + (1.0 - square) * toLight * toLight);
      let visible = 0.5 / max(one + other, 1e-6);
      let narrow = toBetween * toBetween * (square - 1.0) + 1.0;
      let spread = square / (THREE_PI * narrow * narrow);
      return threeFresnel(least, saturate(dot(view, between))) * (visible * spread);
  }

  // The normal of a surface with a relief, from how its picture lies on it.
  fn threeRelief(normal: vec3f, m: ThreeMaterial, value: vec3f, dp: mat2x3f, duv: mat2x2f, side: f32) -> vec3f {
      let first = cross(dp[1], normal);
      let second = cross(normal, dp[0]);
      let along = first * duv[0].x + second * duv[1].x;
      let up = first * duv[0].y + second * duv[1].y;
      let size = max(dot(along, along), dot(up, up));
      let scale = select(inverseSqrt(size), 0.0, size == 0.0) * side;
      let slope = (value * 2.0 - 1.0) * vec3f(m.relief, 1.0);
      return normalize(along * scale * slope.x + up * scale * slope.y + normal * slope.z);
  }

  // What a surface looks like from the eye: its colour as light, and how much it covers.
  @diagnostic(off, derivative_uniformity)
  fn threeSurface(s: ThreeSurface, m: ThreeMaterial, base: vec4f, isFront: bool, dp: mat2x3f, duv: mat2x2f) -> vec4f {
      let flags = u32(m.flags);
      let albedo = base.rgb * m.color * s.color;
      var light = albedo;
      if (m.kind > 0.5) {
          light = threeLit(s, m, albedo, isFront, dp, duv) + m.glow;
      }
      let hasTone = (flags & 32u) != 0u;
      let isFogLast = threeFrame.fogLast > 0.5;
      if (hasTone && isFogLast) {
          light = threeTone(light);
      }
      if ((flags & 8u) != 0u && threeFrame.air > 0.5) {
          let far = dot(s.at - threeFrame.eye, threeFrame.forward);
          let thick = threeFrame.near * far;
          let amount = select(1.0 - exp(-thick * thick), smoothstep(threeFrame.near, threeFrame.far, far),
              threeFrame.air < 1.5);
          if (isFogLast) {
              let shown = threeFog(threeShown(light), s.at, threeFrame.eye, threeShown(threeFrame.fog), amount);
              light = threeMeant(shown);
          } else {
              light = threeFog(light, s.at, threeFrame.eye, threeFrame.fog, amount);
          }
      }
      if (hasTone && !isFogLast) {
          light = threeTone(light);
      }
      return vec4f(max(light, vec3f(0.0)), base.a * m.opacity);
  }

  @diagnostic(off, derivative_uniformity)
  fn threeLit(s: ThreeSurface, m: ThreeMaterial, albedo: vec3f, isFront: bool, dp: mat2x3f, duv: mat2x2f) -> vec3f {
      let flags = u32(m.flags);
      let side = select(1.0, -1.0, (flags & 3u) == 2u && !isFront);
      var plain = normalize(s.normal) * side;
      if ((flags & 16u) != 0u) {
          plain = normalize(cross(dp[0], dp[1]));
      }
      var normal = plain;
      if (m.layers.y >= 0.0) {
          normal = threeRelief(plain, m, threeValueAt(m, m.layers.y, s.uv, duv[0], duv[1]), dp, duv, side);
      }
      let view = normalize(threeFrame.eye - s.at);
      let isPhysical = m.kind > 1.5;
      let metalness = m.metalness * threeValueAt(m, m.layers.w, s.uv, duv[0], duv[1]).b;
      let bent = max(abs(dpdx(plain)), abs(dpdy(plain)));
      let rough = m.roughness * threeValueAt(m, m.layers.z, s.uv, duv[0], duv[1]).g;
      let roughness = min(max(rough, 0.0525) + max(max(bent.x, bent.y), bent.z), 1.0);
      let least = mix(vec3f(0.04), albedo, metalness);
      let mirrored = threeMirrored(roughness, saturate(dot(normal, view)));
      let whole = mirrored.x + mirrored.y;
      let diffuse = select(albedo, albedo * (1.0 - metalness), isPhysical) / THREE_PI;
      var sum = vec3f(0.0);
      for (var number = 0; number < i32(threeFrame.sunCount); number++) {
          let sun = threeFrame.suns[number];
          var arrives = sun.color.rgb;
          if (number == 0 && threeFrame.hasShade > 0.5 && s.takesShade) {
              arrives *= threeShadow(s.at, normalize(s.normal), s.pixel);
          }
          sum += threeGlow(albedo, normal, sun.way.xyz, view, arrives, s.wind);
          let facing = saturate(dot(normal, sun.way.xyz));
          if (facing <= 0.0) {
              continue;
          }
          if (isPhysical) {
              let lost = threeFresnel(vec3f(0.04), saturate(dot(view, normalize(sun.way.xyz + view))));
              let gloss = threeGloss(sun.way.xyz, view, normal, least, roughness);
              sum += arrives * facing * (gloss * (1.0 + least * (1.0 / whole - 1.0)) + diffuse * (1.0 - lost));
          } else {
              sum += arrives * facing * diffuse;
          }
      }
      let around = threeFrame.ambient
          + mix(threeFrame.ground, threeFrame.sky, 0.5 * dot(normal, threeFrame.up) + 0.5);
      var kept = 1.0;
      if (isPhysical) {
          let single = 0.04 * mirrored.x + mirrored.y;
          let mean = 0.04 + 0.96 * 0.047619;
          kept = 1.0 - single - single * mean / (1.0 - (1.0 - whole) * mean) * (1.0 - whole);
      }
      var open = 1.0;
      if (m.occlusion.x >= 0.0) {
          open = (threeValueAt(m, m.occlusion.x, s.uv, duv[0], duv[1]).r - 1.0) * m.occlusion.y + 1.0;
      }
      return sum + around * diffuse * kept * open;
  }
`;
