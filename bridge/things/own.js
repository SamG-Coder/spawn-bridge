// What the game keeps between visits, on a thing that Spawn sends to nobody but its owner: `../page/browser/kept.js`.
// These are the bytes of a text: Spawn checks every text first, and until then the game would believe that somebody
// has never played.
export const schema = { data: "u8[]" };
