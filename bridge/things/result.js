// A result for the game's own table, which the game can read.
export const schema = { board: "text", name: "text", value: "u32", done: "bool", error: "text" };
export const job = {
  sql: `
    INSERT INTO results (board, player, name, value) VALUES ({board}, {me}, {name}, {value})
    ON CONFLICT (board, player) DO UPDATE SET name = excluded.name, value = max(value, excluded.value)
  `,
};
