// A stall that sells two things for Spoins. In a plain browser there is no shop, and it says so.

const shop = window.host?.shop;
const at = (id) => document.getElementById(id);

const lineFor = ({ id, name, price }) => {
  const line = document.createElement("li");
  line.innerHTML = `<span></span> <button>Buy ${name} for ${price}</button>`;
  line.querySelector("button").onclick = () => shop.buy(id);
  return line;
};

const lines = (shop?.things() ?? []).map((thing) => at("stall").appendChild(lineFor(thing)));
if (!shop) at("stall").textContent = "Nothing is sold here.";
at("join").hidden = !shop?.isGuest();
at("join").onclick = () => shop.signIn();

let presses = 0;
document.addEventListener("pointerdown", () => (at("presses").textContent = `${(presses += 1)} presses`));

/** What belongs to the player can change at any time, also in another window. */
requestAnimationFrame(function look() {
  shop?.things().forEach(({ name, owned }, index) => {
    lines[index].querySelector("span").textContent = `${name}: you have ${owned}.`;
  });
  requestAnimationFrame(look);
});
