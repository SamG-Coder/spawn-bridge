// How the marks look. Each is built around its middle and faces the archer, as `../shoot/marks.js` reckons with it.

import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
} from "three";
import { chance } from "../chance.js";
import { KINDS, moved } from "../shoot/marks.js";
import { between, joined, placed, still, thing } from "./shapes.js";

const [OAK, ROPE, STRAW] = ["#7a5a3a", "#b59a6a", "#c9a24e"];
const pole = (radius) => new CylinderGeometry(radius * 0.92, radius, 1, 10);
/** From the middle up to where a mark hangs. */
const HANG = 1.5;

/** A picture painted in two dimensions. */
function painted(width, height, paint) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  paint(canvas.getContext("2d"), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Threads of straw or cloth over what is painted already, so that nothing is quite flat. */
function worn(pen, width, height, strength, seed = 1) {
  const random = chance(seed);
  for (let index = 0; index < 2600; index += 1) {
    const [x, y, turn] = [random() * width, random() * height, random() * 6.28];
    pen.strokeStyle = random() < 0.5 ? `rgba(60,38,14,${strength})` : `rgba(255,236,190,${strength})`;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + Math.cos(turn) * 13, y + Math.sin(turn) * 13);
    pen.stroke();
  }
}

/** Five rings, as `ringAt` counts them. */
function rings(colors) {
  return painted(512, 512, (pen, size) => {
    pen.fillStyle = STRAW;
    pen.fillRect(0, 0, size, size);
    colors.forEach((color, index) => {
      pen.fillStyle = color;
      pen.beginPath();
      pen.arc(size / 2, size / 2, (size / 2) * (1 - index / 5) * 0.985, 0, 7);
      pen.fill();
    });
    worn(pen, size, size, 0.13);
  });
}

function butt() {
  const { rings: radius, high } = KINDS.butt;
  const face = thing(still(new CircleGeometry(radius, 48)), {
    map: rings(["#e8dcc0", "#2c2a28", "#2f5d8c", "#a8322a", "#e0b23c"]),
    vertexColors: false,
  });
  face.position.z = 0.012;
  const straw = new CylinderGeometry(radius + 0.05, radius + 0.05, 0.26, 40);
  const legs = [
    [-1, 0.02],
    [1, 0.02],
    [0, -0.75],
  ].map(([side, back]) => [
    pole(0.04),
    OAK,
    between([side * 0.62, -high - 0.1, back - 0.1], [side * 0.18, 0.95, -0.24]),
  ]);
  const hoops = [-0.05, -0.2].map((z) => [
    new CylinderGeometry(radius + 0.06, radius + 0.06, 0.03, 40, 1, true),
    ROPE,
    placed([0, 0, z], [Math.PI / 2, 0, 0]),
  ]);
  const body = thing(joined([[straw, STRAW, placed([0, 0, -0.125], [Math.PI / 2, 0, 0])], ...hoops, ...legs]));
  return { moving: [face, body], fixed: [] };
}

/** Two posts and a beam that something hangs from. `wide` is half the way between the posts. */
function frame(high, wide) {
  const top = HANG + 0.12;
  const post = (side) => [
    pole(0.085),
    OAK,
    between([side * wide, -high - 0.3, -0.05], [side * wide, top + 0.2, -0.05]),
  ];
  const brace = (side) => [
    pole(0.045),
    OAK,
    between([side * wide, top - 0.7, -0.05], [side * (wide - 0.6), top, -0.05]),
  ];
  const beam = [pole(0.075), OAK, between([-wide - 0.3, top, -0.05], [wide + 0.3, top, -0.05])];
  return thing(joined([post(-1), post(1), beam, brace(-1), brace(1)]));
}

