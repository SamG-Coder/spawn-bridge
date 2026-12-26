// The sound. Everything is made here out of noise and pure tones, so there is no file to load.

let context = null;
let loudness = null;
let noise = null;
let leaves = null;

export const sound = {
  isOn: true,

  /** Browsers allow sound only after a press, so this has to be called while one is being handled. */
  wake() {
    if (!context) begin();
    context.resume();
    this.turn(this.isOn);
  },

  turn(isOn) {
    this.isOn = isOn;
    loudness?.gain.setTargetAtTime(isOn ? 0.55 : 0, context.currentTime, 0.05);
  },

  /** The wind in the leaves, all the time. `strength` is from 0 to 1. */
  wind(strength) {
    leaves?.gain.setTargetAtTime(0.02 + 0.075 * strength, context.currentTime, 0.4);
  },

  /** The bow creaks while it is drawn. */
  creak(drawn) {
    burst({ from: 220 + 190 * drawn, sharp: 9, long: 0.05, strength: 0.09 });
  },

  loose() {
    tone({ from: 168, to: 92, long: 0.28, strength: 0.5, type: "triangle" });
    burst({ from: 1900, to: 500, sharp: 0.9, long: 0.24, strength: 0.42 });
  },

  step() {
    burst({ from: 900, to: 260, sharp: 0.8, long: 0.13, strength: 0.13 });
    burst({ from: 2600, sharp: 1.4, long: 0.09, strength: 0.05, after: 0.05 });
  },

  /** What an arrow sounds like when it arrives. `away` is how far that is, because sound takes its time. */
  hit(kind, away) {
    const [after, near] = [away / 343, 1 / (1 + away / 38)];
    if (kind === "bell") {
      // The tones of a church bell are not multiples of each other, which is why it sounds like one.
      for (const [part, long, strength] of [
        [0.5, 5, 0.3],
        [1, 4.2, 0.34],
        [1.19, 3, 0.2],
        [1.5, 2.4, 0.16],
        [2, 2, 0.2],
        [2.74, 1.1, 0.1],
      ]) {
        tone({ from: 523 * part, long, strength: strength * near * 1.7, after });
      }
    } else if (kind === "shield") {
      for (const part of [1, 1.7, 2.6]) tone({ from: 410 * part, long: 0.35 / part, strength: 0.2 * near, after });
      burst({ from: 1400, to: 400, sharp: 1, long: 0.14, strength: 0.7 * near, after });
    } else if (kind === "wood" || kind === "boar") {
      tone({ from: 230, to: 120, long: 0.13, strength: 0.6 * near, type: "triangle", after });
      burst({ from: 1100, to: 300, sharp: 1.2, long: 0.09, strength: 0.6 * near, after });
    } else {
      const isGround = kind === "ground";
      tone({ from: isGround ? 90 : 130, to: 55, long: 0.16, strength: 0.6 * near, after });
      burst({ from: 700, to: 200, sharp: 0.7, long: 0.15, strength: (isGround ? 0.35 : 0.6) * near, after });
    }
  },

  /** A hit is worth something. The better it is, the higher it goes. */
  praise(ring) {
    const notes = ring === 10 ? [392, 494, 587, 784] : ring >= 6 ? [392, 494, 587] : [392, 494];
    notes.forEach((from, index) =>
      tone({ from, long: 0.7, strength: 0.13, type: "triangle", after: 0.12 + index * 0.09 }),
    );
  },
};

function begin() {
  context = new AudioContext();
  loudness = context.createGain();
  loudness.connect(context.destination);
  noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = context.createBiquadFilter();
  Object.assign(filter, { type: "bandpass" });
  filter.frequency.value = 780;
  filter.Q.value = 0.45;
  leaves = context.createGain();
  leaves.gain.value = 0;
  source.connect(filter).connect(leaves).connect(loudness);
  source.start();
}

/** A gain that is there at once and fades away. */
function fading(strength, start, long) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(strength, 0.0002), start + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
  gain.connect(loudness);
  return gain;
}

function tone({ from, to = from, long, strength, type = "sine", after = 0 }) {
  if (!context || !sound.isOn) return;
  const start = context.currentTime + after;
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + long);
  oscillator.connect(fading(strength, start, long));
  oscillator.start(start);
  oscillator.stop(start + long);
}

function burst({ from, to = from, sharp, long, strength, after = 0 }) {
  if (!context || !sound.isOn) return;
  const start = context.currentTime + after;
  const source = context.createBufferSource();
  source.buffer = noise;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = sharp;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + long);
  source.connect(filter).connect(fading(strength, start, long));
  source.start(start, Math.random());
  source.stop(start + long);
}
