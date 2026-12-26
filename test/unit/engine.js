// Just enough of Spawn for the bridge to be loaded in Node.js. Whatever draws is tested in a browser: see `../browser`.

/** A canvas that knows colours in one way only, and paints nothing. */
class Canvas {
  constructor(width, height) {
    Object.assign(this, { width, height });
  }

  getContext() {
    return { fillStyle: "#000000", fillRect() {}, setTransform() {}, drawImage() {} };
  }
}

const reactions = {};

Object.assign(globalThis, {
  OffscreenCanvas: Canvas,
  devicePixelRatio: 1,
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  spawn: (fields) => ({ ...fields, at: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 0, z: 0 } }),
  destroy() {},
  having: () => [],
  on: (event, react) => (reactions[event] ??= []).push(react),
  me: undefined,
  time: { now: 0 },
  room: { rejoin() {} },
  canvas: { width: 1280, height: 720 },
  gpu: { features: new Set(["texture-compression-bc", "shader-f16"]) },
  files: { bytes: async () => null },
});

/** Lets something happen in the engine. */
export function happen(event, ...details) {
  for (const react of reactions[event] ?? []) react(...details);
}
