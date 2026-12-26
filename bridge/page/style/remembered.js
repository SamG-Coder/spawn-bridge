// Styles say the same few things again and again. What a text means is worked out once and then remembered.

/** So many results are kept at a time. What moves says something new in every frame and never the same again. */
const MOST = 1000;

/** The function `work`, but one that remembers what it has said about a text. */
export function remembering(work) {
  const known = new Map();
  return (text) => {
    let result = known.get(text);
    if (result !== undefined) return result;
    result = work(text);
    known.set(text, result);
    if (known.size > MOST) known.delete(known.keys().next().value);
    return result;
  };
}
