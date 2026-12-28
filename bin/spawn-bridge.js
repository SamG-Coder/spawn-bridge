#!/usr/bin/env node
// The command line: `spawn-bridge help` tells what it can do.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { pack } from "../packer/pack.js";
import { readSettings, SETTINGS_FILE } from "../packer/settings.js";
import { THINGS } from "../packer/world.js";
import { feign, fits } from "../testing/card/fits.js";
import { serveCard } from "../testing/card/server.js";
import { play, readScenario } from "../testing/scenario.js";
import { serveStand } from "../testing/stand/server.js";

const HELP = `spawn-bridge: runs web games on Spawn without rewriting them

  spawn-bridge init                 write ${SETTINGS_FILE} for the game in this folder
  spawn-bridge pack                 pack the game into the clone of your Spawn game
  spawn-bridge stand                pack it, and play it here without Spawn
  spawn-bridge try <scenario.js>    pack it, play a scenario in the browser and through the bridge, and compare
  spawn-bridge card [files.js]      draw passes and shaders of Spawn's form on an ordinary page, without Spawn
  spawn-bridge help                 show this

Options
  --game <folder>    where the game and its ${SETTINGS_FILE} are (this folder)
  --out <folder>     pack into this folder, whatever the settings say
  --port <number>    where the stand is to be found (4173)
  --into <folder>    where the pictures of a scenario go (.spawn-bridge/pictures)
  --show             let a scenario be watched
  --check            with card: only look for what Spawn refuses, which needs no graphics card

The guides are in docs/, beginning with docs/getting-started.md.`;

const FIRST_SETTINGS = `// What spawn-bridge has to know about this game. docs/configuration.md explains every setting.
export default {
  name: "My game",
  page: "index.html",
  // A clone of your game's repository on Spawn.
  out: "../my-game-on-spawn",
  // Files and folders beside the page that the game loads while it runs.
  assets: [],
};
`;

/** Where games are packed that are only played here. */
const STAND = path.join(".spawn-bridge", "stand");

const say = (words) => console.log(words);

const COMMANDS = {
  help: () => say(HELP),

  init({ game }) {
    const file = path.join(game, SETTINGS_FILE);
    if (fs.existsSync(file)) throw new Error(`${file} is there already`);
    fs.writeFileSync(file, FIRST_SETTINGS);
    say(`wrote ${file}`);
  },

  async pack(options) {
    const settings = await settingsFor(options);
    report(await pack(settings, say), settings.out);
  },

  async stand(options) {
    const settings = await packHere(options);
    const { address } = await serveStand(settings.out, Number(options.port));
    say(`playing at ${address}`);
    say(`a second player: ${address}?player=Ben`);
    say("press Ctrl+C to stop");
  },

  async try(options, [file]) {
    if (!file) throw new Error("say which scenario to play: spawn-bridge try scenario.js");
    const scenario = await readScenario(file);
    const settings = await packHere(options, scenario);
    const into = path.resolve(options.into ?? path.join(options.game, ".spawn-bridge", "pictures"));
    const { results, troubles } = await play(scenario, settings, { into, isShown: options.show, say });
    for (const { size, name, share, isGood } of results) {
      say(`${isGood ? "same   " : "differs"}  ${size}, ${name}: ${(share * 100).toFixed(2)} %`);
    }
    for (const trouble of troubles) say(`trouble  ${trouble}`);
    say(`pictures are in ${into}`);
    if (troubles.length > 0 || results.some(({ isGood }) => !isGood)) process.exitCode = 1;
  },

  async card({ game, port, check: isCheck }, [file]) {
    const folder = path.resolve(game);
    const name = file && path.relative(folder, path.resolve(file));
    if (name?.startsWith("..")) throw new Error(`${file} lies outside of ${folder}. Say with --game what to serve`);
    if (isCheck && !file) throw new Error("say which files to look at: spawn-bridge card files.js --check");
    if (isCheck) return check(path.resolve(file));
    const { address } = await serveCard(folder, { files: name, port: Number(port) });
    say(`drawing at ${address}`);
    say("press Ctrl+C to stop");
  },
};

/** Imports a module with files of Spawn's form, and looks through them. */
async function check(file) {
  feign();
  const { files } = await import(pathToFileURL(file));
  if (!files) throw new Error(`${file} exports no files`);
  const { wrong, most } = fits(files);
  for (const words of wrong) say(`refused  ${words}`);
  say(`${Object.keys(files).length} files, at most ${most.count} storage buffers (${most.label})`);
  if (wrong.length > 0) process.exitCode = 1;
}

async function settingsFor({ game, out }) {
  const settings = await readSettings(game);
  return out ? { ...settings, out: path.resolve(out) } : settings;
}

/** Packs a game to be played on this computer, where nothing has to go to Spawn's store. */
async function packHere(options, { query } = {}) {
  const settings = await settingsFor({ game: options.game, out: options.out ?? path.join(options.game, STAND) });
  // The stand knows the things of the bridge by their usual names, and keeps nothing for anybody.
  const here = { ...settings, things: THINGS, store: "folder", query: query ?? settings.query };
  // Nobody else reads this folder, so there is no reason to say that its files are large.
  await pack(here);
  return here;
}

function report({ scripts, files, bytes }, out) {
  say(`packed ${scripts} scripts and ${files} files (${Math.ceil(bytes / 1024)} KiB) into ${out}`);
  say("try it there with `spawn preview`, and `git push` it when it is right");
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    game: { type: "string", default: "." },
    out: { type: "string" },
    port: { type: "string", default: "4173" },
    into: { type: "string" },
    show: { type: "boolean", default: false },
    check: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});
const [command = "help", ...others] = values.help ? ["help"] : positionals;

try {
  if (!Object.hasOwn(COMMANDS, command)) throw new Error(`there is no command "${command}". Try spawn-bridge help`);
  await COMMANDS[command](values, others);
} catch (error) {
  console.error(`spawn-bridge: ${error.message}`);
  process.exitCode = 1;
}
