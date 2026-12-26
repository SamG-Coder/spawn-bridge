# Tutorial: a Three.js game on Spawn

This page builds [Clothyard](../examples/clothyard), a small archery game in an October wood, and brings it to
[Spawn](https://www.spawn.co). It is a normal Three.js game: you can open it in a browser without Spawn. The last
stages show what the bridge adds. [Play it on Spawn](https://www.spawn.co/@samgcoder/clothyard) first, if you like.

![The wood in the browser](tutorial/wood.jpg)

| Stage | What you have afterwards |
| --- | --- |
| [1. Grow the forest](#1-grow-the-forest) | Trees, shrubs, rocks and grass as files |
| [2. Plant it](#2-plant-it) | A wood of 270 trees that a phone can draw |
| [3. Light, wind and haze](#3-light-wind-and-haze) | A late afternoon in October |
| [4. Let an arrow fly](#4-let-an-arrow-fly) | Real flight, tested without any picture |
| [5. Bow, marks and aiming](#5-bow-marks-and-aiming) | Something to play |
| [6. The round](#6-the-round) | Points, a camera that follows good shots, sound |
| [7. Friends](#7-friends) | Others in the same wood, and a leaderboard |
| [8. Pack it for Spawn](#8-pack-it-for-spawn) | The same game on Spawn's engine |
| [9. Compare](#9-compare) | Proof that it still looks right |
| [10. Publish](#10-publish) | A game that everybody can play |

You need Node.js 22.13 or newer, and Chrome or Edge. To play the finished game first:

```sh
git clone https://github.com/SamG-Coder/spawn-bridge.git
cd spawn-bridge
node bin/spawn-bridge.js stand --game examples/clothyard
```

## 1. Grow the forest

All plants come from [TreeGen](https://github.com/SamG-Coder/ProcThreeTree), a library that grows trees from numbers.
We use it on our own computer, once, and save what comes out. Players load finished models and never wait for a tree to
grow.

An oak is a few words:

```js
import { createTree } from "threejs-tree-gen";

const oak = createTree({ species: "English Oak", seed: 334, height: 16, autumn: 0.42, resolution: 512 });
```

`autumn` goes from 0, green, to 1, bare. The result is a normal Three.js group with one mesh for the bark and one for
the leaves.

A whole oak has far too many triangles for a game, so
[`grow/grow.js`](../examples/clothyard/grow/grow.js) saves three versions of it:

```js
import { createMeshLOD, planTreeLODs } from "threejs-tree-gen";

const { levels } = planTreeLODs(oak, { profile: "mobile", count: 4, system: "none" });
const far = createMeshLOD(oak, levels.at(-1).factor);
```

| Tree | Near | Middle | Far |
| --- | --- | --- | --- |
| Oak | 72,694 | 20,320 | 8,486 triangles |
| Beech | 41,220 | 11,222 | 5,130 |
| Birch | 46,958 | 8,736 | 4,164 |

TreeGen can also say what is solid, which the arrows will need in stage 4:

```js
import { createTreeColliders } from "threejs-tree-gen";

const { capsules } = createTreeColliders(oak, "branches"); // [{ start, end, radius }, …]
```

Run it again whenever you change a recipe:

```sh
cd examples/clothyard
npm install
npm run grow
```

It writes `forest/`: one file with all shapes, and a PNG for each picture. The repository already has it.

## 2. Plant it

[`game/world/layout.js`](../examples/clothyard/game/world/layout.js) decides where everything stands. It is only
numbers and does not know Three.js, which pays off in stage 4. It starts from a seed, and the seed is the date. So
everybody in the world shoots in the same wood today, and in another one tomorrow.

Three rules make the wood playable:

- No tree stands within 3.1 metres of the way of an arrow, or within 6 metres of a mark.
- Birches stand near the way, where there is light. Oaks and beeches stand deeper in the wood.
- The way is nearly flat. The hills begin beside it, or one of them could hide a mark.

[`game/world/wood.js`](../examples/clothyard/game/world/wood.js) draws it. All trees of one kind and one version are a
single `InstancedMesh`. When the archer has walked 1.5 metres, every tree chooses its version again:

```js
let level = 0;
while (level < this.levels.length - 1 && away > steps[level] * ease) level += 1;
for (const mesh of this.levels[level]) mesh.setMatrixAt(counts[level], place.matrix);
```

Grass and fallen leaves lie only around the archer. Their squares are fixed to the ground and chosen by their place, so
they do not move or change when the archer walks.

## 3. Light, wind and haze

A wood looks real because of the light, not because of the triangles.
[`game/world/land.js`](../examples/clothyard/game/world/land.js) puts the sun low and in front of the archer, warm
orange, and lets a pale blue sky fill the shadows.

![Sun through the leaves](tutorial/light.jpg)

Three.js has no wind, and its fog has one colour. [`game/world/air.js`](../examples/clothyard/game/world/air.js) adds
three short formulas to its shaders with `onBeforeCompile`:

- **Wind** bends whole trees by how high a corner is, and lets every leaf flutter by itself. TreeGen writes how each
  leaf hangs into the attribute `wind`.
- **Glow** adds light to a leaf when the sun is behind it.
- **Haze** gets brighter towards the sun and thicker near the ground.

Remember these three. They are the only thing we will write twice.

## 4. Let an arrow fly

[`game/shoot/flight.js`](../examples/clothyard/game/shoot/flight.js) has gravity, the drag of the air, and wind. The
arrow leaves at 56 metres in a second, about as fast as from a real war bow. It moves in steps of 1/240 of a second, so
that it flies the same on a slow phone as on a fast computer.

Between two steps we ask whether its way went through a mark, a trunk (the capsules of stage 1) or the ground.

None of this needs a picture, so it can be tested in a blink:

```js
test("in the woods of forty days, every mark can be hit", () => {
  for (let day = 20800; day < 20840; day += 1) { … }
});
```

This test plants forty woods and shoots at all six marks in each of them, in under half a second. While we wrote this
game, the tests also found that a hit in the exact middle was worth 12 points instead of 10.

## 5. Bow, marks and aiming

There are no models here from anybody else. The bow, the arrows, the straw man and the bell are made of cylinders,
spheres and turned outlines in [`things.js`](../examples/clothyard/game/world/things.js) and
[`bow.js`](../examples/clothyard/game/shoot/bow.js), joined so that each costs one draw. The longbow bends while it is
drawn: 44 rings are worked out anew in every frame.

![The bow, fully drawn](tutorial/bow.jpg)

[`aim.js`](../examples/clothyard/game/shoot/aim.js) uses pointer events, so a mouse and a finger take the same way:
hold to draw, move to aim, let go to loose. Whoever holds for more than three seconds begins to shake.

## 6. The round

[`round.js`](../examples/clothyard/game/round.js) knows the rules: six marks, three arrows each, and the walk between
them. Far marks are worth more.

One trick makes good shots feel good. When you let go, the game flies the whole arrow at once, in secret. If it is
going to be a good hit on a far mark, the camera goes along with it in slow motion:

```js
isWatched = round.foresee(shape, clock);
```

![The camera follows an arrow](tutorial/arrow.jpg)

The sounds in [`sound.js`](../examples/clothyard/game/sound.js) are made from noise and pure tones by Web Audio. There
is no sound file. A hit far away is heard later, because sound needs a third of a second for 100 metres.

Up to here, nothing in the game knows Spawn.

## 7. Friends

The bridge gives a game two things that a page does not have: the people in the room, and leaderboards.

```js
window.host?.room.show(bytes); // what the others may see of me
window.host?.room.people(); // everybody here
window.host?.boards.submit("points", score);
```

The `?.` matters. In a browser there is no `window.host`, and the game goes on alone.

[`friends.js`](../examples/clothyard/game/friends.js) sends 25 bytes: where somebody stands and looks, their points, and
how their last arrow was loosed. It does not send where the arrow is. Everybody has the same wood, the same wind and
the same rules, so it flies the same way on every computer. Only the marks that move run on each player's own clock. [Multiplayer](multiplayer.md) has the details.

## 8. Pack it for Spawn

Spawn has no page and no WebGL, so `new THREE.WebGLRenderer()` cannot work there. The bridge brings a renderer that
takes the same scene and draws it with Spawn's engine. The game chooses in
[`view.js`](../examples/clothyard/game/world/view.js), and this is the only place that does:

```js
this.renderer = window.host?.three
  ? window.host.three.renderer({ canvas, THREE })
  : new THREE.WebGLRenderer({ canvas, antialias: true });
```

The settings, [`spawn-bridge.config.js`](../examples/clothyard/spawn-bridge.config.js):

```js
export default {
  name: "Clothyard",
  page: "index.html",
  assets: ["forest"], // files that the game fetches while it runs
  three: { shadow: 3072 }, // the renderer, and how fine its shadows are
  overrides: "spawn", // our own wind, glow and haze
  store: "store", // large files go into Spawn's store
  players: 8,
  boards: { points: { name: "Best round" } },
  out: "../../../clothyard-on-spawn",
};
```

Spawn's engine does not read the shaders of Three.js, so the three formulas of stage 3 are needed again in its own
language, WGSL. They go into [`spawn/bridge/three/look.js`](../examples/clothyard/spawn/bridge/three/look.js) as
`threeMove`, `threeGlow` and `threeFog`. Everything else is the same code. [Three.js](three.md) says what the renderer
can do and what it cannot.

Play the packed game on your own computer, without an account:

```sh
npx spawn-bridge stand
```

Open a second window with `?player=Ben` at the end of the address, and you see each other's arrows.

## 9. Compare

The stand is not Spawn, but it finds most mistakes in seconds. It lets a normal `WebGLRenderer` draw the scene, so it
cannot show mistakes in the picture that Spawn's engine makes. Those you see in stage 10. `try` plays a
[scenario](../examples/clothyard/scenario.js) twice, in the browser and through the bridge, and compares the pictures:

```sh
npx spawn-bridge try scenario.js
```

For that, the game has a word in its address, `?calm`. With it nothing moves, and it is always the same day. A second
word, `?pilot`, lets the game play itself. That is how the pictures on this page were made.

## 10. Publish

Create a game on Spawn, clone its repository to where `out` points, and pack into it:

```sh
npx spawn-bridge pack
cd ../../../clothyard-on-spawn
spawn preview
```

If `pack` prints lines for `world.config.yaml`, copy them into that file: they are the leaderboard.

`spawn preview` opens the game in a private room on the real engine. Play it there on a computer and on a phone, since
this is the first time that you see the real thing. Then push, and publish it on the page of your game, where Spawn
asks for a description and a cover.

[Getting started](getting-started.md#5-bring-it-to-spawn) goes through these steps one by one.

## What to try next

- Another wood: change the species in `grow/grow.js` to `"Scots Pine"` and run `npm run grow`.
- Another mark: a mark is a name in `marks.js`, a shape in `things.js`, and a line in `MARKS` in `layout.js`.
- Another season: change the colour of the sun and of the haze in `land.js`.
