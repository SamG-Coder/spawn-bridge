// What a game uses of the traced renderer: it takes a scene, looks before each picture what has changed in it, and
// tells the card. docs/traced.md describes the scene.

import { begin } from "../gpu/ready.js";
import { Pace } from "../gpu/pace.js";
import { cross, dot, scaled, subtract, unit } from "./matrix.js";
import { probes } from "./gather.js";
import { buffers as lampBuffers } from "./lamps.js";
import { hang } from "./pictures.js";
import { buffers as rayBuffers } from "./rays.js";
import { gridOf, joined, lampsOf, materialsOf, meshOf, thingsOf } from "./scene.js";
import { buffers as surfaceBuffers } from "./surface.js";
import { buffers as viewBuffers, inner, VIEW } from "./view.js";

/** What has changed is told in so many pictures, because Spawn may leave out any one of them. */
const TOLD = 3;
/** Probes at most, and how many of them have their turn in a picture: usually, and on a card that gets less to do. */
const PROBES = 4096;
const TURNS = [768, 192];
/** Rounds of the probes that count together: while all stays, while things move, and while the light changes. */
const ROUNDS = 100;
const MOVING = 24;
const CHANGING = 4;
/**
 * After a change the rounds that count together grow by one in so many rounds, and the first of them count alone. What
 * is left of the old light goes from wall to wall and comes back in each round: a faster growth would keep it for long.
 */
const GROWS = 8;
/** So many rounds later the light has settled, and pictures may be laid on each other for good. */
const SETTLED = 16;
/** Looks into a pixel before they begin again: while something moves, and while all rests. */
const LOOKS = [16, 128];
/** Texels along each side of a picture, unless the game says so. */
const TEXELS = 512;
/** Without a sky it is night. */
const SKY = { above: [0, 0, 0], edge: [0, 0, 0], ground: [0, 0, 0] };

const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Van der Corput's row, whose numbers fill the space between 0 and 1 evenly. */
function halton(index, base) {
  let [sum, share] = [0, 1];
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    share /= base;
    sum += share * (i % base);
  }
  return sum;
}

/** Numbers on the card, which are only sent if they have changed. */
class Told {
  #last = null;
  #due = 0;

  constructor(array) {
    this.array = array;
  }

  /** Returns whether they are others than the last time. */
  send(numbers) {
    const isNews = !this.#last || numbers.length !== this.#last.length || numbers.some((it, i) => it !== this.#last[i]);
    if (isNews) this.#due = TOLD;
    this.#last = numbers;
    // The engine keeps what it is given, so it gets a copy.
    if (this.#due-- > 0) gpu.writeBuffer(this.array, 0, numbers.length, numbers.slice());
    return isNews;
  }
}

export class Renderer {
  /** How much of the light the eyes let in. 0 leaves that to them: they open and close by themselves. */
  exposure = 0;
  /** Gives a slower card fewer pixels. Null for always all of them. */
  pace = new Pace({ lean: [0, 0, 0, 0, 0, 1, 1, 1], left: [1, 0.7] });
  #texture;
  #scene = null;
  #meshes = new Map();
  #things = new Told(rayBuffers.tracedThings);
  #materials = new Told(surfaceBuffers.tracedMaterials);
  #lamps = new Told(lampBuffers.tracedLamps);
  #sky = "";
  #layers = new Map();
  /** Things that there is room for. */
  #room = 0;
  #placed = null;
  #tree = { root: 0xffffffff, nodes: new Uint32Array(0) };
  #treeDue = 0;
  #grid = null;
  #number = 0;
  #fresh = TOLD;
  #rested = 0;
  #sinceLight = 0;
  /** The probe that has its turn next, and how many rounds there have been. */
  #probe = 0;
  #round = 0;
  #camera = "";
  #last = 0;

  /** `canvas` says where the picture is on the page: behind everything, all over the display. */
  constructor({ canvas = null, texture = TEXELS } = {}) {
    // The page has to know it, so that it does not lay its ground over the picture.
    canvas?.claim?.(this);
    this.canvas = canvas;
    this.#texture = texture;
  }

