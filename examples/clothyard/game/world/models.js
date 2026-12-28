// Reads what `grow/grow.js` has written: the shapes of the forest, and their pictures.

import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  FrontSide,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from "three";
import { airy } from "./air.js";

/** Bytes of a corner, as `grow/pack.js` writes them. */
const CORNER = 24;

/** The shapes are about as much to load as this many pictures. */
const SHAPES = 18;

/** Loads all of them at the same time. `report` hears how much is here, from 0 to 1. */
export async function loadModels(folder, report = () => {}) {
  const bytes = await (await fetch(`${folder}/models.bin`)).arrayBuffer();
  const view = new DataView(bytes);
  const size = view.getUint32(0, true);
  const contents = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, size)));
  const models = {};
  const kinds = Object.entries(contents);
  let [done, all] = [SHAPES, SHAPES + kinds.length];
  report(done / all);
  const dressed = kinds.map(async ([name, { levels }]) => {
    const materials = await materialsOf(folder, name, levels[0]);
    done += 1;
    report(done / all);
    return materials;
  });
  for (const [index, [name, { levels, trunk }]] of kinds.entries()) {
    const materials = await dressed[index];
    models[name] = {
      trunk,
      levels: levels.map((parts) =>
        parts.map((entry) => ({ geometry: read(view, 4 + size, entry), material: materials[entry.part] })),
      ),
    };
  }
  return models;
}

function read(view, start, { part, reach, corners, order, small, at, orderAt }) {
  const place = new Float32Array(corners * 3);
  const normal = new Float32Array(corners * 3);
  const uv = new Float32Array(corners * 2);
  const color = new Float32Array(corners * 3);
  const wind = new Float32Array(corners * 4);
  for (let index = 0; index < corners; index += 1) {
    const from = start + at + index * CORNER;
    for (let axis = 0; axis < 3; axis += 1) {
      place[index * 3 + axis] = (view.getInt16(from + axis * 2, true) / 32767) * reach;
      normal[index * 3 + axis] = view.getInt8(from + 6 + axis) / 127;
      color[index * 3 + axis] = view.getUint8(from + 20 + axis) / 255;
      wind[index * 4 + axis] = view.getUint8(from + 9 + axis) / 255;
    }
    wind[index * 4 + 3] = part === "bark" ? 0 : 1;
    uv[index * 2] = view.getFloat32(from + 12, true);
    uv[index * 2 + 1] = view.getFloat32(from + 16, true);
  }
  const Order = small ? Uint16Array : Uint32Array;
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(new Order(view.buffer, start + orderAt, order), 1));
  geometry.setAttribute("position", new BufferAttribute(place, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setAttribute("wind", new BufferAttribute(wind, 4));
  geometry.computeBoundingSphere();
  return geometry;
}

async function materialsOf(folder, name, parts) {
  const made = parts.map(async ({ part }) => [part, await materialOf(folder, name, part)]);
  return Object.fromEntries(await Promise.all(made));
}

async function materialOf(folder, name, part) {
  const look = { vertexColors: true, roughness: part === "bark" ? 0.94 : 0.85, side: DoubleSide };
  if (part !== "blade") {
    // Fallen leaves are those of the beech.
    const from = name === "fallen" ? "beech" : name;
    const both = [picture(`${folder}/${from}-${part}.png`, true), picture(`${folder}/${from}-${part}-normal.png`)];
    [look.map, look.normalMap] = await Promise.all(both);
  }
  if (part === "leaf") look.alphaTest = 0.4;
  if (part === "bark") look.side = FrontSide;
  return airy(new MeshStandardMaterial(look));
}

export async function picture(address, isColor = false) {
  const blob = await (await fetch(address)).blob();
  const texture = new Texture(await createImageBitmap(blob));
  if (isColor) texture.colorSpace = SRGBColorSpace;
  // The pictures of TreeGen begin at the bottom, as those of three.js do, but no file does.
  texture.flipY = false;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
