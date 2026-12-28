# Things for sale

Games on Spawn can sell things for Spoins, Spawn's money. Name them in the [settings](configuration.md#shop):

```js
shop: {
  hat: { name: "Straw hat", price: 20 },
  tea: { name: "Cup of tea", price: 5, once: false },
},
```

Your game then finds them in `window.host.shop`. Without the setting, and in a plain browser, there is no `shop`.

```ts
interface Shop {
  /** Everything for sale. `owned`: how many the player has bought, or null as long as Spawn has not said. */
  things(): { id: string; name: string; price: number; owned: number | null }[];

  /** Whether somebody plays without an account, to which nothing can belong. */
  isGuest(): boolean;

  /** Opens Spawn's window for a thing, which asks the player and takes the money. Only during a press. */
  buy(id: string): void;

  /** Opens the window in which a guest signs in. Only during a press. */
  signIn(): void;
}
```

```js
const shop = window.host?.shop;

hatButton.onclick = () => (shop.isGuest() ? shop.signIn() : shop.buy("hat"));

function eachFrame() {
  const { owned } = shop.things().find(({ id }) => id === "hat");
  hatButton.hidden = owned !== 0;
  hero.wears = owned > 0 ? "hat" : null;
}
```

## Good to know

- **The game never sees money.** Players pay in a window of Spawn's, and Spawn does not tell what has become of it. So
  look at `owned` again and again, not only after `buy()`. Something may also be bought in another window.
- **Do not write down what somebody owns.** Spawn knows it, on every device.
- `null` is not 0. Wait before you offer something that the player may have already.
- **A press** is `onclick`, `pointerdown`, `pointerup` or `keydown`, and only the time while your listener runs. After
  an `await` or in `requestAnimationFrame` it is over. Games that draw their own buttons and look at the mouse once in a
  frame have to remember which button is under it, and call `buy()` in a listener.
- `once: true`, which is the default, sells a thing to each player once. With `once: false` they can buy it again.
- The builders of a game get everything for nothing, says Spawn.
- Everybody's own device says what its player owns. Do not let others lose something because of it: see
  [Who decides](multiplayer.md#who-decides).

## Where the price is

Spawn reads the names and prices in `world.config.yaml`, not in your settings. The packer writes that file when there is
none. If there is one, it is yours, and the packer tells you which lines are missing or have another price:

```yaml
sell:
  hat: { name: "Straw hat", price: 20, once: true }
  tea: { name: "Cup of tea", price: 5 }
```

## Trying it

In the [stand](testing.md#the-stand) a window with the same buttons opens, and **nothing is paid**. What has been
"bought" is kept by your browser, by the name of the player. `?player=` without a name plays as a guest.

This part of the bridge was made after Spawn's own reference and tried in the stand only: nobody has bought anything
through it on Spawn yet. Buy something in your build room before you count on it.
