/**
 * What has to be said in other words so that Spawn's boxes show the same as a browser. It comes after the game's own
 * styles. A game adds its own words in a style sheet that the packer is told about (`styles` in the settings).
 */
export const amendments = `
/* Boxes know no tables. */
table, tbody, thead, tfoot { display: block; }
tr { display: flex; }
td, th { flex: 1; }
`;
