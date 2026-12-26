// A friend at their stand: a hood, a tunic and a drawn bow.

import { CylinderGeometry, Group, LatheGeometry, SphereGeometry, Vector2 } from "three";
import { between, joined, placed, thing } from "./shapes.js";

let shape = null;

function figure() {
  const [wool, hose, skin, leather, yew] = ["#7a7a48", "#6e4a34", "#d8a684", "#5a3a22", "#7a4820"];
  const limb = (from, to, thick, thin, color) => [new CylinderGeometry(thin, thick, 1, 12), color, between(from, to)];
  const turned = (outline) =>
    new LatheGeometry(
      outline.map(([x, y]) => new Vector2(x, y)),
      32,
    );
  const tunic = turned([
    [0.25, 0.62],
    [0.2, 0.85],
    [0.165, 1.0],
    [0.19, 1.2],
    [0.205, 1.36],
    [0.15, 1.45],
    [0.06, 1.49],
  ]);
  const hood = turned([
    [0.2, 1.36],
    [0.15, 1.46],
    [0.115, 1.52],
    [0.135, 1.62],
    [0.12, 1.72],
    [0.06, 1.78],
    [0, 1.79],
  ]);
  // Archers stand with their left side to the mark. The bow is in the left hand, the string in the right.
  const [left, right, hand] = [
    [-0.12, 1.38, -0.13],
    [0.14, 1.38, 0.1],
    [-0.2, 1.42, -0.72],
  ];
  const draw = [0.1, 1.46, -0.02];
  const elbow = [0.24, 1.44, 0.34];
  const tip = (side) => [-0.2, 1.42 + side * 0.88, -0.52];
  return joined([
    [tunic, wool, placed([0, 0, 0], [0, 0, 0], [1, 1, 0.8])],
    [hood, "#8a4a2c", placed([0, 0, 0.01])],
    [new SphereGeometry(0.095, 16, 12), skin, placed([0, 1.63, -0.06], [0, 0, 0], [0.85, 1.05, 0.9])],
    [new CylinderGeometry(0.172, 0.172, 0.045, 24), leather, placed([0, 1.0, 0], [0, 0, 0], [1, 1, 0.82])],
    limb([-0.1, 0.04, -0.16], [-0.08, 0.72, -0.03], 0.055, 0.09, hose),
    limb([0.12, 0.04, 0.14], [0.08, 0.72, 0.03], 0.055, 0.09, hose),
    [new SphereGeometry(0.08, 12, 8), leather, placed([-0.12, 0.05, -0.22], [0, 0, 0], [0.7, 0.7, 1.5])],
    [new SphereGeometry(0.08, 12, 8), leather, placed([0.14, 0.05, 0.1], [0, 0, 0], [0.7, 0.7, 1.5])],
    limb(left, hand, 0.07, 0.04, wool),
    limb(right, elbow, 0.07, 0.05, wool),
    limb(elbow, draw, 0.05, 0.035, wool),
    [new SphereGeometry(0.045, 10, 8), leather, placed(hand)],
    [new SphereGeometry(0.045, 10, 8), leather, placed(draw)],
    ...[1, -1].map((side) => limb(hand, tip(side), 0.017, 0.009, yew)),
    ...[1, -1].map((side) => limb(tip(side), draw, 0.003, 0.003, "#e8dfc8")),
    limb([0.2, 0.62, 0.2], [0.12, 1.12, 0.24], 0.05, 0.065, leather),
  ]);
}

/** Shows friends beside their stands. */
export class Archers {
  #figures = new Map();
  #group = new Group();

  constructor(scene) {
    scene.add(this.#group);
  }

  /** `places` are `{ id, at, turn }`. */
  show(places) {
    const gone = new Set(this.#figures.keys());
    for (const { id, at, turn } of places) {
      gone.delete(id);
      let archer = this.#figures.get(id);
      if (!archer) {
        shape ??= figure();
        archer = thing(shape);
        archer.position.set(...at);
        this.#figures.set(id, archer);
        this.#group.add(archer);
      }
      archer.position.lerp({ x: at[0], y: at[1], z: at[2] }, 0.06);
      archer.rotation.y = -turn;
    }
    for (const id of gone) {
      this.#group.remove(this.#figures.get(id));
      this.#figures.delete(id);
    }
  }
}
