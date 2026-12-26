// The longbow in the hand of the archer, and the arrows. It bends as it is drawn, so its shape is worked out anew.

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Vector3,
} from "three";
import { between, joined, placed, still, thing } from "../world/shapes.js";

const [RINGS, SIDES] = [44, 10];
/** From the bow back to the string: at rest, and fully drawn. */
const [REST, FULL] = [0.17, 0.71];
/** A clothyard shaft: 28 inches. */
export const LONG = 0.74;

const smooth = (value) => value * value * (3 - 2 * value);

function arrowShape() {
  const vane = (turn, color) => [
    new BoxGeometry(0.0016, 0.13, 0.026),
    color,
    placed([Math.sin(turn) * 0.016, -LONG / 2 + 0.1, Math.cos(turn) * 0.016], [0, turn, 0]),
  ];
  const parts = joined([
    [new CylinderGeometry(0.0048, 0.0048, LONG, 8), "#c8a670"],
    [new ConeGeometry(0.0085, 0.062, 8), "#5c6066", placed([0, LONG / 2 + 0.02, 0])],
    [new CylinderGeometry(0.0062, 0.0062, 0.05, 8), "#8a2a22", placed([0, -LONG / 2 + 0.19, 0])],
    vane(0, "#b03a2c"),
    vane(2.09, "#ddd6c8"),
    vane(4.19, "#ddd6c8"),
  ]);
  // Arrows point along -z, as cameras do.
  return parts.applyMatrix4(placed([0, 0, 0], [-Math.PI / 2, 0, 0]));
}

let shared = null;

export function makeArrow() {
  shared ??= thing(arrowShape(), { roughness: 0.6 });
  const arrow = shared.clone();
  arrow.castShadow = true;
  return arrow;
}

/** The hand and the arm that hold the bow. The bow goes up along y, the archer is at +z. */
function hand() {
  const leather = "#33210f";
  const finger = (y, long) => [
    new CapsuleGeometry(0.0125, long, 5, 10),
    leather,
    placed([0.004, y, -0.024], [0, 0, Math.PI / 2 - 0.1]),
  ];
  return joined([
    ...[0.034, 0.011, -0.012, -0.035].map((y, index) => finger(y, [0.04, 0.045, 0.043, 0.036][index])),
    [new CapsuleGeometry(0.0135, 0.045, 5, 10), leather, placed([0.026, 0.036, 0.004], [0.9, 0, 0.35])],
    [new CapsuleGeometry(0.034, 0.05, 6, 12), leather, placed([-0.02, -0.004, 0.026], [0.25, 0, 0], [0.75, 1, 0.9])],
    [new CylinderGeometry(0.031, 0.045, 1, 32), "#3d2713", between([-0.024, -0.02, 0.045], [-0.1, -0.12, 0.3])],
    [new CylinderGeometry(0.05, 0.078, 1, 32), "#2c3521", between([-0.092, -0.11, 0.27], [-0.2, -0.27, 0.62])],
    ...[0.25, 0.6].map((share) => [
      new CylinderGeometry(0.0425, 0.0445, 0.02, 32),
      "#160e07",
      between(
        [-0.024 - 0.076 * share, -0.02 - 0.1 * share, 0.045 + 0.255 * share],
        [-0.024 - 0.076 * (share + 0.08), -0.02 - 0.1 * (share + 0.08), 0.045 + 0.255 * (share + 0.08)],
      ),
    ]),
  ]);
}

export class Bow {
  /** Goes into the camera. */
  group = new Group();
  #stave;
  #strings;
  #arrow = makeArrow();
  #shown = -1;

