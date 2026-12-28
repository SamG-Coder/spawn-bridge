// A small imitation of Spawn's engine on a plain page with `navigator.gpu`, to write renderers and to test them. It
// runs files in Spawn's own form: their `buffers`, `textures`, `passes`, parts and `shader`. It knows no cameras, no
// lights and no things of Spawn's: only what a renderer of your own declares.
//
// Each pass goes to the card by itself, so that no piece of work is longer than the longest pass. `paced` is for a
// computer that somebody else needs at the same time: it cuts long passes into strips, by the dearest strip that it has
// seen at this size, and lets the card rest after each for as long as it has worked.
//
// Passes run in the order in which the files are given. Spawn finds an order of its own from what they read and write.
// `backward()` names every pass that reads what only a later one writes.

import { Clock } from "./clock.js";
import { overPart, overPixels, placed } from "./entry.js";
import { gather, listOf, partsOf, SAMPLERS } from "./gather.js";
import { link } from "./link.js";
import { grown, isDepth, Store } from "./store.js";

const CAMERA_BYTES = 32;
const WANTED = [
  ...["texture-compression-bc", "timestamp-query", "subgroups", "shader-f16", "float32-filterable"],
  ...["float32-blendable", "rg11b10ufloat-renderable"],
];
/**
 * What Spawn's engine asks for beyond the standard, as measured there in December 2026. Everything else stays at the
 * standard here too: a shader with more than 8 storage buffers, or targets of more than 32 bytes for a pixel, are
 * refused on the plain page already.
 */
const LIMITS = [
  ...["maxBufferSize", "maxStorageBufferBindingSize", "maxTextureDimension2D"],
  "maxSampledTexturesPerShaderStage",
];
const SHOWN = "bgra8unorm";
/** Workgroups that a dispatch may have along one side. */
const MOST_GROUPS = 65535;
/** Strips into which a pass is cut at most, and milliseconds that each may take. Some then cost twice as much. */
const STRIPS = 128;
const STRIP = 2.5;
/** Milliseconds of work that go to the card together before it rests. */
const TOGETHER = 5;
/** Milliseconds for a million pixels that a pass may take of which nothing is known yet. */
const UNKNOWN = 16;

export class Plain {
  #acts = [];
  #passes = [];
  #number = 0;
  #clock = null;
  /** Milliseconds for a million pixels in the dearest strip so far, by label, for pictures of this size. */
  #costs = new Map();
  #costsFor = "";
  /** Milliseconds on the card for each pass, by its label. */
  times = {};
  /** The longest piece of work that has been measured, and the pass that it belongs to. */
  longest = 0;
  longestOf = "";
  /** Milliseconds until each shader was compiled, all at once and from the first of them on. */
  compiled = {};
  errors = [];

