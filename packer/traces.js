// Finds what tells others of you and of your computer, before it goes to Spawn: everybody can read what is there.
//
// It looks for your folders, your names, your mail address, and for keys and tokens in their usual forms. Whatever it
// finds is said with its file and its place, and never in full, because such words end up in reports and pictures.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { filesIn } from "./folder.js";
import { unzip } from "./zip.js";

/** Accounts of build machines, of made-up systems such as Emscripten's, and of examples. They tell of nobody. */
const NOBODY = /^(all users|default|me|name|node|public|root|runner|runneradmin|someone|user|username|web_user|you)$/i;
/** Mail addresses that were made to be read by others, or that lead nowhere. */
const NOWHERE = /[@.](noreply\.[\w.-]+|localhost|invalid|example(\.\w+)?|test)$/i;
/** Shorter names are found in too many other words. The folder of such a user is still found. */
const LEAST = 4;
/** Letters that have to stand together in a file of numbers, or a name in it is chance. */
const RUN = 8;

/** Keys and tokens that say what they are by the way they begin. */
const SECRETS = [
  "-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----",
  "\\b(?:AKIA|ASIA)[A-Z\\d]{16}\\b",
  "\\bAIza[\\w-]{35}",
  "\\bgh[pousr]_[A-Za-z\\d]{36,}",
  "\\bgithub_pat_\\w{50,}",
  "\\bglpat-[\\w-]{20,}",
  "\\bnpm_[A-Za-z\\d]{36}",
  "\\bxox[abeoprs]-[A-Za-z\\d-]{16,}",
  "\\b[rs]k_(?:live|test)_[A-Za-z\\d]{16,}",
  // Names of classes and styles begin like this as well, but they have no numbers and large letters.
  "\\bsk-(?=[\\w-]*\\d)(?=[\\w-]*[A-Z])[\\w-]{32,}",
  "\\beyJ[\\w-]{10,}\\.eyJ[\\w-]{10,}\\.[\\w-]{10,}",
  "discord(?:app)?\\.com/api/webhooks/\\d+/[\\w-]{20,}",
  // An address with a password in it.
  "\\b[a-z][a-z\\d+.-]*://[^\\s:@/\"'`${}<>]+:[^\\s:@/\"'`${}<>]{4,}@[\\w-]",
].join("|");

/** The name of a folder: no placeholder such as `<name>` or `${name}`. */
const FOLDER = "[^\\s\\\\/\"'`$<>{}()*?|:,;%\\x00-\\x1f]{2,64}";
const HOMES = "(?:Users|Documents and Settings)";
const SLASH = "[\\\\/]{1,2}";

/** Names the author of the bridge, which whoever wrote the bridge would hear of each time. */
const LICENCE = "bridge/LICENSE.txt";

const plain = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The ways in which a name is written. A mixture of large and small letters is chance. */
const spellings = (name) => [name, name.toLowerCase(), name.toUpperCase(), name[0].toUpperCase() + name.slice(1)];

const stepsOf = (folder) => folder.split(/[\\/]+/).filter(Boolean);

/** A folder, whatever its slashes look like. Some shells write `/c/` where Windows says `C:`. */
const pathLike = (folder) => stepsOf(folder).map(plain).join(SLASH).replace(/^([A-Za-z]):/, "$1:?");

/** What git's settings say in a folder. All of it, because the clone may have other words than the computer. */
function git(folder, ...words) {
  // Inside a hook, git's own variables would lead to the repository of the hook.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  try {
    const how = { cwd: folder, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] };
    return execFileSync("git", words, how).split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

/** Who may be found: what this computer and git know of its user. `folders` are those of the game. */
export function ownerOf(...folders) {
  const known = folders.filter((folder) => folder && fs.existsSync(folder));
  const said = (what) => known.flatMap((folder) => git(folder, "config", "--get-all", what));
  return {
    names: { "the name in git's settings": said("user.name"), "the name of the user": [os.userInfo().username] },
    computer: os.hostname(),
    mails: said("user.email"),
    folders: [os.homedir(), ...known],
  };
}

