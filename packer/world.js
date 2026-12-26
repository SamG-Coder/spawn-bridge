// The files that belong to Spawn: what is in a room, what a player owns, and where to begin.

const HEAD = "Written by the packer of spawn-bridge. Do not edit";

/** The script that Spawn runs first. */
export function bootScript({ entries, players, options }) {
  const run = entries.map((name) => `    await (await import(${JSON.stringify(`./game/${name}`)})).ready;\n`).join("");
  return [
    `// ${HEAD}.`,
    'import { start } from "./bridge/start.js";',
    'import * as content from "./bridge/content.js";',
    ...(options ? [`import options from ${JSON.stringify(`./${options}`)};`] : []),
    "",
    "// How many people fit into one room. Spawn reads this line before anything runs, so it has to be a plain number.",
    `room.maxPlayers = ${players};`,
    "",
    "start({",
    "  content,",
    ...(options ? ["  ...options,"] : []),
    "  async run() {",
    `${run}  },`,
    "});",
    "",
  ].join("\n");
}

/** What the page consists of, as a module. Spawn takes some exports, such as `attributes`, for its own. */
export function contentScript({ body, styles, outermost, query }) {
  const say = (name, value) => `export const ${name} = ${JSON.stringify(value)};\n`;
  const lines = Object.entries({ styles, outermost, body, query }).map(([name, value]) => say(name, value));
  return `// ${HEAD}.\n${lines.join("")}`;
}

export function versionScript(version) {
  return (
    `// Another one whenever anything else in this folder changes. ${HEAD}.\n` +
    `export const version = ${JSON.stringify(version)};\n`
  );
}

/** The tools of a room. */
export const worldFile = (hasBoards) => `# ${HEAD}.\ntools: [boot${hasBoards ? ", bridge/things/ranks" : ""}]\n`;

/** What a player owns. */
export function playerFile(hasBoards) {
  const boards = "  bridge/things/result: { done: true }\n  bridge/things/top: { done: true }\n";
  return (
    `# ${HEAD}.\n` +
    "# Whoever plays: their hands, what is kept for them between visits, and what they show to the others.\n" +
    "you:\n  per: player\n  bridge/things/keys: {}\n  bridge/things/save: {}\n  bridge/things/room: { who: 0 }\n" +
    (hasBoards ? boards : "")
  );
}

/** What the game is called, and which leaderboards it has. The author goes on with this one. */
export function configFile({ name, description, boards }) {
  const lines = [
    `name: ${JSON.stringify(name)}`,
    ...(description ? [`description: ${JSON.stringify(description)}`] : []),
    "engine:",
    "  core: 2",
  ];
  const all = Object.entries(boards);
  if (all.length > 0) lines.push("leaderboards:");
  for (const [key, { name: title = key, direction = "desc" }] of all) {
    lines.push(`  ${key}: { name: ${JSON.stringify(title)}, direction: ${direction} }`);
  }
  return `${lines.join("\n")}\n`;
}

export const DATABASE = `-- The best result of each player on each board.
CREATE TABLE results (
  board TEXT NOT NULL,
  player TEXT NOT NULL,
  name TEXT NOT NULL,
  value INTEGER NOT NULL,
  PRIMARY KEY (board, player)
);
CREATE INDEX results_by_value ON results (board, value DESC);
`;
