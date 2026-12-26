// What everybody in a room sees of a player. It lies on the player's own thing, and `../net/room.js` knows what it
// means.
export const schema = { who: "u32", since: "time", name: "text", shown: "u32[]" };
