// Draws a scene of Three.js with Spawn's engine.
//
// It is used like a `WebGLRenderer`. Three.js itself does everything up to the picture: it knows what is where. This
// goes through the scene, writes down what can be seen, and leaves the drawing to `solid.js`, `leafy.js`, `glass.js`
// and `cast.js`.

import { AGAIN, begin } from "../gpu/ready.js";
import { clock } from "../page/browser/clock.js";
import { window } from "../page/browser/window.js";
import { isSeen, multiply, planesOf } from "./cull.js";
import { aim, Lights, sendFrame } from "./frame.js";
import { List } from "./list.js";
import { isKnown, warn } from "./materials.js";
import { Mirror } from "./mirror.js";
import { colors, values } from "./pictures.js";
import { buffers } from "./scene.js";
import { shade, SPACE } from "./shade.js";
import { PIECE } from "./shapes.js";
import { recordOf, sendAll } from "./store.js";

/** A part of the picture: the thing that draws it, and the pieces it is made of. */
class Part {
  /** The engine may draw with the count of one frame and the pieces of another, so it is always told a few more. */
  #most = 0;

  constructor(name, buffer, space, isFarFirst) {
    this.name = `bridge/three/${name}`;
    this.list = new List(isFarFirst);
    this.mirror = new Mirror(buffer);
    this.thing = spawn({ at: [space, 0, 0, 0], [this.name]: { count: 1 } });
  }

  send() {
    const { count } = this.list;
    this.mirror.write(0, this.list.sorted(PIECE), count * 2);
    this.mirror.send();
    this.#most = Math.max(count, Math.floor(this.#most * 0.99));
    const wanted = Math.ceil((this.#most * 1.1 + 1) / 256) * 256;
    if (this.thing[this.name].count !== wanted) this.thing[this.name].count = wanted;
  }

  remove() {
    destroy(this.thing);
  }
}

export class Renderer {
  isWebGLRenderer = false;
  isSpawnRenderer = true;
  shadowMap = { enabled: false, type: 1, autoUpdate: true, needsUpdate: false };
  toneMapping = 0;
  toneMappingExposure = 1;
  outputColorSpace = "srgb";
  sortObjects = true;
  autoClear = true;
  info = { autoReset: true, render: { calls: 0, triangles: 0, points: 0, lines: 0, frame: 0 }, reset() {} };
  xr = { enabled: false, isPresenting: false, addEventListener() {}, removeEventListener() {} };
  capabilities = { isWebGL2: true, maxTextures: 16, maxTextureSize: 8192, getMaxAnisotropy: () => 4 };
  #time = null;
  #ratio = 1;
  #loop = null;
  #parts = null;
  #back = null;

  /** `canvas` says where the picture is on the page: behind everything, all over the display. */
  constructor({ canvas = window.document.createElement("canvas"), THREE, antialias = true }) {
    this.domElement = canvas;
    this.THREE = THREE;
    this.antialias = antialias;
    this.clearColor = new THREE.Color(0);
    /** Numbers of the game for `look.js`. */
    this.uniforms = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0));
    canvas.claim(this);
  }

  /** The time in seconds that `look.js` moves things by. */
  get time() {
    return this.#time ?? clock.now / 1000;
  }

  set time(seconds) {
    this.#time = seconds;
  }

