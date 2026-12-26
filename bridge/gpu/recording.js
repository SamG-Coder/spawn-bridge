// What the game asks its graphics card to do, written down.

import { copied } from "./resources.js";

// What the lists consist of. `docs/webgpu.md` has a table of the fields of each step.

/** Remembers what is bound. Drawing takes a picture of it. */
class Bound {
  pipeline = null;
  groups = [];
  immediates = null;

  setPipeline(pipeline) {
    this.pipeline = pipeline;
  }

  setBindGroup(index, group) {
    this.groups[index] = group;
  }

  setImmediates(_offset, memory, start, length) {
    this.immediates = copied(memory, start, length);
  }

  picture() {
    return { pipeline: this.pipeline, groups: [...this.groups], immediates: this.immediates };
  }
}

/** Draws, in a pass or in a bundle. */
class Draws extends Bound {
  draws = [];
  vertices = [];
  indices = null;

  setVertexBuffer(slot, buffer, offset = 0) {
    this.vertices[slot] = { buffer, offset };
  }

  setIndexBuffer(buffer, format, offset = 0) {
    this.indices = { buffer, format, offset };
  }

  note(kind, numbers) {
    this.draws.push({ kind, ...this.picture(), vertices: [...this.vertices], indices: this.indices, ...numbers });
  }

  draw(count, copies = 1, first = 0, firstCopy = 0) {
    this.note("draw", { count, copies, first, firstCopy });
  }

  drawIndexed(count, copies = 1, first = 0, base = 0, firstCopy = 0) {
    this.note("indexed", { count, copies, first, base, firstCopy });
  }

  drawIndirect(buffer, offset) {
    this.note("draw indirect", { arguments: buffer, offset });
  }

  drawIndexedIndirect(buffer, offset) {
    this.note("indirect", { arguments: buffer, offset });
  }
}

export class BundleEncoder extends Draws {
  constructor({ label }) {
    super();
    this.label = label;
  }

  finish() {
    return { label: this.label, draws: this.draws };
  }
}

class RenderPass extends Draws {
  constructor(desc) {
    super();
    this.kind = "render";
    this.label = desc.label;
    this.desc = desc;
    this.size = null;
  }

  setViewport(x, y, width, height) {
    this.place = [x, y];
    this.size = [width, height];
  }

  setScissorRect(x, y, width, height) {
    this.scissor = [x, y, width, height];
  }

  executeBundles(bundles) {
    for (const bundle of bundles) this.draws.push({ kind: "bundle", bundle });
  }

  end() {}
}

class ComputePass extends Bound {
  constructor(desc) {
    super();
    this.kind = "compute";
    this.label = desc?.label;
    this.dispatches = [];
  }

  dispatchWorkgroups(x, y = 1, z = 1) {
    this.dispatches.push({ ...this.picture(), groups3: [x, y, z] });
  }

  end() {}
}

export class CommandEncoder {
  steps = [];

  begin(pass) {
    this.steps.push(pass);
    return pass;
  }

  beginRenderPass(desc) {
    return this.begin(new RenderPass(desc));
  }

  beginComputePass(desc) {
    return this.begin(new ComputePass(desc));
  }

  /** Nobody measures here. The game reads what `Buffer.getMappedRange` says. */
  resolveQuerySet() {}

  clearBuffer(buffer, offset = 0, size = buffer.size - offset) {
    this.steps.push({ kind: "clear buffer", buffer, offset, size });
  }

  copyBufferToBuffer(from, start, to, offset, size) {
    this.steps.push({ kind: "copy buffer", from, start, to, offset, size });
  }

  copyBufferToTexture(from, to, size) {
    this.steps.push({ kind: "fill texture", from, to, size });
  }

  copyTextureToTexture(from, to, size) {
    this.steps.push({ kind: "copy texture", from, to, size });
  }

  finish() {
    return this.steps;
  }
}
