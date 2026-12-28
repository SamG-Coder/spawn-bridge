// Trees of boxes, so that a ray has to look at few of many triangles. Each node has two children and the boxes of both,
// in 16 numbers: the least corner of the first box and what it holds, its greatest corner, and the same for the second.
//
// What a box holds is another node, or a leaf: LEAF, the first of its things times 16, and how many there are.

export const LEAF = 0x80000000;
/** Numbers of a node. */
export const NODE = 16;
/** Things that a leaf holds at most. */
const MOST = 4;
/** Boxes into which the things of a node are sorted, to find out where to cut. */
const BINS = 12;
/** From this depth on a node is cut into halves of equal number: no tree may get deeper than the stack of a ray. */
const EVEN = 20;
/** A step through a node costs as much as looking at so many triangles. */
const STEP = 1.2;

/** A box with nothing in it. */
const NOWHERE = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
/** What is known of the bins while a cut is looked for. */
const bins = Array.from({ length: BINS }, () => new Float32Array(6));
const counts = new Uint32Array(BINS);
const right = new Float64Array(BINS);
const all = new Float32Array(6);

const leaf = (first, count) => (LEAF | (first * 16) | count) >>> 0;

/**
 * Makes a tree of things that have boxes: `boxes` has six numbers for each, the least corner and the greatest. Returns
 * the `nodes` as whole numbers whose bits are those of the boxes, the `order` in which the leaves name the things, the
 * `root`, which is a node or a leaf, and the box around all.
 */
export function treeOf(boxes, most = MOST) {
  const count = boxes.length / 6;
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  const mids = Float32Array.from({ length: count * 3 }, (_, i) => {
    const at = 6 * Math.floor(i / 3) + (i % 3);
    return (boxes[at] + boxes[at + 3]) / 2;
  });
  const whole = boxOf(boxes, order, 0, count);
  const nodes = new Uint32Array(Math.max(count - 1, 0) * NODE);
  const floats = new Float32Array(nodes.buffer);
  let made = 0;

  const waiting = [];
  /** Makes a node for some things, or a leaf, and returns what a box says that holds it. */
  const enter = (first, last, box, depth) => {
    const cut = cutOf(boxes, mids, order, first, last, box, most, depth);
    if (!cut && last - first <= most) return leaf(first, last - first);
    waiting.push({ at: made, first, last, depth, cut: cut ?? { axis: widest(box) } });
    return made++;
  };
  const root = enter(0, count, whole, 0);
  while (waiting.length > 0) {
    const { at, first, last, depth, cut } = waiting.pop();
    const middle = sort(order, mids, first, last, cut);
    for (const [side, from, to] of [[0, first, middle], [8, middle, last]]) {
      const inner = boxOf(boxes, order, from, to);
      const place = at * NODE + side;
      floats.set(inner.subarray(0, 3), place);
      floats.set(inner.subarray(3), place + 4);
      nodes[place + 3] = enter(from, to, inner, depth + 1);
    }
  }
  return { nodes: nodes.slice(0, made * NODE), order, root, box: whole };
}

function boxOf(boxes, order, first, last) {
  const box = new Float32Array(NOWHERE);
  for (let i = first; i < last; i++) grow(box, boxes, 6 * order[i]);
  return box;
}

function grow(box, boxes, at) {
  for (let axis = 0; axis < 3; axis++) {
    if (boxes[at + axis] < box[axis]) box[axis] = boxes[at + axis];
    if (boxes[at + axis + 3] > box[axis + 3]) box[axis + 3] = boxes[at + axis + 3];
  }
}

function areaOf(box) {
  const [x, y, z] = [box[3] - box[0], box[4] - box[1], box[5] - box[2]];
  return x < 0 ? 0 : x * y + y * z + z * x;
}

function widest(box) {
  const sides = [0, 1, 2].map((axis) => box[axis + 3] - box[axis]);
  return sides.indexOf(Math.max(...sides));
}

/** Where to cut so that rays have the least to do. Null if a leaf is cheaper, or nothing can be cut. */
function cutOf(boxes, mids, order, first, last, box, most, depth) {
  const count = last - first;
  if (count < 2 || depth >= EVEN) return null;
  let [cost, best] = [count <= most ? count : Infinity, null];
  const whole = Math.max(areaOf(box), 1e-30);
  for (let axis = 0; axis < 3; axis++) {
    let [low, high] = [Infinity, -Infinity];
    for (let i = first; i < last; i++) {
      const mid = mids[3 * order[i] + axis];
      low = Math.min(low, mid);
      high = Math.max(high, mid);
    }
    if (!(high > low)) continue;
    const scale = BINS / (high - low);
    counts.fill(0);
    for (const bin of bins) bin.set(NOWHERE);
    for (let i = first; i < last; i++) {
      const bin = Math.min(Math.floor((mids[3 * order[i] + axis] - low) * scale), BINS - 1);
      counts[bin]++;
      grow(bins[bin], boxes, 6 * order[i]);
    }
    // What lies to the right of each cut, and then from the left.
    let sum = 0;
    all.set(NOWHERE);
    for (let i = BINS - 1; i > 0; i--) {
      sum += counts[i];
      if (counts[i]) grow(all, bins[i], 0);
      right[i] = sum * areaOf(all);
    }
    sum = 0;
    all.set(NOWHERE);
    for (let i = 1; i < BINS; i++) {
      sum += counts[i - 1];
      if (counts[i - 1]) grow(all, bins[i - 1], 0);
      const costs = STEP + (sum * areaOf(all) + right[i]) / whole;
      if (sum > 0 && sum < count && costs < cost) [cost, best] = [costs, { axis, low, scale, bin: i }];
    }
  }
  return best;
}

/** Brings the things of a node into two groups and returns where the second begins. */
function sort(order, mids, first, last, { axis, low, scale, bin }) {
  if (scale === undefined) {
    order.subarray(first, last).sort((a, b) => mids[3 * a + axis] - mids[3 * b + axis]);
    return (first + last) >> 1;
  }
  let [left, right] = [first, last - 1];
  while (left <= right) {
    const isLeft = Math.min(Math.floor((mids[3 * order[left] + axis] - low) * scale), BINS - 1) < bin;
    if (isLeft) {
      left++;
      continue;
    }
    [order[left], order[right]] = [order[right], order[left]];
    right--;
  }
  return left;
}
