// The shapes in the room, made of nothing but numbers. Each is a mesh for the renderer: corners, their normals, places
// on a picture in metres, and triangles that run counter-clockwise when seen from outside.

/** A box of this size, standing on the ground in the middle of its place. `off` moves its picture along the axes. */
export function box(width, height, depth, off = [0, 0, 0]) {
  const [positions, normals, uvs, indices] = [[], [], [], []];
  const half = [width / 2, height / 2, depth / 2];
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const side of [-1, 1]) {
      const first = positions.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const at = [0, 0, 0];
        [at[axis], at[u], at[v]] = [side * half[axis], a * half[u], b * half[v]];
        positions.push(at[0], at[1] + half[1], at[2]);
        const way = [0, 0, 0];
        way[axis] = side;
        normals.push(...way);
        // A picture stands upright on the walls, and runs along the longer side of what lies.
        const lies = axis === 1;
        const spot = at.map((it, i) => it + off[i]);
        uvs.push(...(lies ? [spot[0], spot[2]] : [axis === 0 ? spot[2] : spot[0], spot[1] + half[1]]));
      }
      const face = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      indices.push(...face.map((it) => first + it));
    }
  }
  return meshOf(positions, normals, uvs, indices);
}

/** The cosine of the angle up to which two pieces go on smoothly. */
const SMOOTH = 0.8;

/** Lays a smooth curve through points, with so many pieces between two of them (Catmull and Rom). */
export function curve(points, pieces = 5) {
  const at = (i) => points[Math.min(Math.max(i, 0), points.length - 1)];
  const line = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 1; k <= pieces; k++) {
      const t = k / pieces;
      const mix = [-t + 2 * t * t - t ** 3, 2 - 5 * t * t + 3 * t ** 3, t + 4 * t * t - 3 * t ** 3, t ** 3 - t * t];
      line.push([0, 1].map((side) => mix.reduce((sum, much, j) => sum + 0.5 * much * at(i - 1 + j)[side], 0)));
    }
  }
  return line;
}

/**
 * Turns a line around the upright axis, as on a potter's wheel. `line` has [radius, height] from below, outside first:
 * for something hollow it goes up outside and comes down within. Pieces that meet at a steep angle keep their edge.
 */
export function turned(line, { around = 48 } = {}) {
  const [positions, normals, uvs, indices] = [[], [], [], []];
  const slopes = line.slice(1).map(([r, y], i) => {
    const [across, up] = [y - line[i][1], line[i][0] - r];
    const size = Math.hypot(across, up) || 1;
    return [across / size, up / size];
  });
  const ring = ([radius, height], [out, up]) => {
    const first = positions.length / 3;
    for (let i = 0; i <= around; i++) {
      const angle = (i / around) * 2 * Math.PI;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      positions.push(radius * c, height, -radius * s);
      const size = Math.hypot(out, up) || 1;
      normals.push((out * c) / size, up / size, (-out * s) / size);
      uvs.push((i / around) * 2 * Math.PI * radius, height);
    }
    return first;
  };
  /** The slope at the end of a piece, half that of its neighbour if the two go on smoothly. */
  const beside = ([out, up], other) =>
    other && out * other[0] + up * other[1] > SMOOTH ? [out + other[0], up + other[1]] : [out, up];
  slopes.forEach((slope, i) => {
    const low = ring(line[i], beside(slope, slopes[i - 1]));
    const high = ring(line[i + 1], beside(slope, slopes[i + 1]));
    for (let k = 0; k < around; k++) {
      if (line[i][0] > 0) indices.push(low + k, low + k + 1, high + k);
      if (line[i + 1][0] > 0) indices.push(low + k + 1, high + k + 1, high + k);
    }
  });
  return meshOf(positions, normals, uvs, indices);
}

/** A ball around its own middle. */
export function ball(radius, rows = 24) {
  const line = Array.from({ length: rows + 1 }, (_, i) => {
    const angle = (i / rows) * Math.PI;
    return [i % rows === 0 ? 0 : radius * Math.sin(angle), -radius * Math.cos(angle)];
  });
  return turned(line, { around: 2 * rows });
}

const meshOf = (positions, normals, uvs, indices) => ({
  positions: new Float32Array(positions),
  normals: new Float32Array(normals),
  uvs: new Float32Array(uvs),
  indices: new Uint32Array(indices),
});
