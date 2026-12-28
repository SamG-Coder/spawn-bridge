// Puts the game together: the wood, the archer, the round, and the menu in front of them.

import { Vector3 } from "three";
import { chance, today } from "./chance.js";
import { bestOfAll, Friends, handIn } from "./friends.js";
import { Hud } from "./hud.js";
import { EYE, most, Round, Shot, windAt } from "./round.js";
import { Aim } from "./shoot/aim.js";
import { Bow, LONG, makeArrow } from "./shoot/bow.js";
import { Pilot } from "./shoot/pilot.js";
import { sound } from "./sound.js";
import { air } from "./world/air.js";
import { Archers } from "./world/archer.js";
import { buildLand } from "./world/land.js";
import { layout } from "./world/layout.js";
import { loadModels } from "./world/models.js";
import { Mark } from "./world/things.js";
import { View } from "./world/view.js";
import { Wood } from "./world/wood.js";

const [BEST, QUIET, PLAIN] = ["clothyard.best", "clothyard.quiet", "clothyard.plain"];
const words = new URLSearchParams(location.search);
/** With `?calm` nothing moves and it is always the same day, so that two pictures can be compared. */
const isCalm = words.has("calm");
/** With `?pilot` the game plays itself. */
const isFilm = words.has("pilot");
const SEED = Number(words.get("day") ?? (isCalm ? 20814 : today()));

const at = (id) => document.getElementById(id);
// On Spawn the bridge knows it from the start. A browser has to be asked how it is touched.
const isPhone = window.device?.isHandheld ?? matchMedia("(pointer: coarse)").matches;
const ease = (localStorage.getItem(PLAIN) ?? (isPhone ? "yes" : "")) === "yes" ? 0.45 : 1;
/** How slow the time of an arrow is while the camera follows it. */
const SLOW = 0.32;

const mix = (from, to, share) => from + (to - from) * share;
const smooth = (share) => share * share * (3 - 2 * share);
/** The shorter way round from one direction to another. */
const turned = (from, to, share) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;

const view = new View(at("view"), ease);
const plan = layout(SEED);
const hud = new Hud();
const friends = new Friends();
const archers = new Archers(view.scene);
const pilot = new Pilot(chance(SEED + 5), isFilm ? 0.0022 : 0.006);
const aim = new Aim(at("view"), loose);

let round = newRound();
let isPlaying = false;
let wood = null;
let land = null;
let bow = null;
let marks = [];
/** Arrows in the air: `{ shot, mesh }`. The last ones that have landed stay where they are. */
let flying = [];
const landed = [];
let clock = isCalm ? 7 : 0;
let [kick, walked, isWatched] = [0, 0, false];
let lastShot = { number: 0, stand: 0, turn: 0, tilt: 0, drawn: 0 };
let before = performance.now();
/** Pictures so far. */
let drawn = 0;

function loose(drawn) {
  const shape = { turn: aim.turn, tilt: aim.tilt, drawn };
  isWatched = round.foresee(shape, clock);
  const shot = round.loose(shape);
  if (!shot) return;
  lastShot = { number: lastShot.number + 1, stand: round.stand, ...shape };
  aim.isAllowed = false;
  kick = 1;
  release(shot);
  if (isPlaying) sound.loose();
}

/** Puts an arrow into the air. A friend's begins at the friend, `seen`, and soon joins the way that the rules know. */
function release(shot, seen = null) {
  const mesh = makeArrow();
  view.scene.add(mesh);
  const off = seen ? [seen[0] - shot.from[0], 0, seen[1] - shot.from[2]] : [0, 0, 0];
  flying.push({ shot, mesh, off });
}

/** Puts an arrow into the picture. It points where it flies, and its head is where the rules say it is. */
function place(mesh, [x, y, z], [vx, vy, vz], deep = 0) {
  const way = new Vector3(vx, vy, vz).normalize();
  mesh.position.set(x, y, z).addScaledVector(way, deep - LONG / 2);
  mesh.rotation.set(Math.asin(way.y), Math.atan2(-way.x, -way.z), 0, "YXZ");
}

function settle(entry) {
  const { shot, mesh } = entry;
  const deep = shot.met.kind === "ground" ? 0.12 : 0.07;
  place(mesh, shot.at, shot.speed, deep);
  // An arrow in a mark moves with it from now on.
  if (shot.met.ring > 0) marks[shot.stand.index].moving.attach(mesh);
  landed.push(mesh);
  if (landed.length > 60) landed.shift().removeFromParent();
}

function stepArrows(seconds) {
  for (const entry of flying) {
    const { shot, mesh, off } = entry;
    if (!shot.isOwn) {
      shot.step(seconds, clock);
      if (shot.isOver && isPlaying) sound.hit(shot.met.kind, distanceTo(shot.at));
    }
    if (shot.isOver) settle(entry);
    else {
      const left = Math.max(1 - shot.time / 0.35, 0);
      place(
        mesh,
        shot.at.map((value, axis) => value + off[axis] * left),
        shot.speed,
      );
    }
  }
  flying = flying.filter(({ shot }) => !shot.isOver);
}

