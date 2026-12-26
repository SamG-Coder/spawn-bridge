// The numbers of a frame: where the eye is, and what shines. `scene.js` has them in the same order in its shader.

import * as look from "./look.js";
import { warn } from "./materials.js";
import { buffers, FRAME } from "./scene.js";
import { shade } from "./shade.js";

/** Lights like the sun that the shader has room for. */
const SUNS = 3;

const AIR = { none: 0, linear: 1, thick: 2 };

/** Collects the lights of a scene. */
export class Lights {
  ambient = [0, 0, 0];
  sky = [0, 0, 0];
  ground = [0, 0, 0];
  up = [0, 1, 0];
  suns = [];

  add(light) {
    const shine = ({ r, g, b }) => [r, g, b].map((part) => part * light.intensity);
    const more = (sum, color) => sum.map((part, index) => part + shine(color)[index]);
    if (light.isDirectionalLight) {
      if (this.suns.length < SUNS) this.suns.push({ light, color: shine(light.color) });
      else warn(`only ${SUNS} directional lights shine at once`);
    } else if (light.isHemisphereLight) {
      this.sky = more(this.sky, light.color);
      this.ground = more(this.ground, light.groundColor);
      this.up = wayOf(light.matrixWorld.elements);
    } else if (light.isAmbientLight) {
      this.ambient = more(this.ambient, light.color);
    } else {
      warn(`${light.type} does not shine on Spawn`);
    }
  }

  /** The light that throws shadows. It is always the first of the suns. */
  get caster() {
    const index = this.suns.findIndex(({ light }) => light.castShadow);
    if (index > 0) this.suns.unshift(...this.suns.splice(index, 1));
    return index < 0 ? null : this.suns[0].light;
  }
}

/** The direction to a place from another. */
function wayOf(to, from) {
  const way = [12, 13, 14].map((index) => to[index] - (from?.[index] ?? 0));
  const length = Math.hypot(...way) || 1;
  return way.map((part) => part / length);
}

/** What the camera sees, as a matrix. Three.js counts depth from -1 to 1, graphics cards from 0 to 1. */
export function deeper(m) {
  const clip = Float64Array.from(m);
  for (let column = 0; column < 16; column += 4) clip[column + 2] = (m[column + 2] + m[column + 3]) / 2;
  return clip;
}

/** The numbers of the shadows that are on the graphics card. They stay when nobody draws new ones. */
const shadow = { matrix: new Float64Array(16), count: 0 };

export function aim(caster, count) {
  shadow.matrix.set(caster.shadow.matrix.elements);
  shadow.count = count;
}

const none = { r: 0, g: 0, b: 0 };

/** Sends the numbers of a frame. `counts` are the pieces of the three parts that the eye sees. */
export function sendFrame({ renderer, scene, camera, clip, lights, caster, counts, isSmooth }) {
  const eye = camera.matrixWorld.elements;
  const { fog } = scene;
  const air = !fog ? AIR.none : fog.isFogExp2 ? AIR.thick : AIR.linear;
  const color = ({ r, g, b }) => [r, g, b];
  const background = scene.background?.isColor ? scene.background : renderer.clearColor;
  if (scene.background && !scene.background.isColor) warn("a background can only be a color");
  const looks = caster?.shadow;
  const suns = Array.from({ length: SUNS }, (_, index) => {
    const sun = lights.suns[index];
    if (!sun) return [0, 1, 0, 0, 0, 0, 0, 0];
    return [...wayOf(sun.light.matrixWorld.elements, sun.light.target.matrixWorld.elements), 0, ...sun.color, 0];
  });
  const long = Math.hypot(eye[8], eye[9], eye[10]) || 1;
  const numbers = [
    ...deeper(clip),
    ...shadow.matrix,
    ...[eye[12], eye[13], eye[14], renderer.time],
    ...[-eye[8] / long, -eye[9] / long, -eye[10] / long, Number(look.isFogLast ?? false)],
    ...[...lights.ambient, renderer.toneMappingExposure],
    ...[...lights.sky, renderer.toneMapping],
    ...[...lights.ground, air],
    ...[...lights.up, Number(isSmooth)],
    ...suns.flat(),
    ...[looks?.bias ?? 0, looks?.normalBias ?? 0, looks?.radius ?? 1, looks?.intensity ?? 1],
    ...[...color(fog?.color ?? none), fog?.density ?? fog?.near ?? 0],
    ...[fog?.far ?? 1, lights.suns.length, shade.size, Number(Boolean(caster))],
    ...[...color(background), 1],
    ...[...counts, shadow.count],
  ];
  gpu.writeBuffer(buffers.threeFrame, 0, FRAME, Float32Array.from(numbers));
  const said = renderer.uniforms.flatMap(({ x, y, z, w }) => [x, y, z, w]);
  gpu.writeBuffer(buffers.threeGame, 0, 16, Float32Array.from(said));
}
