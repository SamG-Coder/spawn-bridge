// Small things built from simple shapes, each joined into one mesh so that it costs a single draw.

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { airy } from "./air.js";

const UP = new Vector3(0, 1, 0);

/** Joins `[shape, colour, matrix]` into one shape with a colour in every corner. */
export function joined(parts) {
  const [position, normal, uv, color] = [[], [], [], []];
  const tint = new Color();
  for (const [shape, paint, matrix] of parts) {
    const plain = shape.index ? shape.toNonIndexed() : shape.clone();
    if (matrix) plain.applyMatrix4(matrix);
    tint.set(paint);
    const { count } = plain.attributes.position;
    position.push(...plain.attributes.position.array);
    normal.push(...plain.attributes.normal.array);
    uv.push(...(plain.attributes.uv?.array ?? new Float32Array(count * 2)));
    for (let index = 0; index < count; index += 1) color.push(tint.r, tint.g, tint.b);
  }
  const all = new BufferGeometry();
  const put = (name, values, size) => all.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  put("position", position, 3);
  put("normal", normal, 3);
  put("uv", uv, 2);
  put("color", color, 3);
  return still(all);
}

/** Says that nothing of a shape moves in the wind. */
export function still(shape) {
  shape.setAttribute("wind", new BufferAttribute(new Float32Array(shape.attributes.position.count * 4), 4));
  return shape;
}

/** A matrix that moves, turns and scales, in the words of three.js. */
export function placed([x, y, z], [a, b, c] = [0, 0, 0], [wide, high, deep] = [1, 1, 1]) {
  const turn = new Matrix4().makeRotationX(a);
  turn.premultiply(new Matrix4().makeRotationY(b)).premultiply(new Matrix4().makeRotationZ(c));
  return turn.multiply(new Matrix4().makeScale(wide, high, deep)).premultiply(new Matrix4().makeTranslation(x, y, z));
}

/** A matrix that lays a shape of height 1 along the y axis between two places. */
export function between(from, to) {
  const [a, b] = [new Vector3(...from), new Vector3(...to)];
  const way = b.clone().sub(a);
  const long = way.length();
  const turn = new Quaternion().setFromUnitVectors(UP, way.divideScalar(long));
  return new Matrix4().compose(a.add(b).multiplyScalar(0.5), turn, new Vector3(1, long, 1));
}

/** A mesh in the light and the haze of the wood. */
export function thing(shape, look = {}) {
  const material = airy(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...look }));
  const mesh = new Mesh(shape, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
