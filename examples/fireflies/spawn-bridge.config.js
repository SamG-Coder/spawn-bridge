export default {
  name: "Fireflies",
  description: "Catch fireflies with friends before the lantern goes out",
  page: "index.html",
  out: "../../../fireflies-on-spawn",
  assets: ["game/rules.json"],
  players: 8,
  boards: { caught: { name: "Fireflies caught" } },
};
