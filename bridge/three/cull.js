// Finds out what a camera can see at all.

/** The six planes of what a matrix of projection and view shows, each as `x, y, z, distance` with length one. */
export function planesOf(m) {
  const planes = new Float64Array(24);
  let at = 0;
  for (const row of [0, 1, 2]) {
    for (const sign of [1, -1]) {
      const plane = [0, 1, 2, 3].map((column) => m[column * 4 + 3] + sign * m[column * 4 + row]);
      const length = Math.hypot(plane[0], plane[1], plane[2]) || 1;
      for (const part of plane) planes[at++] = part / length;
    }
  }
  return planes;
}

/** Whether any of a ball may be seen. `spheres` has four numbers for each: its middle and its radius. */
export function isSeen(planes, spheres, at) {
  const [x, y, z, radius] = [spheres[at], spheres[at + 1], spheres[at + 2], spheres[at + 3]];
  for (let plane = 0; plane < 24; plane += 4) {
    const distance = planes[plane] * x + planes[plane + 1] * y + planes[plane + 2] * z + planes[plane + 3];
    if (distance < -radius) return false;
  }
  return true;
}

/** Writes the ball around something that is moved by a matrix. */
export function moveSphere(spheres, at, { center, radius }, m) {
  const { x, y, z } = center;
  spheres[at] = m[0] * x + m[4] * y + m[8] * z + m[12];
  spheres[at + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  spheres[at + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  const long = (column) => Math.hypot(m[column], m[column + 1], m[column + 2]);
  // Wind bends things a little out of their ball.
  spheres[at + 3] = radius * Math.max(long(0), long(4), long(8)) * 1.08;
}

/** `product = one * other`, for matrices in the order of Three.js. */
export function multiply(one, other, product = new Float64Array(16)) {
  for (let column = 0; column < 16; column += 4) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let step = 0; step < 4; step += 1) sum += one[step * 4 + row] * other[column + step];
      product[column + row] = sum;
    }
  }
  return product;
}
