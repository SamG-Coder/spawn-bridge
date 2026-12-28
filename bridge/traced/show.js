// From light to what the display holds: as much of it as the eyes let in, the curve of a film, and a smaller picture
// enlarged. Text and buttons lie above this.

export const vertexCount = 3;
export const pointerEvents = "none";
export const pipeline = { depthCompare: "always", depthWriteEnabled: false, blend: false };
export const passes = [{ label: "traced show", shader: "overlay", target: "display" }];

export const shader = `
var<storage, read> tracedEyes: TracedEyes;
struct VertexOutput { @builtin(position) to: vec4f, uv: vec2f }

// A triangle that covers the display.
fn vertex(v: VertexInput) -> VertexOutput {
  let uv = vec2f(vec2u(v.vertexIndex << 1u, v.vertexIndex) & vec2u(2u));
  return VertexOutput(vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 1.0, 1.0), uv);
}

// The curve of film as Narkowicz has fitted it, which keeps what is bright from ending in plain white.
fn tracedFilm(light: vec3f) -> vec3f {
  let x = 0.6 * light;
  return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}
// The light at a place of the display. A smaller picture is made larger along smooth curves, which keep edges sharp.
fn tracedLightAt(uv: vec2f) -> vec3f {
  if (all(tracedView.size == camera.display)) {
    return textureLoad(tracedStill, vec2u(clamp(uv * tracedView.size, vec2f(0.0), tracedView.size - 1.0)), 0).rgb;
  }
  return tracedRemembered(uv).rgb;
}
// The colour as the display holds it.
fn tracedShown(uv: vec2f) -> vec3f {
  let c = tracedFilm(tracedLightAt(uv) * tracedEyes.much);
  let held = select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
  // Less than a step of the display, so that skies and walls have no bands.
  return held + (tracedDice(vec2u(uv * camera.display), 11u).x - 0.5) / 255.0;
}
fn tracedMeant(c: vec3f) -> vec3f {
  return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045));
}

// The engine knows both of these by name, and takes the one that suits the display.
fn overlayEncoded(c: VertexOutput) -> vec4f { return vec4f(tracedShown(c.uv), 1.0); }
fn overlay(c: VertexOutput) -> vec4f { return vec4f(tracedMeant(tracedShown(c.uv)), 1.0); }
`;
