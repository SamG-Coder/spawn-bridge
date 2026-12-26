export default {
  name: "Clothyard",
  description: "Draw a longbow in an October wood. Six marks, eighteen arrows, real flight and real wind.",
  page: "index.html",
  assets: ["forest"],
  out: "../../../clothyard-on-spawn",
  // Three.js draws with Spawn's engine.
  // Its shadow picture is made before the game can say how large.
  three: { shadow: 3072 },
  // The wind and the haze, in the language of that engine.
  overrides: "spawn",
  store: "store",
  players: 8,
  boards: { points: { name: "Best round" } },
};
