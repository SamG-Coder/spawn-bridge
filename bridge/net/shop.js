// Things for sale for Spoins, the money of Spawn, as `docs/shop.md` describes them to games.
//
// The window in which players pay is Spawn's own. The game opens it, and Spawn says later what belongs to them. Nobody
// tells what has become of the window.

/** `goods` are the things of the settings: `{ name, price }` by the names that the game uses for them. */
export const openShop = (goods) => ({
  /**
   * Everything that is for sale. `owned` says how many of it the player has bought, or null as long as Spawn has not
   * said. It is up to date at every call: things may be bought in another window, too.
   */
  things() {
    const bought = Array.isArray(me?.owns) ? me.owns : null;
    return Object.entries(goods).map(([id, { name, price }]) => {
      return { id, name, price, owned: bought && bought.filter((one) => one === id).length };
    });
  },

  /** Whether somebody plays without an account. Nothing can be bought for good then. */
  isGuest: () => Boolean(me?.guest),

  /** Opens the window in which the player can buy a thing. Works only while a press is being handled. */
  buy(id) {
    if (!Object.hasOwn(goods, id)) throw new RangeError(`"${id}" is not for sale`);
    open(`spawn:buy/${id}`);
  },

  /** Opens the window in which guests get an account, or use the one they have. Works only during a press as well. */
  signIn: () => open("spawn:signin"),
});