/** Every kind of trace: what to call it, and how it looks. The first that fits a place gets it. */
function kindsFor({ names = {}, computer = "", mails = [], folders = [] }) {
  const [text, script, numbers] = [[], [], []];
  const all = (what, look, how = "g") => {
    for (const list of [text, script, numbers]) list.push([what, new RegExp(look, how)]);
  };
  all("a key or a token", SECRETS);
  const own = folders.filter((folder) => stepsOf(folder).length > 1).map(pathLike);
  if (own.length > 0) all("a folder of this computer", `/?(?:${own.join("|")})(?![\\w-])`, "gi");

  const home = `(?:[A-Za-z]:|/[a-z])?${SLASH}${HOMES}${SLASH}(${FOLDER})|/home/(${FOLDER})/(?=[\\w.])`;
  // Addresses on the web have such folders too. In a file of numbers, texts follow each other without any gap.
  for (const list of [text, script]) list.push(["the folder of a user", new RegExp(`(?<![\\w.-])(?:${home})`, "g")]);
  numbers.push(["the folder of a user", new RegExp(home, "g")]);
  const windows = `[a-z]:${SLASH}${HOMES}${SLASH}(${FOLDER})`;
  for (const list of [text, script]) list.push(["the folder of a user", new RegExp(`(?<![a-z])${windows}`, "gi")]);

  const [first, rest] = ["[\\w.-]{2,40}", "[\\w.-]{3}"];
  text.push(["a path of a drive", new RegExp(`(?<![A-Za-z])[A-Za-z]:${SLASH}${first}${SLASH}${rest}`, "g")]);
  // In a script, one backslash begins a sign such as \n, and `a:/b/` may be a pattern behind a name.
  const isPattern = "[dgimsuvy]*[.,;)]";
  const quoted = `(?<=["'\`\\s(=]|file:///)[A-Za-z]:(?:\\\\\\\\|/)${first}(?:\\\\\\\\|/)(?!${isPattern})${rest}`;
  script.push(["a path of a drive", new RegExp(quoted, "g")]);
  const loose = `[A-Z]:\\\\{1,2}${first}${SLASH}${rest}|(?<![A-Za-z])[A-Za-z]:/${first}${SLASH}${rest}`;
  numbers.push(["a path of a drive", new RegExp(loose, "g")]);

  const secret = mails.filter((mail) => mail.includes("@") && !NOWHERE.test(mail));
  if (secret.length > 0) all("the mail address in git's settings", secret.map(plain).join("|"), "gi");
  for (const [what, list] of Object.entries({ ...names, "the name of this computer": [computer] })) {
    const long = list.filter((name) => name.length >= LEAST && !NOBODY.test(name));
    if (long.length === 0) continue;
    const forms = [...new Set(long.flatMap(spellings))].map((name) => plain(name).replace(/\s+/g, "\\s+"));
    all(what, `(?<![A-Za-z])(?:${forms.join("|")})(?![A-Za-z])`);
  }
  return { text, script, numbers };
}

/** Whether it is only a name. Makers often want theirs to be read, so it is worth a word, and no reason to stop. */
export const isName = (what) => what.startsWith("the name");

/** Enough to know it again, and too little to use it. */
const shown = (found) => `${found.slice(0, Math.min(4, Math.ceil(found.length / 4)))}…`;

/** Texts with two bytes for each letter, as programs of Windows and tags of music write them. */
function* wide(letters) {
  for (const { 0: run, index } of letters.matchAll(/(?:[\x20-\x7e]\x00){6,}/g)) yield [run.replaceAll("\0", ""), index];
}

export class Search {
  #kinds;
  #allowed;

  /** `owner` is what `ownerOf` gives. `allowed` are beginnings of what may be found. */
  constructor(owner, allowed = []) {
    this.#kinds = kindsFor(owner);
    this.#allowed = allowed.map((word) => word.toLowerCase());
  }

