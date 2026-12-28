// Hums a tone that it works out sample by sample, and looks at what is heard of it.

const [TONE, LONG] = [440, 32_768];

document.querySelector("#hum").onclick = () => {
  const context = new AudioContext();
  const step = (2 * Math.PI * TONE) / context.sampleRate;
  const node = context.createScriptProcessor(512, 0, 1);
  let count = 0;
  node.onaudioprocess = ({ outputBuffer }) => {
    const samples = outputBuffer.getChannelData(0);
    for (let at = 0; at < samples.length; at += 1) samples[at] = 0.5 * Math.sin(step * (count += 1));
  };
  const ear = context.createAnalyser();
  ear.fftSize = LONG;
  node.connect(ear);
  ear.connect(context.destination);
  /**
   * Three samples of an even tone in a row always have the same relation. Returns by how much any of the last ones is
   * off, and how loud the tone is.
   */
  window.listen = () => {
    const heard = new Float32Array(LONG);
    ear.getFloatTimeDomainData(heard);
    let [off, loud] = [0, 0];
    for (let at = 2; at < LONG; at += 1) {
      off = Math.max(off, Math.abs(heard[at] + heard[at - 2] - 2 * Math.cos(step) * heard[at - 1]));
      loud = Math.max(loud, Math.abs(heard[at]));
    }
    return { off, loud };
  };
};
