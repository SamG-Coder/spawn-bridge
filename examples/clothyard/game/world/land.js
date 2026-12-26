// The ground, the sky and the light of a late October afternoon.

import {
  BackSide,
  BufferAttribute,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { air, airy } from "./air.js";
import { distanceToPath } from "./layout.js";
import { picture } from "./models.js";

/** The sun is low, so that it shines through the leaves. */
export const SUN = new Vector3(-0.55, 0.62, -0.56).normalize();
const HAZE = "#b9b3a0";
/** How thick the haze is. */
const THICK = 0.0038;
/** Metres around the archer that have shadows. */
const SHADOWS = 34;

export async function buildLand(scene, plan, folder, ease) {
  const maps = await Promise.all([picture(`${folder}/ground.png`, true), picture(`${folder}/ground-normal.png`)]);
  scene.add(ground(plan, maps));
  scene.add(sky());
  scene.fog = new FogExp2(HAZE, THICK);
  scene.background = new Color(HAZE);
  const sun = new DirectionalLight("#ffcf90", 10);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(ease < 1 ? 1536 : 3072);
  Object.assign(sun.shadow.camera, {
    left: -SHADOWS,
    right: SHADOWS,
    top: SHADOWS,
    bottom: -SHADOWS,
    near: 1,
    far: 160,
  });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target, new HemisphereLight("#b8cbe8", "#7a5a34", 1.9));
  air.sun.value.set(SUN.x, SUN.y, SUN.z, THICK);
  return {
    /** Shadows follow the archer, in whole steps of the shadow's own picture, or their edges would swim. */
    update({ x, y, z }, forward) {
      const step = (2 * SHADOWS) / sun.shadow.mapSize.x;
      const middle = new Vector3(x, y, z).addScaledVector(forward, SHADOWS * 0.6);
      const right = new Vector3().crossVectors(new Vector3(0, 1, 0), SUN).normalize();
      const up = new Vector3().crossVectors(SUN, right);
      const [a, b] = [right, up].map((axis) => Math.round(middle.dot(axis) / step) * step);
      const c = middle.dot(SUN);
      middle.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN, c);
      sun.target.position.copy(middle);
      sun.position.copy(middle).addScaledVector(SUN, 80);
    },
  };
}

function ground({ path, height }, [map, normalMap]) {
  const [xs, zs] = [0, 1].map((axis) => path.map((at) => at[axis]));
  const edge = 95;
  const [left, back] = [Math.min(...xs) - edge, Math.min(...zs) - edge];
  const [wide, deep] = [Math.max(...xs) + edge - left, Math.max(...zs) + edge - back];
  const shape = new PlaneGeometry(wide, deep, Math.round(wide / 1.6), Math.round(deep / 1.6));
  shape.rotateX(-Math.PI / 2);
  shape.translate(left + wide / 2, 0, back + deep / 2);
  const { position, uv } = shape.attributes;
  const color = new Float32Array(position.count * 3);
  const [litter, trodden] = [new Color("#ffe2bd"), new Color("#e0c19c")];
  const mixed = new Color();
  for (let index = 0; index < position.count; index += 1) {
    const [x, z] = [position.getX(index), position.getZ(index)];
    position.setY(index, height(x, z));
    uv.setXY(index, x / 2.6, z / 2.6);
    const away = distanceToPath(path, x, z);
    const patch = 0.82 + 0.18 * Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2);
    mixed.lerpColors(trodden, litter, Math.min(Math.max((away - 0.6) / 1.8, 0), 1)).multiplyScalar(patch);
    mixed.toArray(color, index * 3);
  }
  shape.setAttribute("color", new BufferAttribute(color, 3));
  shape.setAttribute("wind", new BufferAttribute(new Float32Array(position.count * 4), 4));
  shape.computeVertexNormals();
  const material = airy(new MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: 0.96 }));
  const mesh = new Mesh(shape, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** A dome with a colour in each corner: pale at the edge, golden at the sun. It goes with the archer. */
function sky() {
  const shape = new SphereGeometry(400, 64, 40);
  const { position } = shape.attributes;
  const color = new Float32Array(position.count * 3);
  const [low, high] = [new Color("#d8c9a8"), new Color("#5f8cc4")];
  const [warm, mixed, way] = [new Color("#ffc476"), new Color(), new Vector3()];
  for (let index = 0; index < position.count; index += 1) {
    way.fromBufferAttribute(position, index).normalize();
    const near = Math.max(way.dot(SUN), 0);
    mixed.lerpColors(low, high, Math.max(way.y, 0) ** 0.55);
    mixed.lerp(warm, 0.75 * near ** 5).multiplyScalar(1 + 1.6 * near ** 60);
    mixed.toArray(color, index * 3);
  }
  shape.setAttribute("color", new BufferAttribute(color, 3));
  const mesh = new Mesh(shape, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }));
  mesh.name = "sky";
  mesh.frustumCulled = false;
  mesh.onBeforeRender = () => {};
  return mesh;
}
