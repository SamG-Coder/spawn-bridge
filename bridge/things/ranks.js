// Hands results in to Spawn's leaderboards. That is a rule of the room, because nobody may do it for themselves: they
// leave a mark, and the room takes it away again.

export function step() {
  for (const mark of having("bridge/things/mark")) {
    const { board, value } = mark["bridge/things/mark"];
    // Spawn reads every word before it passes it on.
    if (!board) continue;
    spawn({ "bridge/things/score": { board, value }, player: mark.player });
    destroy(mark);
  }
  for (const score of having("bridge/things/score")) if (score["bridge/things/score"].done) destroy(score);
}
