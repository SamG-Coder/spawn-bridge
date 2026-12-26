// The wood around the archer. Everything of a kind is one `InstancedMesh`, and what is far away gets a simpler shape.

import { InstancedMesh, Matrix4, MeshDepthMaterial, Quaternion, RGBADepthPacking, Vector3 } from "three";
import { airyShadow } from "./air.js";

/** From which distance each simpler shape is good enough. Phones take them sooner. */
const FAR = { tree: [21, 52], shrub: [15], plant: [], grass: [] };
/** Beyond this nothing of a kind is drawn. */
const END = { tree: 170, shrub: 48, plant: 34, rock: 80, grass: 20, fallen: 17 };
/** Metres that the archer walks before distances are looked at again. */
const STRIDE = 1.5;

const UP = new Vector3(0, 1, 0);

export class Wood {
  #kinds = [];
  #seen = null;
  #ease;

  /** `ease` is 1 on a computer. Smaller numbers draw less. */
  constructor(scene, models, plan, ease) {
    this.#ease = ease;
    const add = (name, family, places, castShadow) => {
      if (places.length === 0) return;
      this.#kinds.push(new Kind(scene, models[name], family, spread(places, plan.height), castShadow));
    };
    for (const name of ["oak", "beech", "birch"]) {
      add(
        name,
        "tree",
        plan.trees.filter(({ kind }) => kind === name),
        true,
      );
    }
    add("hazel", "shrub", plan.shrubs, true);
    add("rock", "rock", plan.rocks, true);
    add("bracken", "plant", plan.bracken.slice(0, plan.bracken.length * ease), false);
    this.carpets = [
      new Carpet(scene, models.grass, plan, END.grass * (0.55 + 0.45 * ease), 1.55, [0.5, 1.2]),
      new Carpet(scene, models.fallen, plan, END.fallen * (0.55 + 0.45 * ease), 1.05, [1, 0]),
    ];
  }

  /** Chooses the shapes for where the archer is. */
  update(x, z) {
    if (this.#seen && Math.hypot(x - this.#seen[0], z - this.#seen[1]) < STRIDE) return;
    this.#seen = [x, z];
    for (const kind of this.#kinds) kind.update(x, z, this.#ease);
    for (const carpet of this.carpets) carpet.update(x, z);
  }
}

/** Matrices for places in the wood. Everything stands a little in the ground, so that no root hangs in the air. */
function spread(places, height) {
  return places.map(({ x, z, turn, size }) => {
    const at = new Vector3(x, height(x, z) - 0.06, z);
    const matrix = new Matrix4().compose(
      at,
      new Quaternion().setFromAxisAngle(UP, turn),
      new Vector3(size, size, size),
    );
    return { x, z, matrix };
  });
}

function instanced(scene, { geometry, material }, count, castShadow) {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.count = 0;
  // The meshes reach around the archer in every direction, so there is nothing to gain from looking for their edges.
  mesh.frustumCulled = false;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  if (castShadow) {
    const { map, alphaTest, side } = material;
    airyShadow(
      mesh,
      new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: alphaTest ? map : null, alphaTest, side }),
    );
  }
  scene.add(mesh);
  return mesh;
}

class Kind {
  constructor(scene, model, family, places, castShadow) {
    this.family = family;
    this.places = places;
    this.levels = model.levels.map((parts) => parts.map((part) => instanced(scene, part, places.length, castShadow)));
  }

  update(x, z, ease) {
    const counts = this.levels.map(() => 0);
    const steps = FAR[this.family] ?? [];
    for (const place of this.places) {
      const away = Math.hypot(place.x - x, place.z - z);
      if (away > END[this.family]) continue;
      let level = 0;
      while (level < this.levels.length - 1 && away > steps[level] * ease) level += 1;
      for (const mesh of this.levels[level]) mesh.setMatrixAt(counts[level], place.matrix);
      counts[level] += 1;
    }
    this.levels.forEach((meshes, level) => {
      for (const mesh of meshes) {
        mesh.count = counts[level];
        mesh.instanceMatrix.needsUpdate = true;
      }
    });
  }
}

/** Grass and fallen leaves are only around the archer. Their squares always lie in the same places, so none moves. */
class Carpet {
  /** `end` is how far it goes, `size` that of a square, and `high` the least height and what chance adds to it. */
  constructor(scene, model, plan, end, size, high) {
    Object.assign(this, { plan, end, size, high });
    const across = Math.ceil((end * 2) / size) + 1;
    this.mesh = instanced(scene, model.levels[0][0], across * across, false);
  }

  update(x, z) {
    const { size, end, high, plan } = this;
    const [at, turn, scale] = [new Vector3(), new Quaternion(), new Vector3()];
    const matrix = new Matrix4();
    let count = 0;
    for (let i = Math.floor((x - end) / size); i * size < x + end; i += 1) {
      for (let j = Math.floor((z - end) / size); j * size < z + end; j += 1) {
        const [px, pz] = [(i + 0.5) * size, (j + 0.5) * size];
        if (Math.hypot(px - x, pz - z) > end) continue;
        const odd = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
        const roll = odd - Math.floor(odd);
        at.set(px, plan.height(px, pz), pz);
        turn.setFromAxisAngle(UP, Math.floor(roll * 4) * (Math.PI / 2));
        scale.set(size * 1.1, high[0] + high[1] * roll, size * 1.1);
        this.mesh.setMatrixAt(count, matrix.compose(at, turn, scale));
        count += 1;
      }
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
