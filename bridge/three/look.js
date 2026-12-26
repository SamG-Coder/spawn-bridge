// The part of the picture that belongs to the game: how things move in the wind, what the sun does behind them, and
// what the air does to their colours.
//
// Put a file of the same name into your `overrides` to have it your way. It has to have all three functions.
//
// - `threeMove` moves a corner. `at` is where it is in the world, `wind` is the attribute of that name (or nothing),
//   and `base` is where the middle of its object is. Shadows move along.
// - `threeGlow` adds light where the sun reaches a surface, on either side of it: through leaves, for example. `color`
//   is that of the surface, `sun` is the light that arrives after shadows, and `toSun` and `toEye` are directions.
// - `threeFog` mixes in the fog. `amount` is what `scene.fog` makes of the distance, from 0 to 1.
//
// All may read `threeGame[0]` to `threeGame[3]`: what the game has said with `renderer.uniforms[0].set(x, y, z, w)`.
// Everything is in the units of the world, and colours are light, except where `isFogLast` says otherwise.

/**
 * Three.js lays the fog over the finished colours, after tone mapping, and mixes them as the screen holds them. So does
 * this. In a file of your own you may leave this line out: `threeFog` then gets light, and tone mapping comes after it.
 */
export const isFogLast = true;

export const shader = `
  fn threeMove(at: vec3f, wind: vec4f, base: vec3f, time: f32) -> vec3f {
      return at;
  }

  fn threeGlow(color: vec3f, normal: vec3f, toSun: vec3f, toEye: vec3f, sun: vec3f, wind: vec4f) -> vec3f {
      return vec3f(0.0);
  }

  fn threeFog(color: vec3f, at: vec3f, eye: vec3f, fogColor: vec3f, amount: f32) -> vec3f {
      return mix(color, fogColor, amount);
  }
`;
