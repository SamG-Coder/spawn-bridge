// Grows the forest with TreeGen and writes it into `forest/`: `npm install`, then `npm run grow`.
//
// This runs once, on the computer of whoever makes the game. Players only get what comes out of it.

import { mkdirSync, writeFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, Color } from "three";
import {
  createMeshLOD,
  createRock,
  createTree,
  createTreeColliders,
  generateGroundMaps,
  planTreeLODs,
} from "threejs-tree-gen";
import { grassGeometry } from "../node_modules/threejs-tree-gen/src/grass.js";
import { chance } from "../game/chance.js";
import { Pack } from "./pack.js";
import { png } from "./png.js";

const OUT = new URL("../forest/", import.meta.url);

/** An English wood in October. `autumn` goes from 0, green, to 1, bare. */
const TREES = {
  oak: {
    species: "English Oak",
    seed: 334,
    height: 16,
    start: 0.3,
    leafSize: 0.13,
    autumn: 0.42,
    autumnColour: "#b5651d",
  },
  beech: {
    species: "European Beech",
    seed: 21,
    height: 20,
    start: 0.27,
    leafSize: 0.15,
    autumn: 0.6,
    autumnColour: "#c4571a",
  },
  birch: { species: "Silver Birch", seed: 8, height: 15, autumn: 0.55, autumnColour: "#d9a427" },
};
const SHRUBS = {
  hazel: { species: "Common Hazel", seed: 5, height: 2.6, leafSize: 0.085, autumn: 0.45, autumnColour: "#cfa12e" },
};
const PLANTS = {
  bracken: { species: "Bracken", seed: 3 },
};

/** How much of a tree is left where you can touch it. All of it would be 200,000 triangles for each oak. */
const NEAR = 0.15;

const pack = new Pack();
mkdirSync(OUT, { recursive: true });

const save = (name, picture, alpha) => writeFileSync(new URL(`${name}.png`, OUT), png(picture, alpha));

/** The wood of a tree bends with its height. Leaves flutter as well, by what TreeGen says about each. */
function addTree(name, level, tree, height) {
  const [bark, leaf] = tree.children;
  const bend = ({ position }, index) => Math.min(Math.max(position.getY(index) / height, 0), 1) ** 2;
  pack.add(name, level, "bark", bark.geometry, (index) => [bend(bark.geometry.attributes, index), 0, 0]);
  pack.add(name, level, "leaf", leaf.geometry, (index) => {
    const { wind } = leaf.geometry.attributes;
    const [tip, beat, softness, span] = [0, 1, 2, 3].map((part) => wind.getComponent(index, part));
    return [bend(leaf.geometry.attributes, index), beat, tip * tip * span * (0.055 + 0.13 * softness) * 5];
  });
}

function saveMaps(name, { material }, part, alpha) {
  save(`${name}-${part}`, material.map.image, alpha);
  save(`${name}-${part}-normal`, material.normalMap.image, false);
}

const factorsOf = (tree, profile, count) =>
  planTreeLODs(tree, { profile, count, system: "none" }).levels.map(({ factor }) => factor);

for (const [name, recipe] of Object.entries(TREES)) {
  const tree = createTree({ ...recipe, resolution: 512 });
  const [middle, , far] = factorsOf(tree, "mobile", 4);
  [NEAR, middle, far].forEach((factor, level) => addTree(name, level, createMeshLOD(tree, factor), recipe.height));
  saveMaps(name, tree.children[0], "bark", false);
  saveMaps(name, tree.children[1], "leaf", true);
  // What stops an arrow.
  pack.contents[name].trunk = createTreeColliders(tree, "branches").capsules.map(({ start, end, radius }) =>
    [...start, ...end, radius].map((value) => Number(value.toFixed(3))),
  );
}

for (const [name, recipe] of Object.entries(SHRUBS)) {
  const shrub = createTree({ ...recipe, resolution: 256 });
  const [near, , far] = factorsOf(shrub, "mobile", 3);
  [near, far].forEach((factor, level) => addTree(name, level, createMeshLOD(shrub, factor), recipe.height));
  saveMaps(name, shrub.children[0], "bark", false);
  saveMaps(name, shrub.children[1], "leaf", true);
}

for (const [name, recipe] of Object.entries(PLANTS)) {
  const plant = createTree({ ...recipe, resolution: 512 });
  addTree(name, 0, plant, 1);
  saveMaps(name, plant.children[1], "leaf", true);
}

const rock = createRock({ species: "Granite Boulder", seed: 7, resolution: 512 });
pack.add("rock", 0, "bark", createMeshLOD(rock, 0.06).children[0].geometry, () => [0, 0, 0]);
saveMaps("rock", rock.children[0], "bark", false);

pack.add("fallen", 0, "leaf", fallen(), () => [0, 0, 0]);

const grass = grassGeometry({ preset: "woodland", size: 1, quality: "mobile", height: 0.17, dryness: 0.45 });
pack.add("grass", 0, "blade", grass, (index) => [0, 0.5, Math.max(grass.attributes.position.getY(index), 0) * 0.5]);

const ground = generateGroundMaps({ preset: "woodland", soil: "litter" }, 512);
save("ground", ground.albedo.image, false);
save("ground-normal", ground.normal.image, false);

/**
 * Beech leaves on a square metre of ground, each lying as it fell. They use the picture of the beech, which has four.
 */
function fallen() {
  const random = chance(12);
  const [position, normal, uv, color] = [[], [], [], []];
  const tint = new Color();
  for (let leaf = 0; leaf < 64; leaf += 1) {
    const [x, z, turn, size] = [random() - 0.5, random() - 0.5, 6.283 * random(), 0.045 + 0.03 * random()];
    const [lean, lift, tile] = [random() - 0.5, random() * 0.6, Math.floor(random() * 4)];
    tint.set(["#c9702a", "#d99a35", "#a4501f", "#8a5a30"][Math.floor(random() * 4)]);
    for (const [across, along] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      const [a, b] = [(across - 0.5) * size, (along - 0.5) * size * 1.5];
      position.push(x + a * Math.cos(turn) - b * Math.sin(turn));
      position.push(0.012 + Math.abs(across - 0.5) * size * lift + along * size * Math.abs(lean) * 0.7);
      position.push(z + a * Math.sin(turn) + b * Math.cos(turn));
      normal.push(lean * 0.5, 0.9, 0);
      uv.push(((tile % 2) + across) / 2, (Math.floor(tile / 2) + along) / 2);
      color.push(tint.r, tint.g, tint.b);
    }
  }
  const shape = new BufferGeometry();
  const put = (name, values, size) => shape.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  put("position", position, 3);
  put("normal", normal, 3);
  put("uv", uv, 2);
  put("color", color, 3);
  return shape;
}

writeFileSync(new URL("models.bin", OUT), pack.finish());
for (const [name, { levels }] of Object.entries(pack.contents)) {
  const triangles = levels.map((parts) => parts.reduce((sum, { order }) => sum + order / 3, 0));
  console.log(`${name.padEnd(10)} ${triangles.join(", ")} triangles`);
}
