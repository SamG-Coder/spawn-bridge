# Multiplayer

Everybody who opens a game on Spawn is in a room. The bridge offers that room to your game as `window.host`.

```js
const { room, boards } = window.host ?? {};
```

**In a plain browser there is no `window.host`.** So the same code runs everywhere, and simply has nobody to play with
there. The [example](../examples/fireflies/game/friends.js) shows the players of a room to each other in thirty lines.

## The room

```ts
interface Room {
  /** Everybody here, this player among them, in the same order on every device: whoever came first, first. */
  people(): { id: string; name: string }[];

  /** This player's id, or "" while the room is still being found. */
  me(): string;

  /** Replaces what everybody else can see of this player. At most 8191 bytes. */
  show(bytes: Uint8Array): void;

  /** What somebody shows right now, or null. The same object until it changes. */
  look(id: string): Uint8Array | null;

  /** Lets the player invite friends. Works only while a press is being handled. */
  invite(): void;
}
```

### Showing and looking

`show` is a sign that you hold up, not a letter that you send. Others see the last one, and may miss those in between.

```js
// Everybody shows where they are.
room.show(new Uint8Array(new Float32Array([x, y]).buffer));

// Everybody looks at the others.
for (const { id, name } of room.people()) {
  if (id === room.me()) continue;
  const bytes = room.look(id);
  if (!bytes) continue;
  const [x, y] = new Float32Array(bytes.slice().buffer);
  draw(name, x, y);
}
```

`bytes.slice()` matters: the bytes lie somewhere in a larger buffer, and a `Float32Array` has to begin at a multiple of
four.

### Things that must arrive

Anything that must not be missed stays on the sign until the others say they have read it. Number your events, and show
all that are not confirmed yet:

```js
// What I show: the last events of mine, and the number of the last one I have read of everybody else.
{ events: [{ number: 7, kind: "shot" }, { number: 8, kind: "jump" }], read: { [ben]: 12 } }
```

When everybody shows `read: { [me]: 7 }` or more, event 7 can go.

### How fast it is

With the game this was made for, a change took around 90 ms to reach others on Spawn, and sometimes 200 ms. Everything
on the sign is sent again with every change, so keep it small and do not change it in every frame: 10 to 30 times a
second is plenty. Move others smoothly between two signs.

### Who decides

There is no code of yours on a server, so nobody is a referee by nature. Two ways that work well:

- **Everybody decides about themselves.** Each shows their own position and score. Simple, and right for playing side by
  side. The example does it.
- **One player is the host**: `room.people()[0]`. The list has the same order everywhere, so all agree on who it is, and
  the next one takes over when they leave. The host shows the state of the world, the others show what they press.

Both trust the players' devices. Whoever wants to cheat, can. Do not give away anything of value on this basis.

### Details worth knowing

- An `id` belongs to an open page. Reloading gives a new one.
- Names are for reading. Two people can have the same one.
- A player who hides the page still stands in the list, but their browser may have put the game to sleep. Show a counter
  that goes up, and treat those whose counter stands still as absent.
- When you publish a new version, open games reload. For a moment two versions can be in one room. If your bytes change
  their meaning, begin them with a version number.
- An account is one player, no matter in how many windows. To try it on Spawn you need two accounts.

## Leaderboards

Name them in the [settings](configuration.md#boards), then:

```ts
interface Boards {
  /** Hands in a result: a whole number that is not negative. Only the best of each player counts. */
  submit(board: string, value: number): void;

  /** The best results, best first, at most 50. */
  top(board: string): Promise<{ rank: number; name: string; value: number; me: boolean }[]>;
}
```

```js
boards?.submit("caught", score);
const best = (await boards?.top("caught")) ?? [];
```

"Best" means the highest value. For times, hand in something that grows when the time shrinks, or show the game's own
list of times some other way.

Every result goes to two places: Spawn's own leaderboard, which appears on Spawn's pages, and a table of the game's own,
because games cannot read the first. `top()` reads the table. The packer writes `database.sql`, `bridge/things/ranks`
and everything else they need.

`top()` can take a few seconds when nobody has asked for a while, and it fails when there is no connection. Do not make
the menu wait for it:

```js
boards?.top("caught").then(showList, () => {});
```

In a private preview there may be no table, and `top()` then fails. The build room of your game has one.

## Testing it here

In the [stand](testing.md#the-stand), open two tabs with `?player=Ada` and `?player=Ben`. `?room=other` leads to another
room. In a [scenario](testing.md#several-players), `players: 2` gives you two pages.
