// `@media` and `@container`: rules that only count while the display or the stage has a certain size.

import { compile, quantity } from "./values.js";

/** Filled in by whoever has to look at the conditions again when the answer to a question has changed. */
export const answers = { changed() {} };

/** What the browser around Spawn has been asked, with its answers. */
const asked = new Map();

/**
 * Whether one of the conditions in a list holds. `box` is the size the condition is about in pixels, and `measure`
 * knows what the units in it come to.
 */
export function holds(conditions, box, measure) {
  return conditions.split(/\s*,\s*|\s+or\s+/).some((condition) => {
    const tests = condition.match(/\([^()]*\)/g) ?? [];
    return tests.every((test) => isTrue(test.slice(1, -1), box, measure));
  });
}

function isTrue(test, box, measure) {
  const [feature, wanted] = test.split(/\s*:\s*/);
  const [, bound, name] = /^(min-|max-)?(.*)$/.exec(feature);
  if (name === "aspect-ratio") {
    const [across, down] = wanted.split("/");
    return compares(bound, box.width / box.height, across / down);
  }
  if (name in box) return compares(bound, box[name], quantity(compile(wanted)[0], measure).px);
  return answerTo(`(${test})`);
}

/**
 * What the player prefers and what the display can do is for the browser around Spawn to say. Its answer takes a
 * moment, and until then it is no. Players can also change their mind while they play.
 */
function answerTo(question) {
  if (!asked.has(question)) {
    const answer = matchMedia(question);
    answer.addEventListener("change", () => answers.changed());
    asked.set(question, answer);
  }
  return asked.get(question).matches;
}

function compares(bound, value, limit) {
  return bound === "min-" ? value >= limit : value <= limit;
}
