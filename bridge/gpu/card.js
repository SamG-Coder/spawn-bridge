// The graphics card as a game with a WebGPU renderer sees it.
//
// Spawn's engine owns the real one and lets nobody else near it. So the game gets a card that draws nothing: it hands
// everything it is told to an `ear`, which passes it on to the engine in the engine's own terms. The ear is what a game
// has to bring along: `docs/webgpu.md` tells how.
//
//   gone(resource)                        a buffer or texture is not needed any more
//   wrote(buffer, offset, bytes)          numbers arrived
//   painted(texture, level, layer, bytes, row)
//   pasted(texture, picture)              a decoded picture went into the largest level
//   submitted(steps)                      passes and copies, see recording.js
//   finished()                            promises to resolve as soon as everything so far has been done
//   times(size)                           the times that the card has written to a buffer of this many bytes

import { Buffer, Group, Module, Pipeline, Texture, copied } from "./resources.js";
import { BundleEncoder, CommandEncoder } from "./recording.js";

/** Abilities that depend on the card that is really there. */
const OPTIONS = ["texture-compression-bc", "texture-compression-astc", "texture-compression-etc2"];

const LIMITS = {
  // What every card with WebGPU can do.
  ...{ maxTextureDimension1D: 8192, maxTextureDimension3D: 2048, maxTextureArrayLayers: 256, maxBindGroups: 4 },
  ...{ maxBindingsPerBindGroup: 1000, maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16 },
  ...{ maxStorageBuffersPerShaderStage: 8, maxStorageTexturesPerShaderStage: 4, maxUniformBuffersPerShaderStage: 12 },
  ...{ maxUniformBufferBindingSize: 65536, minUniformBufferOffsetAlignment: 256, maxVertexBuffers: 8 },
  ...{ minStorageBufferOffsetAlignment: 256, maxVertexAttributes: 16, maxVertexBufferArrayStride: 2048 },
  ...{ maxInterStageShaderVariables: 16, maxColorAttachments: 8, maxComputeInvocationsPerWorkgroup: 256 },
  ...{ maxComputeWorkgroupStorageSize: 16384, maxComputeWorkgroupSizeX: 256, maxComputeWorkgroupSizeY: 256 },
  ...{ maxComputeWorkgroupSizeZ: 64, maxComputeWorkgroupsPerDimension: 65535, maxImmediateSize: 64 },
  // Spawn makes no texture larger than this.
  maxTextureDimension2D: 8192,
  maxBufferSize: 2 ** 31,
  maxStorageBufferBindingSize: 2 ** 31,
};

class Queue {
  constructor(card) {
    this.card = card;
  }

  /** `start` and `length` are counted in the items of a typed array, and in bytes for everything else. */
  writeBuffer(buffer, offset, memory, start = 0, length = undefined) {
    this.card.ear.wrote(buffer, offset, copied(memory, start, length));
  }

  writeTexture({ texture, mipLevel = 0, origin }, memory, { offset = 0, bytesPerRow, rowsPerImage }, size) {
    const [, height = 1, layers = 1] = Array.isArray(size) ? size : [size.width, size.height, size.depthOrArrayLayers];
    const all = copied(memory);
    const bytes = bytesPerRow ? all.slice(offset, offset + bytesPerRow * (rowsPerImage ?? height) * layers) : all;
    this.card.ear.painted(texture, mipLevel, origin?.z ?? 0, bytes, bytesPerRow);
  }

  copyExternalImageToTexture({ source }, { texture }) {
    this.card.ear.pasted(texture, source);
  }

  submit(lists) {
    for (const steps of lists) this.card.ear.submitted(steps);
  }

  onSubmittedWorkDone() {
    return this.card.ear.finished();
  }
}

class Device {
  constructor(card, limits) {
    this.card = card;
    this.features = new Set(card.features);
    this.limits = limits;
    this.queue = new Queue(card);
    /** Never: the engine keeps its card alive by itself. */
    this.lost = new Promise(() => {});
    this.onuncapturederror = null;
  }

  createBuffer(desc) {
    return new Buffer(this.card, desc);
  }

  createTexture(desc) {
    return new Texture(this.card, desc);
  }

  createSampler(desc) {
    return { sampler: desc };
  }

  createQuerySet(desc) {
    return desc;
  }

  createShaderModule(desc) {
    return new Module(desc);
  }

  createBindGroupLayout(desc) {
    return desc;
  }

  createPipelineLayout(desc) {
    return desc;
  }

  createBindGroup(desc) {
    return new Group(desc);
  }

  createRenderPipeline(desc) {
    return new Pipeline(desc);
  }

  createComputePipeline(desc) {
    return new Pipeline(desc);
  }

  async createRenderPipelineAsync(desc) {
    return new Pipeline(desc);
  }

  async createComputePipelineAsync(desc) {
    return new Pipeline(desc);
  }

  pushErrorScope() {}

  /** Nothing ever goes wrong on a card that is not there. */
  async popErrorScope() {
    return null;
  }

  addEventListener() {}

  createRenderBundleEncoder(desc) {
    return new BundleEncoder(desc);
  }

  createCommandEncoder() {
    return new CommandEncoder();
  }

  destroy() {}
}

/** An ear that hears nothing. */
const DEAF = {
  ...{ gone() {}, wrote() {}, painted() {}, pasted() {}, submitted() {} },
  finished: async () => {},
  times: (size) => new ArrayBuffer(size),
};

/** The engine tells when it has a card. */
const whatTheCardCanDo = () => new Promise((tell) => on("gpu", () => tell(gpu.features)));

export class Card {
  /**
   * `ear` hears what the game does. Methods it does not have are left out, so a new one can begin with nothing.
   *
   * `features` are what the game is told that every card can do, because Spawn's engine or the ear stands in for it.
   * `limits` are added to those above, and `real` promises what the card that is really there can do.
   */
  constructor(ear, { features = [], limits = {}, real = whatTheCardCanDo() } = {}) {
    this.ear = { ...DEAF, ...ear };
    this.features = features;
    /** The game's `navigator.gpu`. */
    this.gpu = {
      wgslLanguageFeatures: new Set(["immediate_address_space"]),
      getPreferredCanvasFormat: () => "bgra8unorm",
      requestAdapter: async () => {
        const available = await real;
        return {
          features: new Set([...features, ...OPTIONS.filter((name) => available.has(name))]),
          info: { vendor: "spawn", architecture: "", device: "", description: "", subgroupMaxSize: 0 },
          limits: { ...LIMITS, ...limits },
          requestDevice: async () => new Device(this, { ...LIMITS, ...limits }),
        };
      },
    };
  }

  /** What the game's canvas answers when it is asked for its `webgpu` context. */
  context(canvas) {
    const texture = new Texture(this, { label: "canvas", size: canvas, format: "bgra8unorm" });
    return { canvas, configure() {}, unconfigure() {}, getCurrentTexture: () => texture };
  }
}
