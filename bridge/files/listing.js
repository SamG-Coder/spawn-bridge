// Where the game's files are. The packer writes this file anew for every game.

/** For each file its pieces: the address, the bytes there, and the bytes when unpacked. */
export const listing = {};

/** How to load the pieces that lie in the game's own folder, by their addresses. */
export const folder = {};