const distanceTo = ([x, y, z]) => view.camera.position.distanceTo(new Vector3(x, y, z));

/** Every round begins at the first mark. For films and tests it can be another one, with `?mark=4`. */
function newRound() {
  const fresh = new Round(plan);
  fresh.stand = Math.min(Math.max(Number(words.get("mark") ?? 1), 1), plan.stands.length) - 1;
  return fresh;
}

function begin() {
  sound.wake();
  round = newRound();
  isPlaying = true;
  aim.reset();
  hud.show(true);
}

function finish() {
  const { score, hits } = round;
  const best = Math.max(score, Number(localStorage.getItem(BEST)));
  localStorage.setItem(BEST, String(best));
  handIn(score);
  const golds = hits.filter((ring) => ring === 10).length;
  hud.story(`${score} of ${most(plan)} points, ${golds} in the gold. Your best: ${best}.`, "Shoot again");
  isPlaying = false;
  document.exitPointerLock?.();
  hud.show(false);
  round = newRound();
  bestOfAll().then((rows) => hud.board(rows));
}

/** Where the archer stands, or how far they have walked. */
function standing() {
  const { now } = round;
  if (round.state !== "walk") return { at: now.at, heading: now.heading, walk: 0 };
  const next = plan.stands[round.stand + 1];
  const share = Math.min(round.since / round.walking, 1);
  const way = smooth(share);
  const spot = [mix(now.at[0], next.at[0], way), mix(now.at[1], next.at[1], way)];
  return { at: spot, heading: turned(now.heading, next.heading, smooth(Math.max(share * 3 - 2, 0))), walk: share };
}

function step(seconds) {
  const isPilot = !isPlaying || isFilm;
  const followed = isWatched && round.state === "fly" && !round.shot.isOver;
  // The marks slow down together with the arrow. If they did not, a running boar would be gone when it arrives.
  clock += seconds * (followed ? SLOW : 1);
  aim.isPlayed = isPlaying;
  aim.isAllowed = round.state === "aim" && round.since > 0.25;
  aim.step(seconds);
  if (isPilot) {
    const [x, z] = round.now.at;
    const eye = [x, plan.height(x, z) + EYE, z];
    pilot.step(
      aim,
      { stand: round.now, height: plan.height, wind: windAt(SEED, round.stand), time: clock, eye },
      seconds,
    );
  }
  const news = round.step(seconds, followed ? SLOW : 1, clock);
  stepArrows(seconds);
  if (news && isPlaying) {
    sound.hit(news.kind, distanceTo(round.shot.at));
    if (news.ring > 0) sound.praise(news.ring);
    hud.call(news.ring > 0 ? `${news.ring === 10 ? "Gold! " : ""}+${news.points}` : "");
  }
  if (round.state === "walk" && round.since === 0) aim.reset();
  if (round.state === "over") {
    if (isPlaying) finish();
    else round = newRound();
  }
}

/** The camera is the archer's eye, except when it follows a good arrow. */
function look(seconds) {
  const { at: spot, heading, walk } = standing();
  const ground = plan.height(...spot);
  const stride = walk > 0 && walk < 1 ? Math.sin(Math.PI * walk) : 0;
  const steps = Math.floor(walked / Math.PI);
  walked += seconds * 9.5 * Math.min(stride * 2.5, 1);
  if (isPlaying && Math.floor(walked / Math.PI) !== steps) sound.step();
  kick *= Math.exp(-7 * seconds);
  const { drawn, strain } = aim;
  const shake = isCalm ? 0 : strain * 0.0035;
  const [turn, tilt] = [
    heading + aim.turn + Math.sin(clock * 2.3) * shake + Math.sin(clock * 11) * shake * 0.2,
    aim.tilt + Math.sin(clock * 1.7) * shake + kick * 0.012,
  ];
  const isFollowing = isWatched && round.state === "fly" && round.shot.time > 0.12;
  if (isFollowing) follow(round.shot);
  else {
    const bob = Math.abs(Math.sin(walked)) * 0.045 * stride;
    view.look([spot[0], ground + EYE + bob, spot[1]], turn, tilt * (1 - stride), 58 - 15 * smooth(drawn), 0);
  }
  bow.group.visible = !isFollowing;
  bow.draw(kick > 0.05 ? 0 : drawn, round.state === "aim" && round.since > 0.25);
  bow.hold({ time: clock, strain: isCalm ? 0 : strain, kick, walk: stride > 0 ? walked : 0 });
  wood.update(view.camera.position.x, view.camera.position.z);
  land.update(view.camera.position, new Vector3(Math.sin(turn), 0, -Math.cos(turn)));
  return { heading: turn, isAiming: round.state === "aim" };
}