  /** `grain` is a normal map that makes leather out of smooth shapes. */
  constructor(grain) {
    const shape = new BufferGeometry();
    const corners = (RINGS + 1) * (SIDES + 1);
    const color = new Float32Array(corners * 3);
    const index = [];
    for (let ring = 0; ring <= RINGS; ring += 1) {
      for (let side = 0; side <= SIDES; side += 1) {
        const at = ring * (SIDES + 1) + side;
        const away = Math.abs(ring / RINGS - 0.5) * 2;
        // Yew: pale on the back, dark on the belly. Leather in the middle, horn at the ends.
        const isBack = Math.sin((side / SIDES) * 2 * Math.PI) < -0.2;
        const paint = away < 0.075 ? [0.09, 0.05, 0.03] : away > 0.965 ? [0.05, 0.045, 0.04] : null;
        color.set(paint ?? (isBack ? [0.62, 0.42, 0.2] : [0.36, 0.17, 0.065]), at * 3);
        if (ring < RINGS && side < SIDES) {
          index.push(at, at + SIDES + 1, at + 1, at + 1, at + SIDES + 1, at + SIDES + 2);
        }
      }
    }
    shape.setIndex(index);
    shape.setAttribute("position", new BufferAttribute(new Float32Array(corners * 3), 3));
    shape.setAttribute("normal", new BufferAttribute(new Float32Array(corners * 3), 3));
    shape.setAttribute("uv", new BufferAttribute(new Float32Array(corners * 2), 2));
    shape.setAttribute("color", new BufferAttribute(color, 3));
    this.#stave = thing(still(shape), { roughness: 0.42 });
    const string = joined([[new CylinderGeometry(0.0016, 0.0016, 1, 6), "#e8dfc8"]]);
    this.#strings = [thing(string), thing(string)];
    this.group.add(this.#stave, ...this.#strings, thing(hand(), { roughness: 0.92, normalMap: grain }), this.#arrow);
    this.group.traverse((part) => {
      // They are always in the picture, and their shadow would fall on the archer's own eyes.
      part.castShadow = part.receiveShadow = false;
      part.frustumCulled = false;
    });
    this.group.position.set(0.105, -0.15, -0.62);
    this.group.rotation.set(0, 0, -0.2);
    this.draw(0, true);
  }

  /** Bends the bow. `drawn` goes from 0 to 1. */
  draw(drawn, hasArrow) {
    this.#arrow.visible = hasArrow;
    if (Math.abs(drawn - this.#shown) < 0.0005) return;
    this.#shown = drawn;
    const { position, normal } = this.#stave.geometry.attributes;
    const [half, back] = [0.94 - 0.12 * drawn, REST + 0.2 * drawn];
    const limb = (share) => [half * share * (1 - 0.06 * share * share * drawn), back * Math.abs(share) ** 2.1];
    const [spot, out] = [new Vector3(), new Vector3()];
    for (let ring = 0; ring <= RINGS; ring += 1) {
      const share = (ring / RINGS - 0.5) * 2;
      const thick = 0.0155 * (1 - 0.62 * Math.abs(share) ** 1.6) + (Math.abs(share) < 0.075 ? 0.0025 : 0);
      const [y, z] = limb(share);
      for (let side = 0; side <= SIDES; side += 1) {
        const turn = (side / SIDES) * 2 * Math.PI;
        out.set(Math.cos(turn), 0, Math.sin(turn));
        spot.set(0, y, z).addScaledVector(out, thick);
        const at = ring * (SIDES + 1) + side;
        position.setXYZ(at, spot.x, spot.y, spot.z);
        normal.setXYZ(at, out.x, 0, out.z);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
    const nock = REST + (FULL - REST) * drawn;
    [1, -1].forEach((way, index) => {
      const [y, z] = limb(way);
      between([0, y * 0.985, z], [-0.012 * drawn, 0.02, nock]).decompose(
        this.#strings[index].position,
        this.#strings[index].quaternion,
        this.#strings[index].scale,
      );
    });
    this.#arrow.position.set(-0.018, 0.047, nock - LONG / 2);
  }

  /** Trembles, bobs and jumps with the archer. */
  hold({ time, strain, kick, walk }) {
    const shake = strain * 0.0016;
    this.group.position.set(
      0.105 + Math.sin(time * 31) * shake + Math.sin(walk * 0.5) * 0.012,
      -0.15 + Math.sin(time * 37) * shake - Math.abs(Math.sin(walk)) * 0.014 - smooth(Math.min(walk, 1)) * 0.05,
      -0.62 - kick * 0.05,
    );
    this.group.rotation.set(-kick * 0.09, 0, -0.2 - kick * 0.05);
  }
}
