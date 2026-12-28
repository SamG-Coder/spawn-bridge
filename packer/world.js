// The files that belong to Spawn: what is in a room, what a player owns, and where to begin.

const HEAD = "Written by the packer of spawn-bridge. Do not edit";

/** What the names of the bridge's things begin with, unless a game says something else. */
export const THINGS = "bridge/things/";

/** Renderers that a game may ask for in its settings: folders of the bridge, and names in `window.host`. */
export const RENDERERS = ["three", "traced"];

/** The script that Spawn runs first. */
export function bootScript({ entries, players, options, shop, notFor, ...settings }) {
  const renderer = RENDERERS.find((name) => settings[name]);
  const load = (name) => `    await (await late(() => import(${JSON.stringify(`./game/${name}`)}))).ready;\n`;
  const run = entries.map(load).join("");
  return [
    `// ${HEAD}.`,
    'import { late } from "./bridge/files/late.js";',
    'import { start } from "./bridge/start.js";',
    'import * as content from "./bridge/content.js";',
    ...(renderer ? [`import { isBusy, ${renderer} } from "./bridge/${renderer}/index.js";`] : []),
    ...(options ? [`import options from ${JSON.stringify(`./${options}`)};`] : []),
    "",
    "// How many people fit into one room. Spawn reads this line before anything runs, so it has to be a plain number.",
    `room.maxPlayers = ${players};`,
    "",
    "start({",
    "  content,",
    ...(renderer ? ["  isBusy,", `  ${renderer},`] : []),
    ...(Object.keys(notFor).length > 0 ? [`  notFor: ${JSON.stringify(notFor)},`] : []),
    ...(Object.keys(shop).length > 0 ? [`  goods: ${JSON.stringify(shop)},`] : []),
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

/** Files with shaders, textures and passes that the engine has to know of before anything uses them. */
const THREE = ["pictures", "look", "light", "tone", "shade", "scene"].map((name) => `bridge/three/${name}`);

/** The tools of a room. */
export function worldFile(things, hasBoards, hasThree) {
  const tools = [...(hasThree ? THREE : []), "boot", ...(hasBoards ? [`${things}ranks`] : [])];
  return `# ${HEAD}.\ntools: [${tools.join(", ")}]\n`;
}

/** The sizes of pictures in `bridge/three/settings.js`. */
export const threeScript = ({ texture = 512, shadow = 2048 }) =>
  `// What the game's settings say about Three.js. ${HEAD}.\n` +
  `/** Texels along each side of every picture. */\nexport const size = ${texture};\n\n` +
  `/** The same for the picture of the shadows. */\nexport const shadow = ${shadow};\n`;

/** What a player owns that nobody else receives. */
export const ownBlock = (things) => `own:\n  per: player\n  private: true\n  ${things}own: {}\n`;

/** What a player owns. */
export function playerFile(things, hasBoards) {
  const boards = `  ${things}result: { done: true }\n  ${things}top: { done: true }\n`;
  return (
    `# ${HEAD}.\n` +
    "# Whoever plays, as everybody in the room sees them: their hands, and what they show to the others.\n" +
    `you:\n  per: player\n  ${things}keys: {}\n  ${things}save: {}\n  ${things}room: { who: 0 }\n` +
    (hasBoards ? boards : "") +
    `\n# What is kept for them between visits. Nobody else receives it.\n${ownBlock(things)}`
  );
}

/** What the game is called, which leaderboards it has and what it sells. The author goes on with this one. */
export function configFile({ name, description, boards, shop }) {
  const lines = [
    `name: ${JSON.stringify(name)}`,
    ...(description ? [`description: ${JSON.stringify(description)}`] : []),
    "engine:",
    "  core: 2",
  ];
  return `${[...lines, ...boardLines(boards), ...shopLines(shop)].join("\n")}\n`;
}

/** The leaderboards, as `world.config.yaml` wants them. */
export function boardLines(boards) {
  const lines = Object.entries(boards).map(
    ([key, { name = key, direction = "desc" }]) =>
      `  ${key}: { name: ${JSON.stringify(name)}, direction: ${direction} }`,
  );
  return lines.length > 0 ? ["leaderboards:", ...lines] : [];
}

/** The things for sale, as `world.config.yaml` wants them. That is where Spawn finds the price. */
export function shopLines(shop) {
  const lines = Object.entries(shop).map(([id, { name, price, once = true }]) => {
    return `  ${id}: { name: ${JSON.stringify(name)}, price: ${price}${once ? ", once: true" : ""} }`;
  });
  return lines.length > 0 ? ["sell:", ...lines] : [];
}

/** The things whose names and prices a `world.config.yaml` does not have, written like those of `shopLines()`. */
export function unsold(shop, config) {
  const isThere = ([id, { price }]) => new RegExp(`^ +${id}:.*\\bprice: *${price}\\b`, "m").test(config);
  return Object.fromEntries(Object.entries(shop).filter((thing) => !isThere(thing)));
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
