// What the game keeps between visits, on the thing of whoever plays. These are the bytes of a text: Spawn checks every
// text before another device may read it, and until then the game would believe that somebody has never played.
export const schema = { data: "u8[]" };
