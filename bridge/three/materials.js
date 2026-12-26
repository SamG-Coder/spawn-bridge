// Materials of Three.js as rows of numbers. `scene.js` has the same rows in its shader.

import { colors, values } from "./pictures.js";

export const NUMBERS = 28;

/** What each kind of material is taken for. */
const KINDS = { MeshBasicMaterial: 0, MeshLambertMaterial: 1, MeshPhongMaterial: 1, MeshToonMaterial: 1 };
const PHYSICAL = 2;
/** Constants of Three.js. */
const CLAMP = 1001;
const ADDITIVE = 2;

/** What throws the shadow of a surface seen from the front, the back, or both. So it does not lie in its own. */
const THROWING = [1, 0, 2];

const warned = new Set();

/** Says something once. */
export function warn(words) {
  if (warned.has(words)) return;
  warned.add(words);
  console.warn(`spawn-bridge: ${words}`);
}

/** Whether a material can be drawn at all. */
export function isKnown({ type }) {
  if (type in KINDS || type === "MeshStandardMaterial" || type === "MeshPhysicalMaterial") return true;
  warn(`${type} cannot be drawn on Spawn, and is left out`);
  return false;
}

/** The numbers of a material. */
export function numbersOf(material) {
  const { color, emissive, map, normalMap, roughnessMap, metalnessMap, aoMap, normalScale } = material;
  const glow = material.emissiveIntensity ?? 1;
  const picture = map ?? normalMap ?? roughnessMap ?? aoMap;
  if (picture?.matrixAutoUpdate) picture.updateMatrix();
  const place = picture?.matrix.elements ?? [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const flags =
    material.side +
    4 * Number(material.vertexColors) +
    8 * Number(material.fog !== false) +
    16 * Number(material.flatShading === true) +
    32 * Number(material.toneMapped !== false) +
    64 * Number(picture?.wrapS === CLAMP) +
    128 * Number(picture?.wrapT === CLAMP) +
    256 * Number(material.blending === ADDITIVE) +
    512 * (material.shadowSide ?? THROWING[material.side]);
  return [
    ...[color?.r ?? 1, color?.g ?? 1, color?.b ?? 1, material.opacity],
    ...[(emissive?.r ?? 0) * glow, (emissive?.g ?? 0) * glow, (emissive?.b ?? 0) * glow, material.alphaTest],
    ...[material.roughness ?? 1, material.metalness ?? 0, normalScale?.x ?? 1, normalScale?.y ?? 1],
    ...[colors.layerOf(map), values.layerOf(normalMap), values.layerOf(roughnessMap), values.layerOf(metalnessMap)],
    ...[place[0], place[3], place[6], KINDS[material.type] ?? PHYSICAL],
    ...[place[1], place[4], place[7], flags],
    ...[values.layerOf(aoMap), material.aoMapIntensity ?? 1, 0, 0],
  ];
}
