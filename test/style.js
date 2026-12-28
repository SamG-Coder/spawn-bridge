// Checks what every file of this repository has to keep to: `npm run check`. Prints what does not, and where.

import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LONGEST = 120;
const TEXT = /\.(js|css|html|md|json|yml|svg|rs)$/;
/** Written by others. */
const SKIPPED = /(^|\/)vendor\//;
/** Programs that look for mistakes at the same time. */
const AT_ONCE = 8;

const troubles = [];
const scripts = [];
// Git knows what belongs to the repository. Walking through the folders would end up in every `node_modules`.
const asked = ["ls-files", "--cached", "--others", "--exclude-standard"];
const listed = execFileSync("git", asked, { cwd: ROOT, encoding: "utf8" });
const names = listed
  .split("\n")
  .filter((name) => TEXT.test(name) && !SKIPPED.test(name) && fs.existsSync(path.join(ROOT, name)));

for (const name of names) {
  const text = fs.readFileSync(path.join(ROOT, name), "utf8");
  const say = (words, line = 1) => troubles.push(`${name}:${line}: ${words}`);
  if (text.includes("\r")) say("has line ends of Windows");
  if (!text.endsWith("\n")) say("does not end with a line end");
  text.split("\n").forEach((line, index) => {
    if (/[ \t]$/.test(line)) say("ends with a space", index + 1);
    const isTooLong = !/\.(md|svg|json)$/.test(name) && [...line].length > LONGEST;
    if (isTooLong) say(`is longer than ${LONGEST} letters`, index + 1);
  });
  if (name.endsWith(".js")) {
    if (!/^(#!.*\n)?(\/\/|\/\*\*|export default)/.test(text)) say("does not begin by saying what it is for");
    scripts.push([text, say]);
  }
  if (name.endsWith(".rs") && !text.startsWith("//!")) say("does not begin by saying what it is for");
  if (name.endsWith(".md")) checkLinks(name, text, say);
}

await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    while (scripts.length > 0) await checkSyntax(...scripts.pop());
  }),
);

function checkSyntax(text, say) {
  return new Promise((done) => {
    const node = execFile(process.execPath, ["--check", "--input-type=module"], (error, _, words) => {
      if (error) say(words.split("\n").find((line) => line.includes("Error")) ?? "is not JavaScript");
      done();
    });
    node.stdin.end(text);
  });
}

/** Every link to a file here has to lead somewhere, and to a heading if it names one. */
function checkLinks(name, text, say) {
  for (const [, address] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?|mailto):/.test(address)) continue;
    const [file, heading] = address.split("#");
    const target = file ? path.join(path.dirname(name), file) : name;
    const place = path.join(ROOT, target);
    if (!fs.existsSync(place)) say(`links to ${address}, which is not there`);
    else if (heading && !headingsIn(fs.readFileSync(place, "utf8")).has(heading)) {
      say(`links to ${address}: no such heading`);
    }
  }
}

/** Headings the way GitHub writes them into addresses. */
function headingsIn(text) {
  const plain = text.replace(/^```[\s\S]*?^```/gm, "");
  const headings = [...plain.matchAll(/^#+\s+(.+)$/gm)].map(([, words]) => words.toLowerCase());
  return new Set(headings.map((words) => words.replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-")));
}

for (const trouble of troubles) console.error(trouble);
console.log(`${names.length} files, ${troubles.length} troubles`);
if (troubles.length > 0) process.exitCode = 1;