function shield() {
  const outline = new Shape();
  outline.moveTo(-0.44, 0.5);
  outline.quadraticCurveTo(0, 0.42, 0.44, 0.5);
  outline.bezierCurveTo(0.47, 0.05, 0.32, -0.38, 0, -0.62);
  outline.bezierCurveTo(-0.32, -0.38, -0.47, 0.05, -0.44, 0.5);
  const shape = still(
    new ExtrudeGeometry(outline, { depth: 0.03, bevelSize: 0.015, bevelThickness: 0.012, curveSegments: 20 }),
  );
  const { position, uv } = shape.attributes;
  for (let at = 0; at < position.count; at += 1)
    uv.setXY(at, position.getX(at) + 0.5, (position.getY(at) + 0.65) / 1.2);
  const arms = painted(512, 512, (pen, size) => {
    pen.fillStyle = "#9d2420";
    pen.fillRect(0, 0, size, size);
    pen.fillStyle = "#d9a934";
    pen.fillRect(size / 2, 0, size / 2, size * 0.46);
    pen.fillRect(0, size * 0.46, size / 2, size);
    // The middle is where the points are, so it is painted there.
    pen.fillStyle = "#efe6cf";
    pen.beginPath();
    pen.arc(size / 2, size * 0.46, 46, 0, 7);
    pen.fill();
    worn(pen, size, size, 0.16, 4);
  });
  const board = thing(shape, { map: arms, vertexColors: false, roughness: 0.6 });
  board.position.z = -0.03;
  const ropes = [-1, 1].map((side) => [
    new CylinderGeometry(0.011, 0.011, 1, 6),
    ROPE,
    between([side * 0.36, 0.46, -0.02], [side * 0.36, HANG + 0.1, -0.05]),
  ]);
  return { moving: [board, thing(joined(ropes))], fixed: [frame(KINDS.shield.high, 1.5)] };
}

function man() {
  const { high } = KINDS.man;
  const ball = new SphereGeometry(1, 20, 14);
  const straw = (side) => [
    new CylinderGeometry(0.075, 0.02, 0.24, 8),
    STRAW,
    placed([side * 0.72, 0.3, 0], [0, 0, side * (Math.PI / 2)]),
  ];
  const helmet = new LatheGeometry(
    [
      [0.27, 0],
      [0.26, 0.015],
      [0.15, 0.05],
      [0.145, 0.11],
      [0.1, 0.19],
      [0, 0.22],
    ].map(([x, y]) => new Vector2(x, y)),
    28,
  );
  const body = joined([
    [pole(0.05), OAK, between([0, -high - 0.3, -0.12], [0, 0.6, -0.12])],
    [ball, "#8d7650", placed([0, 0.02, -0.08], [0, 0, 0], [0.27, 0.47, 0.19])],
    [new CylinderGeometry(0.085, 0.085, 1.24, 12), "#8d7650", placed([0, 0.3, -0.08], [0, 0, Math.PI / 2])],
    [new CylinderGeometry(0.28, 0.28, 0.05, 20), "#3f2c1c", placed([0, -0.2, -0.08], [0, 0, 0], [0.95, 1, 0.7])],
    [ball, "#b59a6d", placed([0, 0.62, -0.08], [0, 0, 0], [0.14, 0.17, 0.14])],
    [helmet, "#8b9096", placed([0, 0.68, -0.08])],
    straw(-1),
    straw(1),
  ]);
  const heart = thing(still(new CircleGeometry(0.13, 28)), { color: "#a8322a", vertexColors: false });
  heart.position.set(0, 0.12, 0.125);
  return { moving: [thing(body), heart], fixed: [] };
}

