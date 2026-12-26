// The lanterns of everybody else in the room. In a plain browser there is no room, and nobody else.

/** Set by spawn-bridge when the game runs on Spawn: see docs/multiplayer.md. */
const room = window.host?.room;

/** Tells the others where our lantern is, as shares of the display. */
export function showLantern(x, y) {
  room?.show(new Uint8Array(new Float32Array([x, y]).buffer));
}

export function paintFriends(pen, width, height) {
  if (!room) return;
  for (const { id, name } of room.people()) {
    const bytes = id === room.me() ? null : room.look(id);
    if (!bytes) continue;
    const [x, y] = new Float32Array(bytes.slice().buffer);
    pen.strokeStyle = "#8fd3ff";
    pen.lineWidth = 2;
    pen.beginPath();
    pen.arc(x * width, y * height, 14, 0, 2 * Math.PI);
    pen.stroke();
    pen.fillStyle = "#8fd3ff";
    pen.font = "14px sans-serif";
    pen.textAlign = "center";
    pen.fillText(name, x * width, y * height - 22);
  }
}
