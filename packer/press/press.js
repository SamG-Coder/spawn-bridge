// Presses meshes and pictures into one small file, which `bridge/files/press/pressed.js` reads in the game.

import { SIDE, USES, written } from "../../bridge/files/press/file.js";
import { worksWith } from "../../bridge/files/press/works.js";
import { readGlb } from "./glb.js";
import { isPng, readPng } from "./png.js";

/** The longest side of a model is divided into so many steps, unless somebody says how long one is. */
const PLACES = 2 ** 16;
/** Steps of coordinates in 1, and bits of an axis of a normal and of a number of a colour. */
const OTHERS = { uv: 2 ** -14, normal: 10, color: 8 };
/** Numbers that each corner has. Colours may have three or four. */
const COLUMNS = { positions: 3, normals: 3, uvs: 2 };

const works = worksWith();

/**
 * Presses a model that is given in numbers:
 *
 * - `meshes`: `positions`, `indices`, and if there are any `normals`, `uvs` and `colors`, all as typed arrays. Whatever
 *   else a mesh says, such as its `name` and `material`, is kept
 * - `pictures`: `width`, `height`, `texels` with four bytes for each, and `use`, which is "color", "data" or "normal"
 *
 * All else, such as `nodes`, is kept as it is, as long as JSON can say it. `step` is how long a step of the positions
 * is at most, in units of the model. `uv`, `normal` and `color` say how exact the others are. Returns the file.
 */
export async function pressModel({ meshes = [], pictures = [], ...others }, { step, ...own } = {}) {
  meshes.forEach(checkMesh);
  pictures.forEach(checkPicture);
  const steps = { ...OTHERS, place: step ?? Math.max(...meshes.map(longest), 0) / PLACES, ...own };
  if (!(steps.place > 0)) steps.place = 1;
  const shapes = [];
  for (const { positions, normals, uvs, colors, indices, ...facts } of meshes) {
    const [part] = await works.press({ positions, normals, uvs, colors, indices }, steps);
    shapes.push({ ...facts, triangles: indices.length / 3, part });
  }
  const images = [];
  for (const { texels, width, height, use = "color", ...facts } of pictures) {
    const [part] = await works.blocks({ texels, use, width, height });
    images.push({ ...facts, use, width, height, part });
  }
  return Buffer.from(written({ meshes: shapes, pictures: images, ...others }));
}

function longest({ positions }) {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  positions.forEach((value, at) => {
    low[at % 3] = Math.min(low[at % 3], value);
    high[at % 3] = Math.max(high[at % 3], value);
  });
  return Math.max(...high.map((value, k) => value - low[k]), 0);
}

/** The core does not look whether its numbers belong together. */
function checkMesh(mesh, index) {
  const { name = `mesh ${index}`, positions, colors, indices } = mesh;
  const corners = positions.length / 3;
  const fail = (words) => {
    throw new Error(`${name}: ${words}`);
  };
  if (!(indices instanceof Uint32Array)) fail('"indices" has to be a Uint32Array');
  for (const list of [...Object.keys(COLUMNS), "colors"]) {
    if (mesh[list] && !(mesh[list] instanceof Float32Array)) fail(`"${list}" has to be a Float32Array`);
  }
  for (const [list, columns] of Object.entries(COLUMNS)) {
    const length = mesh[list]?.length ?? columns * corners;
    if (length !== columns * corners) fail(`"${list}" needs ${columns} numbers for each corner`);
  }
  if (colors && ![3 * corners, 4 * corners].includes(colors.length)) fail('"colors" needs 3 or 4 for each corner');
  if (indices.length % 3 !== 0) fail("three indices make a triangle");
  if (indices.some((corner) => corner >= corners)) fail("an index names a corner that is not there");
  const isFinite = [positions, mesh.uvs ?? []].every((list) => list.every(Number.isFinite));
  if (!isFinite) fail("a number is infinite, or none at all");
}

function checkPicture({ name = "a picture", texels, width, height, use = "color" }) {
  if (!USES[use]) throw new Error(`${name}: "use" has to be one of ${Object.keys(USES).join(", ")}`);
  if (texels.length !== 4 * width * height) throw new Error(`${name}: "texels" needs four bytes for each texel`);
  if (width % SIDE !== 0 || height % SIDE !== 0) {
    throw new Error(`${name} has ${width} x ${height} texels. Both have to be multiples of ${SIDE}, as cards want it`);
  }
}

/** What the pictures of a material in glTF are for, by where they are named. */
const PLACES_OF_PICTURES = [
  [(material) => material.pbrMetallicRoughness?.baseColorTexture, "color"],
  [(material) => material.emissiveTexture, "color"],
  [(material) => material.pbrMetallicRoughness?.metallicRoughnessTexture, "data"],
  [(material) => material.occlusionTexture, "data"],
  [(material) => material.normalTexture, "normal"],
];

/**
 * Reads a GLB, ready for `pressModel`. `decode(bytes)` promises the texels of pictures that are no PNG. Materials stay
 * as glTF has them, but the `index` of a texture counts in `pictures`. `missing` says what of the model was not read.
 */
export async function modelFrom(bytes, decode = null) {
  const { meshes, images, textures, materials: given, nodes, missing } = readGlb(bytes);
  const [pictures, numbers, materials] = [[], new Map(), structuredClone(given)];
  const named = materials.flatMap((material) => PLACES_OF_PICTURES.map(([at, use]) => [at(material), use]));
  for (const [find, use] of named.filter(([texture]) => texture)) {
    const { source } = textures[find.index];
    if (source === undefined) throw new Error("the model has pictures of an unknown kind. Use PNG or JPEG");
    const key = `${source} ${use}`;
    if (!numbers.has(key)) {
      numbers.set(key, pictures.length);
      pictures.push({ name: images[source].name, use, ...(await pictureFrom(images[source].bytes, decode)) });
    }
    find.index = numbers.get(key);
  }
  return { model: { meshes, pictures, materials, nodes }, missing };
}

export async function pictureFrom(bytes, decode = null) {
  if (isPng(bytes)) return readPng(bytes);
  if (!decode) throw new Error("only pictures in PNG can be read here");
  return decode(bytes);
}
