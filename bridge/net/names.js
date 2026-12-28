// What other players call themselves, as one line of plain text. They choose their names, so anything may be in them:
// line ends, letters that nobody sees, and signs that turn around whatever a game writes behind the name.

/** The most letters of a name. */
const MOST = 40;

/** Everything without a shape, except the two signs that some writings and many emoji need between their letters. */
const UNSEEN = /[^\P{C}\u200c\u200d]+/gu;

/** The name as it can be shown, or "" if nothing of it can. */
export function plainName(name) {
  if (typeof name !== "string") return "";
  // However long it is, nobody needs more than its beginning.
  const line = name.slice(0, 10 * MOST).replace(/\s+/gu, " ").replace(UNSEEN, "").normalize("NFC");
  const letters = [...line.trim()].slice(0, MOST).join("").trim();
  return /[^\s\u200c\u200d]/u.test(letters) ? letters : "";
}
