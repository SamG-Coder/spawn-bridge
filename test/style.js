// Checks what every file of this repository has to keep to: `npm run check`. Prints what does not, and where.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { filesIn } from "../packer/folder.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LONGEST = 120;
const TEXT = /\.(js|css|html|md|json|yml|svg)$/;
/** Folders that are not part of the repository. */
const SKIPPED = /^(\.git|node_modules)\/|(^|\/)\.spawn-bridge\//;

const troubles = [];
const names = filesIn(ROOT).filter((name) => TEXT.test(name) && !SKIPPED.test(name));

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
    checkSyntax(text, say);
  }
  if (name.endsWith(".md")) checkLinks(name, text, say);
}

function checkSyntax(text, say) {
  try {
    const how = { input: text, stdio: ["pipe", "ignore", "pipe"] };
    execFileSync(process.execPath, ["--check", "--input-type=module"], how);
  } catch (error) {
    say(String(error.stderr).split("\n").find((line) => line.includes("Error")) ?? "is not JavaScript");
  }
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