  /** Asks for the card with all that it can do. Without `canvas` the picture stays in a texture, for `picture()`. */
  static async open({ canvas = null, size = [1280, 720] } = {}) {
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) throw new Error("this browser has no WebGPU");
    const requiredFeatures = WANTED.filter((it) => adapter.features.has(it));
    const limits = LIMITS.filter((it) => it in adapter.limits).map((it) => [it, adapter.limits[it]]);
    const device = await adapter.requestDevice({ requiredFeatures, requiredLimits: Object.fromEntries(limits) });
    return new Plain(device, canvas, size);
  }

  constructor(device, canvas, size) {
    this.device = device;
    this.canvas = canvas;
    this.size = size;
    device.onuncapturederror = ({ error }) => this.errors.push(error.message);
    this.store = new Store(device);
    const smooth = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" };
    const again = { addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 4 };
    this.samplers = {
      repeatSampler: device.createSampler({ ...smooth, ...again }),
      linearSampler: device.createSampler(smooth),
      nearestSampler: device.createSampler({}),
      shadowSampler: device.createSampler({ ...smooth, compare: "less-equal" }),
    };
    const { store } = this;
    /** What files know as `gpu` and `on`. */
    this.gpu = {
      features: device.features,
      limits: device.limits,
      writeBuffer: (...all) => store.writeBuffer(...all),
      writeTexture: (...all) => store.writeTexture(...all),
      readBuffer: (array) => store.readBuffer(array),
    };
    this.on = (what, act) => {
      if (what === "frame") this.#acts.push(act);
      else if (what === "gpu") act();
    };
  }

  /** Takes files over, { "name.js": module }. All at once, because they share one space of names. */
  async load(files) {
    const { store } = this;
    this.found = gather(files);
    this.#passes = this.found.passes;
    for (const [name, value] of Object.entries(this.found.buffers)) store.addBuffer(name, value);
    for (const [name, value] of Object.entries(this.found.textures)) store.addTexture(name, value);
    this.camera = new ArrayBuffer(CAMERA_BYTES);
    store.addBuffer("camera", new Uint8Array(this.camera));
    store.settle();
    const ends = await Promise.allSettled(this.#passes.map((pass) => this.#prepare(pass)));
    const wrong = new Set(ends.filter((it) => it.reason).map((it) => it.reason.message));
    if (wrong.size) throw new Error([...wrong].join("\n"));
    this.#clock = Clock.of(this.device);
  }

  // Shaders and pipelines

  async #prepare(pass) {
    const { names, homes, enables } = this.found.pool;
    const share = { names, enables, textures: this.store.textures, samplers: SAMPLERS };
    const fn = names.get(pass.shader);
    pass.isDisplay = pass.target === "display";
    pass.targets = pass.isDisplay ? [] : listOf(pass.target).map((it) => this.store.texture(it));
    if (pass.target === undefined) {
      if (!fn) throw new Error(`${pass.label}: nobody has ${pass.shader}`);
      const { code, bindings } = link({ entries: [pass.shader], own: homes.get(fn.file), ...share });
      pass.group = groupSize(fn, names);
      const make = (module) => this.device.createComputePipelineAsync({
        ...{ label: pass.label, layout: "auto" },
        compute: { module, entryPoint: pass.shader },
      });
      pass.draws = [await this.#draw(pass, pass.label, code, bindings, make)];
      return;
    }
    const shown = [{ name: "display", format: SHOWN }];
    const colours = pass.isDisplay ? shown : pass.targets.filter((it) => !isDepth(it.format));
    const makes = partsOf(pass, this.found.parts).map(({ part, name }) => {
      const output = part.own.get("VertexOutput");
      const own = new Map(part.own).set("VertexOutput", { ...output, text: placed(output) });
      const structs = (it) => own.get(it) ?? names.get(it);
      return { part, own, extra: overPart(own.get("vertex"), own.get(name), colours, structs) };
    });
    if (fn && !pass.isDisplay) {
      makes.unshift({ own: homes.get(fn.file), extra: overPixels(fn, colours, (it) => names.get(it)) });
    }
    if (!makes.length) throw new Error(`nothing draws in ${pass.label} (${pass.shader})`);
    pass.draws = await Promise.all(makes.map(async ({ part, own, extra }) => {
      const { code, bindings } = link({ entries: [], extra, own, ...share });
      const label = `${pass.label} ${part?.file ?? ""}`.trim();
      const draw = await this.#draw(pass, label, code, bindings, (module) =>
        this.device.createRenderPipelineAsync(this.#render(label, pass, part, module, colours)));
      return Object.assign(draw, { part });
    }));
  }

  async #draw(pass, label, code, bindings, make) {
    for (const { kind, name } of bindings) {
      if (kind === "buffer") this.store.buffer(name);
      const texture = kind === "texture" && this.store.texture(name);
      if (texture && pass.targets.includes(texture)) texture.isTwice = true;
    }
    const module = this.device.createShaderModule({ label, code });
    const { messages } = await module.getCompilationInfo();
    const wrong = messages.filter((it) => it.type === "error");
    if (wrong.length) {
      const lines = code.split("\n");
      const told = wrong.slice(0, 6).map((it) => `${it.message}\n    ${lines[it.lineNum - 1]?.trim()}`);
      throw new Error(`WGSL of ${label}:\n${told.join("\n")}`);
    }
    const begun = performance.now();
    try {
      const pipeline = await make(module);
      this.compiled[label] = Math.round(performance.now() - begun);
      return { pipeline, bindings, key: "", group: null };
    } catch (error) {
      throw new Error(`${label}: ${error.message}`);
    }
  }

  #render(label, pass, part, module, colours) {
    const how = { ...part?.module.pipeline, ...pass.pipeline };
    const { blend, writeMask, cullMode = "none", topology = "triangle-list", ...rest } = how;
    const depth = pass.targets.find((it) => isDepth(it.format));
    const more = { ...(blend ? { blend } : {}), ...(writeMask === undefined ? {} : { writeMask }) };
    // Spawn clears a depth to 1, so nearer has to be less.
    const depthStencil = { depthCompare: "less-equal", depthWriteEnabled: true, ...rest, format: depth?.format };
    return {
      ...{ label, layout: "auto" },
      vertex: { module, entryPoint: "vertexEntry" },
      fragment: { module, entryPoint: "fragmentEntry", targets: colours.map(({ format }) => ({ format, ...more })) },
      primitive: { topology, cullMode },
      ...(depth ? { depthStencil } : {}),
    };
  }

  // Frames

  /** Draws one frame. `now` and `dt` are seconds. */
  frame(now, dt) {
    this.#begins(now, dt);
    for (const pass of this.#passes) {
      for (let turn = 0; turn < timesOf(pass); turn++) this.#sends((encoder) => this.#run(encoder, pass));
    }
    this.#ends();
  }

  /**
   * The same in strips, with a rest after each unless speed is measured. Promises that the card has drawn it. Times
   * with rests say nothing about speed: between them the card slows down.
   */
  async paced(now, dt, { rests = true } = {}) {
    if (this.#costsFor !== this.size.join()) this.#costs.clear();
    this.#costsFor = this.size.join();
    const { queue } = this.device;
    this.#begins(now, dt);
    await queue.onSubmittedWorkDone();
    // Short pieces go together, as waiting for each takes longer than its work.
    let [begun, owed] = [performance.now(), 0];
    const rest = async () => {
      await queue.onSubmittedWorkDone();
      await restsFor(performance.now() - begun);
      [begun, owed] = [performance.now(), 0];
    };
    for (const pass of this.#passes) {
      for (let turn = 0; turn < timesOf(pass); turn++) {
        const strips = this.#stripsOf(pass);
        for (let strip = 0; strip < strips; strip++) {
          const owes = this.#owes(pass, strips);
          if (rests && owed > 0 && owed + owes > TOGETHER) await rest();
          this.#sends((encoder) => this.#run(encoder, pass, { strip, strips }));
          owed += owes;
        }
      }
    }
    if (rests) await rest();
    else await queue.onSubmittedWorkDone();
    await this.#ends();
  }

  /** What a strip of a pass is expected to take. One that has not been measured goes alone. */
  #owes(pass, strips) {
    const cost = this.#costs.get(pass.label);
    if (cost !== undefined) return (cost * millionsOf(pass)) / strips;
    return this.times[pass.label] || TOGETHER;
  }

  /**
   * Strips that keep a pass short, by what it has cost so far: rows of the picture, or shares of what it draws. A pass
   * that does both is left whole, and so is the display.
   */
  #stripsOf(pass) {
    const isMixed = pass.draws.some(({ part }) => !part !== !pass.draws[0].part);
    if (pass.target === undefined || pass.isDisplay || isMixed) return 1;
    const cost = this.#costs.get(pass.label) ?? UNKNOWN;
    return Math.min(Math.max(Math.ceil((cost * millionsOf(pass)) / STRIP), 1), STRIPS);
  }

  #begins(now, dt) {
    for (const act of this.#acts) act(now, dt);
    new Float32Array(this.camera).set([now, dt, ...this.size, 1]);
    new Uint32Array(this.camera)[5] = this.#number++;
    this.store.sendBytes("camera", 0, new Uint8Array(this.camera));
    this.store.begin();
    this.#clock?.begin();
  }

  #sends(act) {
    const encoder = this.device.createCommandEncoder();
    act(encoder);
    this.device.queue.submit([encoder.finish()]);
  }

  async #ends() {
    const took = await this.#clock?.end(this.device.queue, this.device.createCommandEncoder());
    if (!took) return;
    const times = Object.fromEntries(this.#passes.map(({ label }) => [label, 0]));
    for (const [{ pass, strips }, milliseconds] of took) {
      times[pass.label] += milliseconds;
      if (milliseconds > this.longest) Object.assign(this, { longest: milliseconds, longestOf: pass.label });
      if (!milliseconds || pass.target === undefined || pass.isDisplay) continue;
      const cost = (milliseconds * strips) / millionsOf(pass);
      this.#costs.set(pass.label, Math.max(this.#costs.get(pass.label) ?? 0, cost));
    }
    this.times = times;
  }

  #run(encoder, pass, { strip, strips } = { strip: 0, strips: 1 }) {
    const { label, targets } = pass;
    const timestampWrites = this.#clock?.stamps({ pass, strips });
    if (pass.target === undefined) {
      const groups = Math.ceil(grown(pass.count) / pass.group);
      if (!groups) return;
      const wide = Math.min(groups, MOST_GROUPS);
      const run = encoder.beginComputePass({ label, timestampWrites });
      run.setPipeline(pass.draws[0].pipeline);
      run.setBindGroup(0, this.#bound(pass.draws[0]));
      run.dispatchWorkgroups(wide, Math.ceil(groups / wide));
      run.end();
      return;
    }
    // A pass that reads its own target finds there what it left the last time, and draws to the other of the two.
    const view = (it) => it.targets[it.isTwice ? 1 - it.now : 0][pass.layer ?? 0];
    const load = (it) => (strip > 0 || (it.isClear && !it.isTwice && pass.layer === undefined) ? "load" : "clear");
    const depth = targets.find((it) => isDepth(it.format));
    const colour = (it) => ({ view: view(it), loadOp: load(it), storeOp: "store", clearValue: [0, 0, 0, 0] });
    const shown = () => [{ view: this.#display(), loadOp: "clear", storeOp: "store" }];
    const depthStencilAttachment = depth && {
      ...{ view: view(depth), depthLoadOp: load(depth), depthStoreOp: "store", depthClearValue: 1 },
    };
    const run = encoder.beginRenderPass({
      ...{ label, timestampWrites },
      colorAttachments: pass.isDisplay ? shown() : targets.filter((it) => it !== depth).map(colour),
      ...(depth ? { depthStencilAttachment } : {}),
    });
    if (strips > 1 && !pass.draws[0].part) {
      const { width, height } = targets[0].all[0];
      const row = (i) => Math.floor((height * i) / strips);
      run.setScissorRect(0, row(strip), width, row(strip + 1) - row(strip));
    }
    for (const draw of pass.draws) {
      const count = draw.part ? grown(draw.part.module.vertexCount) : 3;
      const instances = draw.part ? grown(draw.part.module.instances ?? 1) : 1;
      if (!count || !instances) continue;
      run.setPipeline(draw.pipeline);
      run.setBindGroup(0, this.#bound(draw));
      const isMany = instances >= strips;
      const { first, many } = shareOf(isMany ? instances : count / 3, strip, strips);
      if (!draw.part) run.draw(count, instances);
      else if (isMany) run.draw(count, many, 0, first);
      else run.draw(3 * many, instances, 3 * first);
    }
    run.end();
    if (strip < strips - 1) return;
    for (const it of targets) {
      it.isClear = true;
      if (it.isTwice) Object.assign(it, { now: 1 - it.now, version: it.version + 1 });
    }
  }

  #bound(draw) {
    const layout = draw.pipeline.getBindGroupLayout(0);
    const { store } = this;
    const things = draw.bindings.map(({ kind, name }) => {
      if (kind === "sampler") return null;
      return kind === "buffer" ? store.buffer(name) : store.texture(name);
    });
    const key = things.map((it) => it?.version).join();
    if (draw.group && draw.key === key) return draw.group;
    const entries = draw.bindings.map(({ kind, name }, binding) => {
      const it = things[binding];
      if (kind === "sampler") return { binding, resource: this.samplers[name] };
      return { binding, resource: kind === "buffer" ? { buffer: it.buffer } : it.views[it.isTwice ? it.now : 0] };
    });
    draw.key = key;
    draw.group = this.device.createBindGroup({ layout, entries });
    return draw.group;
  }

  // What it shows

  #display() {
    if (this.canvas) {
      if (!this.context) {
        this.context = this.canvas.getContext("webgpu");
        this.context.configure({ device: this.device, format: SHOWN, alphaMode: "opaque" });
      }
      return this.context.getCurrentTexture().createView();
    }
    const [width, height] = this.size;
    if (this.shown?.width !== width || this.shown.height !== height) {
      this.shown?.destroy();
      const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC;
      this.shown = this.device.createTexture({ size: [width, height], format: SHOWN, usage });
    }
    return this.shown.createView();
  }

  /** The finished picture, or a texture by its name: { width, height, format, bytes }. */
  picture(name = undefined, layer = 0) {
    if (name === undefined) return this.store.pixels(this.shown);
    const it = this.store.texture(name);
    return this.store.pixels(it.all[it.isTwice ? it.now : 0], layer);
  }

  /** Passes that read what a later pass writes, and do not write it themselves. */
  backward() {
    const writes = (pass) => [
      ...pass.targets.map((it) => it.name),
      ...pass.draws.flatMap(({ bindings }) => bindings.filter((it) => it.writes).map((it) => it.name)),
    ];
    return this.#passes.flatMap((pass, at) => {
      const own = new Set(writes(pass));
      const all = pass.draws.flatMap(({ bindings }) => bindings.map((it) => it.name));
      const reads = new Set(all.filter((it) => !own.has(it)));
      const told = (later) =>
        writes(later).filter((it) => reads.has(it)).map((it) => `${pass.label} reads ${it} of ${later.label}`);
      return this.#passes.slice(at + 1).flatMap(told);
    });
  }
}

