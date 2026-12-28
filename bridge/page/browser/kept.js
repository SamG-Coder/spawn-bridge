// Where Spawn keeps what a player has saved, and how it gets there.
//
// Everybody in a room receives what lies on a player's thing, unless that thing is for its owner alone. So a save has a
// thing of its own. An older bridge laid it on the common one, from where it moves at two starts of the game. A page
// cannot know whether something has reached Spawn before it comes back from there. So at the first start the save is
// copied, and only when a later start finds the copy does it leave the common thing. At no moment is it on neither.
//
// What the text on the common thing says:
//
// - nothing: nobody has played here before, or Spawn has not sent the other thing yet
// - a save: it has not moved yet
// - a save with a line end behind it: there is a copy, which has not come back from Spawn yet
// - "null": the save is on the other thing. A bridge that knows of no other thing reads it as an empty save.

const SAVE = "bridge/things/save";
const OWN = "bridge/things/own";

const COPIED = "\n";
const GONE = "null";

/** Bytes that are moved at most. Until the second start there are two of them, and Spawn keeps 4 MB for a player. */
const MOST = 1_000_000;

export const textOf = (data) => new TextDecoder().decode(Uint8Array.from(data ?? []));
export const bytesOf = (text) => new TextEncoder().encode(text);

/** Whether a save has to be on the player's own thing, so that nobody may begin without that. */
export function isOwn(common) {
  const text = textOf(common[SAVE].data);
  return text === GONE || text.endsWith(COPIED);
}

/**
 * Goes a step on the way of the save, and returns what it lies on from now on: the `data` there is its text in bytes.
 * `own` is null for players to whom Spawn gives no such thing. For them everything stays as it was.
 */
export function placeOf(common, own) {
  const shown = common[SAVE];
  if (!own) return shown;
  const kept = own[OWN];
  const text = textOf(shown.data);
  if (kept.data.length > 0 || text === "" || text === GONE) {
    if (text !== GONE) shown.data = bytesOf(GONE);
    return kept;
  }
  if (shown.data.length > MOST) return shown;
  kept.data = Uint8Array.from(shown.data);
  if (!text.endsWith(COPIED)) shown.data = bytesOf(text + COPIED);
  return kept;
}

/** Whether something is saved on a player's own thing. */
export const holds = (own) => own?.[OWN].data.length > 0;
