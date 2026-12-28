// Takes out of a WebAssembly file what only helps those who look for mistakes in it: names of functions and files,
// notes of the tools that made it, and tables for debuggers. What runs stays as it is, byte by byte.

/** What every such file begins with, and the version behind it. */
const MAGIC = Buffer.from("\0asm");
const HEAD = 8;
/** Sections with this number are notes, which have a name. All others are the program. */
const NOTE = 0;
/** Notes that nothing needs. Others mean something to browsers or to loaders, such as `dylink.0`, and stay. */
const NEEDLESS = /^(name|producers|target_features|sourceMappingURL|external_debug_info|build_id|\.debug_.*)$/;

/** A number the way such files write lengths, seven bits in each byte. Returns it and where it ends. */
function lengthAt(bytes, at) {
  for (let [value, factor] = [0, 1]; ; factor *= 128) {
    if (at >= bytes.length || factor > 2 ** 28) throw new Error("this WebAssembly file is not complete");
    const byte = bytes[at];
    value += (byte & 127) * factor;
    at += 1;
    if (byte < 128) return [value, at];
  }
}

export const isWasm = (bytes) => bytes.length >= HEAD && MAGIC.equals(bytes.subarray(0, MAGIC.length));

/** Returns the same program without its notes. */
export function bare(bytes) {
  const kept = [bytes.subarray(0, HEAD)];
  for (let at = HEAD; at < bytes.length; ) {
    const [length, from] = lengthAt(bytes, at + 1);
    const end = from + length;
    if (end > bytes.length) throw new Error("this WebAssembly file is not complete");
    if (bytes[at] !== NOTE || !NEEDLESS.test(nameAt(bytes, from))) kept.push(bytes.subarray(at, end));
    at = end;
  }
  return Buffer.concat(kept);
}

function nameAt(bytes, at) {
  const [length, from] = lengthAt(bytes, at);
  return bytes.subarray(from, from + length).toString("utf8");
}