  #isAllowed(found) {
    return this.#allowed.some((word) => found.toLowerCase().startsWith(word));
  }

  /** Every trace in a text: `[what, words, index]`. No place is named twice. */
  #marks(text, kinds) {
    const marks = [];
    for (const [what, look] of kinds) {
      for (const match of text.matchAll(look)) {
        const [found, ...names] = match;
        const [start, end] = [match.index, match.index + found.length];
        if (marks.some((mark) => start < mark.end && end > mark.start)) continue;
        const isFine = this.#isAllowed(found) || names.some((name) => name && NOBODY.test(name));
        marks.push({ what, found, start, end, isFine });
      }
    }
    return marks.filter(({ isFine }) => !isFine);
  }

  #inNumbers(bytes) {
    const letters = bytes.toString("latin1");
    const isText = ({ start, end }) => {
      const [before] = /[\x20-\x7e]*$/.exec(letters.slice(Math.max(start - RUN, 0), start));
      const [after] = /^[\x20-\x7e]*/.exec(letters.slice(end, end + RUN));
      return before.length + end - start + after.length >= RUN;
    };
    const marks = this.#marks(letters, this.#kinds.numbers).filter((mark) => !isName(mark.what) || isText(mark));
    for (const [run, index] of wide(letters)) {
      for (const mark of this.#marks(run, this.#kinds.text)) marks.push({ ...mark, start: index + 2 * mark.start });
    }
    return marks.map((mark) => ({ ...mark, place: `byte ${mark.start}` }));
  }

  /** What a file gives away: `file`, `place`, `what`, how it begins (`shown`), and how many more there are (`more`). */
  file(name, content) {
    const bytes = Buffer.from(content);
    const isNumbers = bytes.subarray(0, 8000).includes(0);
    const text = isNumbers ? "" : bytes.toString("utf8");
    const kinds = /\.(m?js|json|css)$/i.test(name) ? this.#kinds.script : this.#kinds.text;
    const placed = (mark) => {
      const before = text.slice(0, mark.start).split("\n");
      return { ...mark, place: `line ${before.length}, letter ${before.at(-1).length + 1}` };
    };
    const inside = isNumbers ? this.#inNumbers(bytes) : this.#marks(text, kinds).map(placed);
    const named = this.#marks(name, this.#kinds.text).map((mark) => ({ ...mark, place: "its name" }));
    const findings = new Map();
    for (const { what, found, place } of [...named, ...inside]) {
      const known = findings.get(what);
      if (known) known.more += 1;
      else findings.set(what, { file: name, place, what, shown: shown(found), more: 0 });
    }
    return [...findings.values()];
  }

  /** What the files in a folder give away. The packer's own pieces are opened. `skip(name)` leaves some out. */
  folder(folder, skip = () => false) {
    const names = sentFrom(folder).filter((name) => name !== LICENCE && !skip(name));
    return names.flatMap((name) => this.file(name, opened(fs.readFileSync(path.join(folder, name)))));
  }

  /** What git writes into the commits of a clone that are still on this computer, and into the next one. */
  commits(clone) {
    const own = git(clone, "log", "--format=%an <%ae>%n%cn <%ce>%n%B", "HEAD", "--not", "--remotes").join("\n");
    const next = ["user.name", "user.email"].flatMap((what) => git(clone, "config", "--get", what)).join("\n");
    const isClone = fs.existsSync(path.join(clone, ".git"));
    const all = { "commits not pushed yet": own, "the next commit": isClone ? next : "" };
    return Object.entries(all).flatMap(([name, text]) => {
      return this.file("", text).map((finding) => ({ ...finding, file: "git", place: name }));
    });
  }
}

/** The files in a folder that go to Spawn: git knows which, if it is a clone. */
function sentFrom(folder) {
  if (!fs.existsSync(path.join(folder, ".git"))) return filesIn(folder);
  const listed = git(folder, "-c", "core.quotepath=off", "ls-files", "--cached", "--others", "--exclude-standard");
  return listed.filter((name) => fs.statSync(path.join(folder, name), { throwIfNoEntry: false })?.isFile());
}

/** The bytes of a file, or what is packed in it if it is one of the packer's pieces. */
function opened(bytes) {
  const piece = /^\/\/ A file of the game[^\n]*\nexport const packed = "([^"]*)"/;
  const [, letters] = piece.exec(bytes.toString("latin1")) ?? [];
  return letters === undefined ? bytes : unzip(Buffer.from(letters.replaceAll("\\\n", ""), "base64"));
}

/** A finding in one line. */
export function sentence({ file, place, what, shown: words, more }) {
  return `${file}, ${place}: ${what}, "${words}"${more > 0 ? `, and ${more} more` : ""}`;
}
