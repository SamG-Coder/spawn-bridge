// The fireflies: where they are, where they go, and how they are painted.

const TURN = 2.4;

const between = (least, most) => least + Math.random() * (most - least);

export class Swarm {
  /** `chance` says where the flies begin: a number from 0 to 1 for each question. */
  constructor(count, { speed }, chance) {
    this.speed = speed;
    this.flies = Array.from({ length: count }, (_, index) => ({
      x: chance(index),
      y: chance(index * index),
      heading: 2 * Math.PI * chance(index + count),
      phase: 2 * Math.PI * chance(index + 2 * count),
    }));
  }

  move(seconds, width, height) {
    for (const fly of this.flies) {
      fly.heading += between(-TURN, TURN) * seconds;
      fly.phase += seconds * 3;
      // They come back in on the other side.
      fly.x = (fly.x + (Math.cos(fly.heading) * this.speed * seconds) / width + 1) % 1;
      fly.y = (fly.y + (Math.sin(fly.heading) * this.speed * seconds) / height + 1) % 1;
    }
  }

  /** Takes away every fly that is near a place. Returns how many there were. */
  catchNear(x, y, reach, width, height) {
    const before = this.flies.length;
    this.flies = this.flies.filter((fly) => Math.hypot(fly.x * width - x, fly.y * height - y) > reach);
    return before - this.flies.length;
  }

  paint(pen, width, height) {
    for (const { x, y, phase } of this.flies) {
      const glow = 0.55 + 0.45 * Math.sin(phase);
      const light = pen.createRadialGradient(x * width, y * height, 0, x * width, y * height, 16);
      light.addColorStop(0, `rgba(255, 232, 150, ${glow})`);
      light.addColorStop(1, "rgba(255, 215, 106, 0)");
      pen.fillStyle = light;
      pen.fillRect(x * width - 16, y * height - 16, 32, 32);
    }
  }
}
