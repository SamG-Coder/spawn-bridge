// The browser's `AudioContext`, as games expect it.
//
// A game may cut short sounds out of longer recordings, a frame after they have been decoded. Spawn has put the samples
// away by then: whoever reads them gets silence, and the sounds would be missing for good. So the samples of a new
// recording are held here until the game has had time to read them.

import { createScriptProcessor } from "./processor.js";

/** For how many of the game's frames they are held. It reads them in the first, the others are to be safe. */
const FRAMES = 30;

/** Recordings whose samples are held, and for how many more frames. */
const held = new Map();

/** Makes the browser's own context, whose recordings can be read as soon as they are decoded. */
export function AudioContext(options) {
  const context = new globalThis.AudioContext(options);
  const decode = context.decodeAudioData;
  context.decodeAudioData = async (file) => {
    const recording = await decode.call(context, file);
    holdSamples(recording);
    return recording;
  };
  context.createScriptProcessor = (...details) => createScriptProcessor(context, ...details);
  return context;
}

function holdSamples(recording) {
  // The second detail is Spawn's own: the samples are only read. It would take the recording for changed otherwise,
  // and send all of it back to where it is played.
  const read = (_, channel) => recording.getChannelData(channel, true);
  const channels = Array.from({ length: recording.numberOfChannels }, read);
  recording.copyFromChannel = (target, channel, start = 0) => {
    target.set(channels[channel].subarray(start, start + target.length));
  };
  held.set(recording, FRAMES);
}

/** The game has had a frame. Lets go of the samples it must have read by now: those of a long piece take much room. */
export function releaseSamples() {
  for (const [recording, frames] of held) {
    if (frames > 0) {
      held.set(recording, frames - 1);
    } else {
      delete recording.copyFromChannel;
      held.delete(recording);
    }
  }
}