  setSize(width, height, isStyled = true) {
    this.domElement.width = Math.floor(width * this.#ratio);
    this.domElement.height = Math.floor(height * this.#ratio);
    if (!isStyled) return;
    this.domElement.style.width = `${width}px`;
    this.domElement.style.height = `${height}px`;
  }

  getSize(target) {
    return target.set(this.domElement.width / this.#ratio, this.domElement.height / this.#ratio);
  }

  getDrawingBufferSize(target) {
    return target.set(this.domElement.width, this.domElement.height);
  }

  /** The engine draws with as many pixels as it sees fit, whatever is said here. */
  setPixelRatio(ratio) {
    const { width, height } = this.getSize(new this.THREE.Vector2());
    this.#ratio = ratio;
    this.setSize(width, height, false);
  }

  getPixelRatio() {
    return this.#ratio;
  }

  setClearColor(color) {
    this.clearColor.set(color);
  }

  getClearColor(target) {
    return target.copy(this.clearColor);
  }

  setRenderTarget(target) {
    if (target) warn("a renderer on Spawn only draws to the display");
  }

  getRenderTarget() {
    return null;
  }

  getContext() {
    return null;
  }

  clear() {}
  clearDepth() {}
  compile() {}
  async compileAsync() {}

  setAnimationLoop(loop) {
    if (this.#loop) window.cancelAnimationFrame(this.#loop.id);
    this.#loop = null;
    if (!loop) return;
    const turning = { id: 0 };
    const turn = (now) => {
      if (this.#loop !== turning) return;
      turning.id = window.requestAnimationFrame(turn);
      loop(now);
    };
    this.#loop = turning;
    turning.id = window.requestAnimationFrame(turn);
  }

  dispose() {
    this.setAnimationLoop(null);
    if (!this.#parts) return;
    for (const part of Object.values(this.#parts)) part.remove();
    destroy(this.#back);
    this.#parts = null;
  }

  render(scene, camera) {
    if (!this.#parts) this.#open();
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    const { solid, leafy, glass, cast } = this.#parts;
    const { render } = this.info;
    render.frame += 1;
    render.calls = 0;
    const clip = multiply(camera.projectionMatrix.elements, camera.matrixWorldInverse.elements);
    const [lights, meshes] = [new Lights(), []];
    collect(scene, camera, lights, meshes);
    const caster = this.shadowMap.enabled ? lights.caster : null;
    const isDue = caster && this.#isShadeDue();
    for (const part of [solid, leafy, glass]) part.list.clear();
    if (isDue) cast.list.clear();
    const eyes = { planes: planesOf(clip), eye: camera.matrixWorld.elements };
    const sun = isDue && pointAt(caster);
    for (const mesh of meshes) {
      const record = recordOf(mesh, render.frame);
      render.calls += list(mesh, record, eyes, (material) => this.#partFor(material).list);
      if (sun && mesh.castShadow) list(mesh, record, { ...eyes, planes: sun }, () => cast.list);
    }
    if (isDue) {
      aim(caster, cast.list.count);
      cast.send();
    }
    for (const part of [solid, leafy, glass]) part.send();
    const counts = [solid, leafy, glass].map(({ list: { count } }) => count);
    render.triangles = counts.reduce((sum, count) => sum + (count * PIECE) / 3, 0);
    sendAll(render.frame);
    colors.send();
    values.send();
    // The engine smooths edges by itself where a player has asked it to.
    const isSmooth = this.antialias && !globalThis.canvas.antialias;
    sendFrame({ renderer: this, scene, camera, clip, lights, caster, counts, isSmooth });
    begin();
  }

  #open() {
    this.#parts = {
      solid: new Part("solid", buffers.threeSolid, 1),
      leafy: new Part("leafy", buffers.threeLeafy, 1),
      glass: new Part("glass", buffers.threeGlass, 1, true),
      cast: new Part("cast", buffers.threeCast, SPACE),
    };
    this.#back = spawn({ at: [1, 0, 0, 0], "bridge/three/back": { count: 1 } });
  }

  #partFor(material) {
    const { solid, leafy, glass } = this.#parts;
    if (material.transparent) return glass;
    return material.alphaTest > 0 || material.side !== 0 ? leafy : solid;
  }

  /** Shadows are drawn anew in each frame, unless the game wants to say when. Then a few times over, to be sure. */
  #isShadeDue() {
    const { shadowMap } = this;
    if (shadowMap.autoUpdate || shadowMap.needsUpdate) shade.isDue = AGAIN;
    else if (shade.isDue > 0) shade.isDue -= 1;
    shadowMap.needsUpdate = false;
    return shade.isDue > 0;
  }
}

/** Goes through what is visible, and sorts it into lights and meshes. */
function collect(object, camera, lights, meshes) {
  if (!object.visible) return;
  if (object.isLOD && object.autoUpdate) object.update(camera);
  if (object.layers.test(camera.layers)) {
    if (object.isLight) lights.add(object);
    else if (object.isSkinnedMesh || object.isBatchedMesh || object.morphTargetInfluences?.length) {
      warn(`${object.type} with bones or shapes that change cannot be drawn on Spawn, and is left out`);
    } else if (object.isMesh) meshes.push(object);
    else if (object.isLine || object.isPoints || object.isSprite) warn(`${object.type} cannot be drawn on Spawn`);
  }
  for (const child of object.children) collect(child, camera, lights, meshes);
}

/** Lights whose shadows have been drawn before. */
const known = new WeakSet();

/** Points the camera of the shadows at the scene, and returns what it sees. */
function pointAt(light) {
  const { shadow } = light;
  const { x: wanted } = shadow.mapSize;
  if (wanted !== shade.size) {
    warn(`shadows have ${shade.size} texels a side, not ${wanted}. The settings can say three: { shadow: ${wanted} }`);
  }
  if (!known.has(light)) shadow.camera.updateProjectionMatrix();
  known.add(light);
  shadow.updateMatrices(light);
  return planesOf(multiply(shadow.camera.projectionMatrix.elements, shadow.camera.matrixWorldInverse.elements));
}

/** Writes down every piece of a mesh that can be seen. Returns how many of its copies there are. */
function list(mesh, { copies, room, spheres, first, ranges, materials }, { planes, eye }, listFor) {
  let seen = 0;
  const parts = ranges.flatMap((range) => {
    const material = materials[range.material] ?? materials[0];
    if (!material.visible || !isKnown(material)) return [];
    return [{ ...range, things: first + materials.indexOf(material) * room, list: listFor(material) }];
  });
  for (let copy = 0; copy < copies; copy += 1) {
    const at = copy * 4;
    if (!isSeen(planes, spheres, at)) continue;
    seen += 1;
    const distance = Math.hypot(spheres[at] - eye[12], spheres[at + 1] - eye[13], spheres[at + 2] - eye[14]);
    for (const part of parts) {
      part.list.add(distance, mesh.renderOrder, part.things + copy, part.first, part.pieces);
    }
  }
  return seen;
}
