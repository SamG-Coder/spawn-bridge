// The best results of a board.
export const schema = { board: "text", rows: "text", done: "bool", error: "text" };
export const job = {
  sql: `
    SELECT rank() OVER (ORDER BY value DESC) AS place, name, value, player = {me} AS mine
    FROM results WHERE board = {board} ORDER BY value DESC LIMIT 50
  `,
};
