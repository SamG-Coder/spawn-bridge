// Loads two files side by side, says how much of them has arrived, and shows them.

const at = (id) => document.getElementById(id);
const NAMES = ["one", "two"];

/** Loads files at the same time. `tell(done, total)` hears of the bytes whenever some have arrived. */
async function loadAll(addresses, tell) {
  const answers = await Promise.all(addresses.map((address) => fetch(address)));
  const total = answers.reduce((sum, { headers }) => sum + Number(headers.get("content-length")), 0);
  let done = 0;
  const loadOne = async ({ body }) => {
    const parts = [];
    const reader = body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      parts.push(part.value);
      tell((done += part.value.length), total);
    }
    return new Blob(parts);
  };
  return Promise.all(answers.map(loadOne));
}

try {
  const files = await loadAll(NAMES.map((name) => `data/${name}.txt`), (done, total) => {
    at("progress").textContent = `${done} of ${total} bytes`;
  });
  for (const [index, name] of NAMES.entries()) at(name).textContent = await files[index].text();
} catch (error) {
  at("progress").textContent = `Failed: ${error.message}`;
}
