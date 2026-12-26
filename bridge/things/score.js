// A result for one of Spawn's leaderboards, which keep everybody's best. Only the room itself may write it.
export const server = true;
export const schema = { board: "text", value: "u32", done: "bool", error: "text" };
export const job = { score: true };