/** Behind the arrow, a little beside it. After the hit the camera stays, and goes slowly nearer. */
function follow(shot) {
  const [vx, vy, vz] = shot.speed;
  const way = Math.atan2(vx, -vz);
  const tilt = Math.atan2(vy, Math.hypot(vx, vz));
  const back = shot.isOver ? 2.3 - Math.min(round.since, 1.5) * 0.25 : 1.35;
  const [x, y, z] = shot.at;
  const [sin, cos] = [Math.sin(way), Math.cos(way)];
  const spot = [x - sin * back + cos * 0.3, y - Math.sin(tilt) * back + 0.2, z + cos * back + sin * 0.3];
  view.look(spot, way - 0.13, tilt - 0.07, 52, 0);
}

const standOf = (index) => plan.stands[Math.min(index, plan.stands.length - 1)];
const headingOf = (index) => standOf(index).heading;

/** Where the friend with a number is to be seen: a few steps ahead of the stand and to the side, left and right. */
function besideStand(stand, index) {
  const { at: spot, heading } = standOf(stand);
  const [ahead, side] = [6 + Math.floor(index / 2) * 1.2, (index % 2 ? 1 : -1) * (2.3 + Math.floor(index / 2) * 0.9)];
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return [spot[0] + sin * ahead + cos * side, spot[1] - cos * ahead + sin * side];
}

function showFriends() {
  const places = friends.all.map(({ id, name, score, stand, turn }, index) => {
    const [x, z] = besideStand(stand, index);
    return { id, text: `${name}  ${score}`, at: [x, plan.height(x, z), z], turn: headingOf(stand) + turn };
  });
  archers.show(places);
  const tags = places.map(({ id, text, at: [x, y, z] }) => {
    const head = new Vector3(x, y + 1.95, z).project(view.camera);
    return { id, text, x: head.x / 2 + 0.5, y: 0.5 - head.y / 2, isAhead: head.z < 1 };
  });
  hud.tag(tags.filter(({ isAhead }) => isAhead));
  hud.company(friends.all.length);
}

function frame(now) {
  const seconds = Math.min((now - before) / 1000, 0.05);
  before = now;
  if (!isCalm) step(seconds);
  const seen = look(isCalm ? 0 : seconds);
  const wind = windAt(SEED, round.stand);
  const strength = Math.hypot(...wind);
  air.sway.value.set(wind[0] / strength, wind[1] / strength, 0.25 + strength * 0.16, clock);
  view.renderer.uniforms?.[0].copy(air.sway.value);
  view.renderer.uniforms?.[1].copy(air.sun.value);
  for (const mark of marks) mark.update(clock);
  const own = {
    stand: round.stand,
    turn: aim.turn,
    tilt: aim.tilt,
    drawn: aim.drawn,
    score: round.score,
    shot: lastShot,
  };
  if (!isCalm) friends.step(own, seconds, shootFor);
  showFriends();
  if (isPlaying) hud.update(round, { wind, ...seen, camera: view.camera }, seconds);
  view.draw(clock);
  // The bridge lets no time pass until the first picture is complete, so by now there is something to see.
  if (++drawn === 3) at("curtain").hidden = true;
  requestAnimationFrame(frame);
}

/** An arrow of a friend. It is not worth any points here. */
function shootFor(shot, id) {
  if (!plan.stands[shot.stand]) return;
  const seen = besideStand(
    shot.stand,
    friends.all.findIndex((friend) => friend.id === id),
  );
  release(new Shot(plan, shot.stand, shot, false), seen);
}

function listen() {
  at("play").addEventListener("click", begin);
  at("sound").checked = sound.isOn = localStorage.getItem(QUIET) !== "yes";
  at("sound").addEventListener("change", ({ target }) => {
    sound.turn(target.checked);
    localStorage.setItem(QUIET, target.checked ? "" : "yes");
  });
  at("fine").checked = ease === 1;
  at("fine").addEventListener("change", ({ target }) => {
    localStorage.setItem(PLAIN, target.checked ? "" : "yes");
    location.reload();
  });
  window.addEventListener("keydown", ({ code }) => {
    if (code === "Escape" && isPlaying) finish();
  });
}

const models = await loadModels("forest", (share) => {
  at("play").textContent = `Growing the wood… ${Math.round(share * 100)}%`;
});
plan.trunks = Object.fromEntries(["oak", "beech", "birch"].map((name) => [name, models[name].trunk]));
wood = new Wood(view.scene, models, plan, ease);
land = await buildLand(view.scene, plan, "forest", ease);
marks = plan.stands.map((stand) => new Mark(view.scene, stand, plan.height));
bow = new Bow(models.rock.levels[0][0].material.normalMap);
view.camera.add(bow.group);
listen();
hud.story(at("story").textContent, "Take up the bow");
bestOfAll().then((rows) => hud.board(rows));
requestAnimationFrame(frame);