function boar() {
  const outline = new Shape();
  outline.moveTo(-0.6, 0.1);
  outline.bezierCurveTo(-0.55, 0.32, -0.2, 0.33, 0.1, 0.36);
  outline.bezierCurveTo(0.3, 0.38, 0.45, 0.28, 0.52, 0.2);
  outline.lineTo(0.55, 0.32);
  outline.lineTo(0.64, 0.16);
  outline.lineTo(0.9, -0.05);
  outline.lineTo(0.88, -0.14);
  outline.quadraticCurveTo(0.6, -0.2, 0.45, -0.24);
  for (const [x, y] of [
    [0.42, -0.5],
    [0.34, -0.5],
    [0.28, -0.28],
    [-0.32, -0.28],
    [-0.4, -0.5],
    [-0.48, -0.5],
  ]) {
    outline.lineTo(x, y);
  }
  outline.lineTo(-0.52, -0.2);
  outline.closePath();
  const shape = still(new ExtrudeGeometry(outline, { depth: 0.035, bevelEnabled: false }));
  const { position, uv } = shape.attributes;
  for (let at = 0; at < position.count; at += 1) uv.setXY(at, position.getX(at) / 1.6 + 0.42, position.getY(at) + 0.55);
  const hide = painted(512, 320, (pen, width, height) => {
    pen.fillStyle = "#8a6544";
    pen.fillRect(0, 0, width, height);
    worn(pen, width, height, 0.3, 9);
    const spot = (x, y, radius, color) => {
      pen.fillStyle = color;
      pen.beginPath();
      pen.arc((x / 1.6 + 0.42) * width, (0.45 - y) * height, radius, 0, 7);
      pen.fill();
    };
    spot(0.2, -0.03, 38, "#a8322a");
    spot(0.62, 0.08, 6, "#f3e2b4");
  });
  const board = thing(shape, { map: hide, vertexColors: false });
  board.position.z = -0.035;
  const { high } = KINDS.boar;
  const posts = [-1, 1].map((side) => [
    pole(0.07),
    OAK,
    between([side * 4.6, -high - 0.3, -0.1], [side * 4.6, 0.85, -0.1]),
  ]);
  const line = [new CylinderGeometry(0.012, 0.012, 1, 6), ROPE, between([-4.6, 0.7, -0.1], [4.6, 0.7, -0.1])];
  const strings = [-0.3, 0.35].map((x) => [
    new CylinderGeometry(0.008, 0.008, 1, 5),
    ROPE,
    between([x, 0.3, -0.02], [x, 0.7, -0.1]),
  ]);
  return { moving: [board, thing(joined(strings))], fixed: [thing(joined([...posts, line]))] };
}

function bell() {
  const outline = [
    [0, 0.31],
    [0.1, 0.3],
    [0.17, 0.24],
    [0.2, 0.05],
    [0.24, -0.14],
    [0.34, -0.3],
    [0.32, -0.31],
    [0.2, -0.12],
  ];
  const body = new LatheGeometry(
    outline.map(([x, y]) => new Vector2(x, y)),
    36,
  );
  const bronze = thing(
    joined([
      [body, "#b98a3e"],
      [new SphereGeometry(0.05, 12, 10), "#6d4d22", placed([0, -0.3, 0])],
      [new BoxGeometry(0.07, 0.14, 0.07), "#8d692f", placed([0, 0.35, 0])],
    ]),
    { roughness: 0.34, metalness: 0.55 },
  );
  const rope = thing(
    joined([[new CylinderGeometry(0.014, 0.014, 1, 6), ROPE, between([0, 0.4, 0], [0, HANG + 0.1, -0.05])]]),
  );
  return { moving: [bronze, rope], fixed: [frame(KINDS.bell.high, 1.3)] };
}

const MAKERS = { butt, shield, man, boar, bell };

/** A mark in the wood. Arrows that hit it are put into `moving`, so that they swing with it. */
export class Mark {
  constructor(scene, stand, height) {
    this.stand = stand;
    this.group = new Group();
    const [x, z] = stand.mark;
    this.group.position.set(x, height(x, z) + KINDS[stand.kind].high, z);
    this.group.rotation.y = -stand.heading;
    this.moving = new Group();
    const { moving, fixed } = MAKERS[stand.kind]();
    this.moving.add(...moving);
    this.group.add(this.moving, ...fixed);
    scene.add(this.group);
  }

  update(time) {
    const { side, swing } = moved(this.stand.kind, time);
    this.moving.position.set(side + Math.sin(swing) * HANG, (1 - Math.cos(swing)) * HANG, 0);
    this.moving.rotation.z = swing;
  }
}
