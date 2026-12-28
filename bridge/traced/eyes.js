// How bright the picture is, and how far eyes would open for it. They take their time, more for the dark.

export const buffers = { tracedEyes: () => 16 };

export const passes = [{ label: "traced eyes", shader: "tracedOpens", count: 1 }];

export const shader = `
// How much light becomes of the light in the scene, and when it was last found out.
struct TracedEyes { much: f32, number: u32 }
var<storage, read_write> tracedEyes: TracedEyes;

@compute @workgroup_size(1) fn tracedOpens() {
  if (tracedEyes.number == tracedView.number) { return; }
  tracedEyes.number = tracedView.number;
  if (tracedView.exposure > 0.0) {
    tracedEyes.much = tracedView.exposure;
    return;
  }
  var sum = 0.0;
  var all = 0.0;
  for (var y = 0u; y < 24u; y++) {
    for (var x = 0u; x < 40u; x++) {
      let uv = (vec2f(vec2u(x, y)) + 0.5) / vec2f(40.0, 24.0);
      let light = tracedLuma(textureLoad(tracedStill, vec2u(uv * tracedView.size), 0).rgb);
      // The middle counts more.
      let off = uv - 0.5;
      let much = exp(-4.0 * dot(off, off));
      sum += much * log2(max(light, 1e-5));
      all += much;
    }
  }
  let wanted = 0.18 / exp2(sum / all);
  // The dark stays a little darker, and what is bright a little brighter.
  let aim = pow(wanted, 0.85);
  let quick = select(1.2, 3.0, aim < tracedEyes.much);
  let share = select(1.0 - exp(-quick * tracedView.dt), 1.0, tracedView.fresh != 0u || tracedEyes.much <= 0.0);
  tracedEyes.much = mix(max(tracedEyes.much, 1e-6), aim, share);
}
`;