  /** Takes a scene over: its meshes and pictures are made ready once, here. All else may change from then on. */
  enter(scene) {
    const names = Object.keys(scene.meshes);
    const meshes = names.map((name) => meshOf(scene.meshes[name], name));
    const { nodes, faces, corners, at } = joined(meshes, Math.max(scene.things.length, 1));
    this.#meshes = new Map(names.map((name, i) => [name, at[i]]));
    for (const [name, all] of [["tracedNodes", nodes], ["tracedFaces", faces], ["tracedCorners", corners]]) {
      gpu.writeBuffer(rayBuffers[name], 0, all.length, all);
    }
    const pictures = [...new Set(Object.values(scene.materials).map((it) => it.picture).filter(Boolean))];
    this.#layers = new Map(pictures.map((picture, i) => [picture, i]));
    hang(pictures, this.#texture);
    this.#scene = scene;
    this.#room = scene.things.length;
    this.#placed = null;
    this.#place(true);
    const { within } = scene;
    this.#grid = gridOf(within ? within.flat() : (this.#tree.box ?? [0, 0, 0, 1, 1, 1]), PROBES);
    probes.count = this.#grid.all;
    this.#fresh = TOLD;
    this.#probe = 0;
    this.#sinceLight = 0;
  }

  /** Tells the card where everything is, if anything has moved. Returns whether it has. */
  #place(isNew) {
    const { things, materials } = this.#scene;
    if (things.length > this.#room) throw new Error("a scene that gets more things has to be entered again");
    const looks = Object.entries(materials);
    const known = new Map(looks.map(([name, it], number) => [name, { number, isClear: it.transmission > 0.5 }]));
    const found = thingsOf(things, this.#meshes, known, this.#placed);
    const isNews = this.#things.send(found.numbers);
    this.#placed = found.numbers;
    // What rests now but moved before has only another place before.
    if (isNews || isNew) this.#treeDue = TOLD;
    if (this.#treeDue-- > 0) {
      this.#tree = found;
      if (found.nodes.length) gpu.writeBuffer(rayBuffers.tracedNodes, 0, found.nodes.length, found.nodes.slice());
    }
    return isNews;
  }

  /**
   * Draws the scene as it is now. The camera is `{ at, towards, up, field }`, with the angle in degrees from the lower
   * edge to the upper one. With `cut` it has not moved there but jumped, and nothing before that counts.
   */
  render(camera) {
    if (!this.#scene) return;
    begin();
    const now = performance.now();
    const dt = Math.min(Math.max((now - this.#last) / 1000, 0), 0.1);
    const { width, height } = globalThis.canvas;
    const size = this.pace ? this.pace.size([width, height]) : [width, height];
    if (size.join() !== inner.size.join() || camera.cut) this.#fresh = TOLD;
    inner.size = size;

    const { sun, sky = SKY, around = [0, 0, 0], lamps = [], materials } = this.#scene;
    const hasMoved = this.#place(false);
    const looks = this.#materials.send(materialsOf(Object.values(materials), this.#layers));
    const shines = this.#lamps.send(lampsOf(lamps));
    const said = JSON.stringify([sun, sky, around]);
    if (looks || shines || said !== this.#sky) this.#sinceLight = 0;
    this.#sky = said;
    const place = JSON.stringify([camera.at, camera.towards, camera.up, camera.field, size]);
    const isStill = place === this.#camera && !hasMoved && this.#sinceLight > SETTLED * this.#roundOf();
    this.#rested = isStill ? this.#rested + 1 : 0;
    this.#camera = place;
    this.#tell(camera, { size, dt, sun, sky, around, lamps, hasMoved });
    this.pace?.ticks(now, { hides: this.#rested === 0 });
    this.#last = now;
    this.#fresh = Math.max(this.#fresh - 1, 0);
    this.#sinceLight++;
    // On an ordinary page nobody else would draw it.
    globalThis.plainCard?.draws(now / 1000, dt);
  }

  /** Probes that have their turn in a picture. */
  #turns() {
    return TURNS[Math.min(this.pace?.lean ?? 0, 1)];
  }

  /** Pictures until each probe has had its turn. */
  #roundOf() {
    return Math.ceil(this.#grid.all / this.#turns());
  }

  /** How many rounds of the probes the next one is added to. */
  #roundsThatCount(hasMoved) {
    const since = this.#sinceLight / this.#roundOf();
    if (since < 1) return CHANGING;
    return Math.min(Math.floor((since - 1) / GROWS), hasMoved ? MOVING : ROUNDS);
  }

  #tell({ at, towards, up = [0, 1, 0], field = 50 }, { size, dt, sun, sky, around, lamps, hasMoved }) {
    const [width, height] = size;
    const ahead = unit(subtract(towards, at));
    const right = unit(cross(ahead, up));
    const tall = Math.tan((field * Math.PI) / 360);
    const rests = this.#rested > 0;
    const look = 1 + (this.#number % LOOKS[Number(rests)]);
    const { start, step, count, all } = this.#grid;
    const lean = this.pace?.lean ?? 0;
    const turns = this.#turns();
    // A round ends with the last probe, so that all of one round send their rays the same ways.
    probes.now = Math.min(turns, all - this.#probe);
    const light = sun?.light ?? [0, 0, 0];
    // About as bright as a white wall is. What is far brighter than that may not outweigh everything else.
    const shine = lamps.reduce((sum, it) => sum + luma(it.light), 0) / 6;
    const lit = shine + luma(light) / 3 + luma(sky.above) + luma(around);
    const numbers = new Float32Array(VIEW);
    const whole = new Uint32Array(numbers.buffer);
    const rows = [
      [...at, 0],
      [...scaled(right, (tall * width) / height), 0],
      [...scaled(cross(right, ahead), tall), 0],
      [...ahead, 0],
      [width, height, halton(look, 2) - 0.5, halton(look, 3) - 0.5],
      [...unit(sun?.way ?? [0, 1, 0]), sun?.size ?? 0.0047],
      [...light, this.#rested],
      [...sky.above, this.exposure],
      [...sky.edge, dt],
      [...sky.ground, 0],
      [...around, 0],
      [...start, step],
      [0, 0, 0, 0],
      [0, 0, this.#roundsThatCount(hasMoved), Math.max(20 * lit, 1e-3)],
    ];
    numbers.set(rows.flat());
    this.#number++;
    for (const [i, value] of Object.entries({
      ...{ 3: this.#number, 7: Number(this.#fresh > 0), 11: lean, 15: lamps.length },
      ...{ 39: this.#tree.root, 43: this.#round, 48: count[0], 49: count[1], 50: count[2], 51: all },
      ...{ 52: this.#probe, 53: probes.now },
    })) whole[i] = value;
    this.#probe += probes.now;
    if (this.#probe === all) [this.#probe, this.#round] = [0, this.#round + 1];
    // A camera that looks at its own place shows nothing, and would spoil all that is remembered.
    if (dot(ahead, ahead) > 0) gpu.writeBuffer(viewBuffers.tracedView, 0, VIEW, numbers);
  }
}
