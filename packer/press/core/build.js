// Builds the part of the press that is WebAssembly, for whoever has changed its sources:
// node packer/press/core/build.js
//
// It needs Rust with the target wasm32-unknown-unknown, and nothing from elsewhere. What comes out is written into
// `bridge/files/press/core.js`, in letters, so that Node.js, browsers and Spawn all load it the same way.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bare } from "../../bare.js";
import { ownerOf, Search, sentence } from "../../traces.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE = path.join(HERE, "../../../bridge/files/press/core.js");
const TARGET = "wasm32-unknown-unknown";
/** Four programs at most, because others may use this computer as well. */
const AT_ONCE = "4";

/** Compilers write the paths of sources into messages of failures. These are the folders that they may be in. */
const home = (name, folder) => process.env[name] ?? path.join(os.homedir(), folder);
const folders = { src: HERE, cargo: home("CARGO_HOME", ".cargo"), rustup: home("RUSTUP_HOME", ".rustup") };
const flags = Object.entries(folders).map(([name, folder]) => `--remap-path-prefix=${folder}=${name}`);
// Flags are divided by this sign, because folders may have spaces in their names.
const env = { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join("\x1f") };
const target = process.env.CARGO_TARGET_DIR ?? path.join(HERE, "target");

const words = ["build", "--release", "--offline", "--jobs", AT_ONCE, "--target", TARGET, "--target-dir", target];
execFileSync("cargo", words, { cwd: HERE, env, stdio: "inherit" });

const wasm = bare(fs.readFileSync(path.join(target, TARGET, "release", "press_core.wasm")));
const traces = new Search(ownerOf(HERE)).file("press_core.wasm", wasm);
if (traces.length > 0) throw new Error(`it tells of this computer:\n${traces.map(sentence).join("\n")}`);

const lines = wasm.toString("base64").replace(/.{1,110}/g, "$&\\\n");
fs.writeFileSync(CORE, `// The core of the press as WebAssembly, written by packer/press/core/build.js. Do not edit.

export const core = "\\\n${lines}";
`);
console.log(`${wasm.length} bytes of WebAssembly, without traces of this computer`);