/** Which of so many belong to a strip. */
function shareOf(all, strip, strips) {
  const first = Math.floor((all * strip) / strips);
  return { first, many: Math.floor((all * (strip + 1)) / strips) - first };
}

/** Waits so many milliseconds. Not by a timer: those of a page that nobody sees are held back. */
async function restsFor(milliseconds) {
  const until = performance.now() + milliseconds;
  const { port1, port2 } = new MessageChannel();
  while (performance.now() < until) {
    await new Promise((done) => {
      port1.onmessage = done;
      port2.postMessage(0);
    });
  }
  // A port that stays open keeps tests from ending.
  port1.close();
}

const timesOf = (pass) => Number(grown(pass.times ?? 1));

/** Millions of pixels of what a pass draws to. */
const millionsOf = ({ targets: [{ all: [it] }] }) => (it.width * it.height) / 1e6;

/** Invocations of a workgroup. Its sizes may be names of constants. */
function groupSize(fn, names) {
  const [, inside] = /@workgroup_size\s*\(([^)]*)\)/.exec(fn.text);
  const number = (word) => parseInt(/^\d/.test(word) ? word : names.get(word).text.split("=")[1]);
  const sizes = inside.split(",").map((it) => it.trim()).filter(Boolean);
  return sizes.reduce((all, it) => all * number(it), 1);
}
