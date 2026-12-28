// Does the works of works.js beside the page. helpers.js starts it and asks.

import { worksWith } from "./works.js";

const works = worksWith();

onmessage = async ({ data: { what, of } }) => {
  try {
    const [result, memory] = await works[what](of);
    postMessage({ result }, memory);
  } catch (error) {
    postMessage({ failed: String(error?.message ?? error) });
  }
};
