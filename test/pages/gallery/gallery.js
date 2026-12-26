// Lets the controls of the gallery say what happens to them.

const at = (selector) => document.querySelector(selector);
let presses = 0;

at("#volume").addEventListener("input", ({ target }) => (at("#shown").textContent = target.value));
at("#tick").addEventListener("change", ({ target }) => (at("#ticked").textContent = target.checked ? "yes" : "no"));
at("#field").addEventListener("input", ({ target }) => (at("#echo").textContent = target.value));
at("#off").onclick = () => (at("#off").textContent = "wrong");
at("#count").onmouseenter = () => (at("#over").textContent = "yes");
at("#count").onclick = () => {
  presses += 1;
  at("#count").textContent = `Pressed ${presses}`;
  localStorage.setItem("presses", String(presses));
};
window.addEventListener("keydown", ({ code }) => (at("#key").textContent = code));
at("#kept").textContent = localStorage.getItem("presses") ?? "nothing";
document.body.dataset.ready = "yes";
