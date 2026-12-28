// A scene for the test of the traced renderer: a floor, a lamp over a box that throws a shadow, and a mirror. In it one
// sees a red light that hangs behind the camera.

/** A box from one corner to the other. Its faces run counter-clockwise when seen from outside. */
function box(low, high) {
  const corner = (i) => [0, 1, 2].map((axis) => ((i >> axis) & 1 ? high : low)[axis]);
  const faces = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];
  const triangles = faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  return { positions: new Float32Array(triangles.flatMap(corner)) };
}

const at = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

export const scene = {
  meshes: {
    floor: box([-3, -0.1, -3], [3, 0, 5]),
    block: box([-0.3, -0.3, -0.3], [0.3, 0.3, 0.3]),
    mirror: box([-1.5, 0, -0.05], [1.5, 2.5, 0]),
  },
  materials: {
    white: { colour: [0.8, 0.8, 0.8], roughness: 1 },
    mirror: { colour: [0.95, 0.95, 0.95], metal: 1, roughness: 0 },
    red: { colour: [0, 0, 0], glow: [3, 0, 0], roughness: 1 },
  },
  things: [
    { mesh: "floor", material: "white", place: at(0, 0, 0) },
    { mesh: "block", material: "white", place: at(0, 1, 0) },
    { mesh: "mirror", material: "mirror", place: at(0, 0, -1.5) },
    { mesh: "block", material: "red", place: at(0, 2.2, 3.8) },
  ],
  lamps: [{ at: [0, 2, 0], radius: 0.02, light: [6, 6, 6] }],
};

export const camera = { at: [0, 1.5, 3], towards: [0, 0.3, 0], field: 60 };

/** Where a point is in a picture of this size. */
export function pixelOf(point, [width, height]) {
  const minus = (a, b) => a.map((it, i) => it - b[i]);
  const dot = (a, b) => a.reduce((sum, it, i) => sum + it * b[i], 0);
  const unit = (a) => a.map((it) => it / Math.hypot(...a));
  const ahead = unit(minus(camera.towards, camera.at));
  // The camera looks along the middle, so what is right is x.
  const up = [0, -ahead[2], ahead[1]];
  const to = minus(point, camera.at);
  const tall = Math.tan((camera.field * Math.PI) / 360) * dot(to, ahead);
  const [x, y] = [to[0] / ((tall * width) / height), dot(to, up) / tall];
  return [Math.floor((0.5 + 0.5 * x) * width), Math.floor((0.5 - 0.5 * y) * height)];
}
