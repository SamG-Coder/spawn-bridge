// The room as a scene for the renderer: meshes, materials, things and lamps. Metres, with y upwards.

import { boards, plaster, rug } from "./pictures.js";
import { ball, box, curve, turned } from "./shapes.js";

/** Half the width and half the depth of the room, and how high it is. */
export const [WIDE, DEEP, HIGH] = [2.6, 2.1, 2.6];
const THICK = 0.2;

/** A matrix that puts something at a place, turned around the upright axis. */
export function put(x, y, z, turn = 0) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1];
}

/** The table, where things stand on it, and what turns there. */
const TABLE = { x: 0.35, z: -0.35, high: 0.74 };
export const turning = "prism";

export function room() {
  const meshes = {
    floor: box(2 * WIDE + 2 * THICK, THICK, 2 * DEEP + 2 * THICK),
    side: box(THICK, HIGH, 2 * DEEP + 2 * THICK),
    back: box(2 * WIDE, HIGH, THICK),
    // The wall with the window: below it, above it, and beside it.
    below: box(2 * WIDE, 0.85, THICK),
    above: box(2 * WIDE, HIGH - 2.05, THICK, [0, 2.05, 0]),
    left: box(WIDE - 0.75, 1.2, THICK, [-(WIDE + 0.75) / 2, 0.85, 0]),
    right: box(WIDE - 0.75, 1.2, THICK, [(WIDE + 0.75) / 2, 0.85, 0]),
    pane: box(1.5, 1.2, 0.006),
    bar: box(0.05, 1.2, 0.05),
    sill: box(1.6, 0.04, 0.32),
    rug: box(2.4, 0.012, 1.6),
    top: box(1.5, 0.04, 0.85),
    leg: box(0.06, TABLE.high - 0.04, 0.06),
    seat: box(0.42, 0.04, 0.42),
    stool: box(0.045, 0.43, 0.045),
    glassy: box(0.9, 1.3, 0.02),
    frameUp: box(0.06, 1.42, 0.045),
    frameAcross: box(0.9, 0.06, 0.045),
    ball: ball(0.09),
    prism: turned([[0, 0], [0.07, 0], [0.07, 0.16], [0, 0.16]], { around: 5 }),
    vase: turned([
      [0, 0],
      ...curve([[0.05, 0], [0.085, 0.05], [0.095, 0.11], [0.07, 0.18], [0.032, 0.235], [0.04, 0.27]]),
      ...curve([[0.035, 0.27], [0.027, 0.235], [0.064, 0.18], [0.089, 0.11], [0.078, 0.05], [0.045, 0.012]]),
      [0, 0.012],
    ]),
    tumbler: turned([
      ...[[0, 0], [0.034, 0], [0.036, 0.004], [0.041, 0.12], [0.0395, 0.121], [0.038, 0.12]],
      ...[[0.0335, 0.016], [0.032, 0.014], [0, 0.014]],
    ]),
    shade: turned([
      ...curve([[0.2, 0], [0.19, 0.04], [0.11, 0.13], [0.03, 0.17], [0.012, 0.2]]),
      ...[[0, 0.2], [0, 0.19]],
      ...curve([[0.008, 0.19], [0.026, 0.165], [0.105, 0.125], [0.184, 0.038], [0.194, 0]]),
      [0.2, 0],
    ]),
    cord: turned([[0.004, 0], [0.004, 0.75]], { around: 8 }),
    foot: turned([[0, 0], [0.14, 0], [0.14, 0.015], [0.012, 0.03], [0.012, 1.42], [0, 1.42]]),
  };

  const wood = { colour: [0.55, 0.36, 0.2], roughness: 0.45 };
  const materials = {
    floor: { picture: boards(), repeat: 1, roughness: 0.38, colour: [0.95, 0.9, 0.85] },
    plaster: { picture: plaster(), repeat: 0.5, roughness: 0.9, colour: [1, 1, 1] },
    rug: { picture: rug(), repeat: 0.6, roughness: 1, colour: [1, 1, 1] },
    white: { colour: [0.82, 0.8, 0.76], roughness: 0.4 },
    wood,
    dark: { colour: [0.16, 0.1, 0.07], roughness: 0.35 },
    mirror: { colour: [0.95, 0.95, 0.95], metal: 1, roughness: 0 },
    glass: { colour: [0.98, 1, 0.99], transmission: 1, ior: 1.5, roughness: 0 },
    brass: { colour: [0.9, 0.66, 0.3], metal: 1, roughness: 0.24 },
    steel: { colour: [0.75, 0.75, 0.76], metal: 1, roughness: 0.42 },
    glaze: { colour: [0.08, 0.3, 0.36], roughness: 0.14 },
    red: { colour: [0.62, 0.08, 0.05], roughness: 0.55 },
  };

  const { x, z, high } = TABLE;
  const [left, right, front] = [-WIDE - THICK / 2, WIDE + THICK / 2, DEEP + THICK / 2];
  /** Where the mirror hangs. */
  const hang = -WIDE + 0.03;
  const legs = [[-0.68, -0.36], [0.68, -0.36], [-0.68, 0.36], [0.68, 0.36]];
  const stool = [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]];
  const things = [
    { mesh: "floor", material: "floor", place: put(0, -THICK, 0) },
    { mesh: "floor", material: "plaster", place: put(0, HIGH, 0) },
    { mesh: "side", material: "plaster", place: put(left, 0, 0) },
    { mesh: "side", material: "plaster", place: put(right, 0, 0) },
    { mesh: "back", material: "plaster", place: put(0, 0, front) },
    { mesh: "below", material: "plaster", place: put(0, 0, -front) },
    { mesh: "above", material: "plaster", place: put(0, 2.05, -front) },
    { mesh: "left", material: "plaster", place: put(-(WIDE + 0.75) / 2, 0.85, -front) },
    { mesh: "right", material: "plaster", place: put((WIDE + 0.75) / 2, 0.85, -front) },
    { mesh: "pane", material: "glass", place: put(0, 0.85, -front) },
    { mesh: "bar", material: "white", place: put(0, 0.85, -front) },
    { mesh: "sill", material: "white", place: put(0, 0.83, -front + 0.08) },
    { mesh: "rug", material: "rug", place: put(0.3, 0, 0.1) },
    { mesh: "top", material: "wood", place: put(x, high - 0.04, z) },
    ...legs.map(([a, b]) => ({ mesh: "leg", material: "wood", place: put(x + a, 0, z + b) })),
    { mesh: "seat", material: "red", place: put(x - 0.3, 0.43, z + 0.85, 0.3) },
    ...stool.map(([a, b]) => ({ mesh: "stool", material: "dark", place: put(x - 0.3 + a, 0, z + 0.85 + b) })),
    { mesh: "glassy", material: "mirror", place: put(hang, 0.75, -0.3, Math.PI / 2) },
    ...[-0.78, 0.18].map((a) => ({ mesh: "frameUp", material: "dark", place: put(hang, 0.69, a, Math.PI / 2) })),
    ...[0.69, 2.05].map((b) => ({ mesh: "frameAcross", material: "dark", place: put(hang, b, -0.3, Math.PI / 2) })),
    { mesh: "ball", material: "brass", place: put(x + 0.42, high + 0.09, z + 0.12) },
    { mesh: "ball", material: "steel", place: put(-0.55, 0.85 + 0.02 + 0.09, -DEEP - 0.02) },
    { mesh: "vase", material: "glaze", place: put(x - 0.42, high, z - 0.12) },
    { mesh: "tumbler", material: "glass", place: put(x - 0.08, high, z + 0.2) },
    { name: turning, mesh: "prism", material: "red", place: put(x + 0.12, high, z - 0.18) },
    { mesh: "shade", material: "steel", place: put(x, 1.65, z) },
    { mesh: "cord", material: "dark", place: put(x, 1.85, z) },
    { mesh: "foot", material: "dark", place: put(2.15, 0, 1.55) },
  ];

  return {
    meshes,
    materials,
    things,
    lamps: [
      { name: "table", at: [x, 1.7, z], radius: 0.045, light: [42, 34, 25] },
      { name: "corner", at: [2.15, 1.5, 1.55], radius: 0.08, light: [20, 16, 11] },
    ],
    // A low sun and what is left of the day outside.
    sun: { way: [-0.45, 0.42, -0.85], light: [260, 215, 165] },
    sky: { above: [5, 9, 17], edge: [16, 17, 18], ground: [3, 3, 2.5] },
    // The inside of the room, which is where light has to go around corners.
    within: [[-WIDE, 0, -DEEP], [WIDE, HIGH, DEEP]],
  };
}
