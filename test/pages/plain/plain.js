// A page with little on it, which can stop on its own accord.

const at = (id) => document.getElementById(id);

at("dusk").onclick = () => document.body.classList.add("dusk");
const stopped = new Promise((stop) => (at("stop").onclick = stop));
await stopped;
throw new Error("\x0149\x02The page has stopped");
