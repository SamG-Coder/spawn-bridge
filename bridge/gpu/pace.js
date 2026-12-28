// How many pixels are worked out for each picture. A slower card gets fewer, and the display shows them enlarged. Text
// and buttons are Spawn's boxes and stay sharp.
//
// Nothing tells how long the card works, only how long it is from picture to picture. So going down is by numbers, and
// going up again is a try: from time to time, later each time it fails. Fewer pixels help only where the card is slow
// and not the page, so whoever counts the work of the page says so.

/** Widths of the inner picture as shares of the display. */
const WIDTHS = [1, 0.9, 0.8, 0.71, 0.6, 0.5, 0.42, 0.35];
/** Of the time for a whole picture, what is the same for any size. */
const SAME = 0.06;
/** With fewer pixels than this, only as much is taken away as half the pictures a second need. */
const HALVES = 0.75;
/** Milliseconds over which pictures are counted, and before that after each change. */
const COUNTED = 1000;
const SETTLES = 400;
/** Milliseconds for a picture: more than this is slow, and this is wanted, before HALVES and from there on. */
const SLOW = [18, 36];
const WANTED = [16, 33];
/** While files still come, much of the time is work of the page and not of the card. Then only this is slow. */
const BUSY = 40;
/**
 * From this share of the time on, the work of the page is what takes so long, and then fewer pixels do not help. What
 * is left is the way of a picture through engine and browser, on Spawn 21 to 25 ms beside a page that works for 50:
 * only if it is more than so many milliseconds a picture, the card is slow as well.
 */
const OWNED = 0.5;
const BESIDE = 40;
/** A longer gap comes from loading, unless one follows another. The longest few of all pictures do not count either. */
const GAP = 250;
const ROW = 3;
const ODD = 0.05;
/** A gap like this is never a picture: the browser wakes a page that nobody sees once a second. */
const ASLEEP = 900;
/** Going down has to bring at least this share of what it should. Else something other than the card is slow. */
const HELPS = 0.4;
/** Milliseconds until something is tried again, first and at most. */
const AGAIN = 20_000;
const LATEST = 600_000;

export class Pace {
  level = 0;
  #widths;
  #lean;
  #left;
  #last = NaN;
  #takes = [];
  #sum = 0;
  /** How long the page itself has worked in all that. */
  #owned = 0;
  /** Long gaps one after another. */
  #gaps = 0;
  /** Nothing counts before this moment. */
  #from = 0;
  /**
   * What was before the last step, while nobody knows yet whether it was right: { level, mean, rest }. `rest` is how
   * much of the mean is not the work of the page.
   */
  #before = null;
  /** The level from which the last step down did not help. */
  #stays = 0;
  /** When the next try up, or down after one that did not help, may come, and how long the one after that waits. */
  #next = 0;
  #waits = AGAIN;

  /**
   * `widths` begin with 1 and become less. A renderer that can also leave work out for each pixel says at which of
   * them: `lean` has a number for each width, and `left` the share of the work that is left for each of these numbers,
   * as in `{ widths: [1, 0.7, 0.5], lean: [0, 0, 1], left: [1, 0.6] }`.
   */
  constructor({ widths = WIDTHS, lean = widths.map(() => 0), left = [1] } = {}) {
    this.#widths = widths;
    this.#lean = lean;
    this.#left = left;
  }

  /** How much is to be left out for each pixel now. */
  get lean() {
    return this.#lean[this.level];
  }

  /** The size of the inner picture for a display, [width, height]. */
  size(display) {
    return display.map((it) => Math.max(Math.round(it * this.#widths[this.level]), 1));
  }

  /** The time for a picture of a level as a share of that for a whole one. */
  costs(level = this.level) {
    return SAME + (1 - SAME) * this.#widths[level] ** 2 * this.#left[this.#lean[level]];
  }

  /**
   * A picture is drawn at this moment, in milliseconds.
   *
   * - `hides`: the view moves, so nobody sees that the picture begins anew with another size.
   * - `loads`: files still come.
   * - `own`: milliseconds that the page has worked since the last picture, if somebody has counted them.
   */
  ticks(now, { hides = true, loads = false, own = 0 } = {}) {
    const took = now - this.#last;
    this.#last = now;
    this.#gaps = took < GAP ? 0 : this.#gaps + 1;
    if (!(took < ASLEEP) || (this.#gaps > 0 && this.#gaps < ROW)) return this.#begins(now);
    if (now < this.#from) return undefined;
    this.#takes.push(took);
    this.#sum += took;
    this.#owned += own;
    if (this.#sum < COUNTED) return undefined;
    const page = this.#owned / this.#takes.length;
    const all = this.#takes.sort((a, b) => a - b).slice(0, -Math.ceil(ODD * this.#takes.length));
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    const rest = Math.max(mean - page, 0);
    const slow = this.#limit(this.level, SLOW);
    this.#begins(now);
    if (page > OWNED * mean && rest < BESIDE && mean > slow) return this.#leaves(rest, now);
    if (this.#isWrong(mean, rest)) return this.#returns(now);
    if (mean > Math.max(slow, loads ? BUSY : 0)) return this.#slow(mean, rest, now);
    return this.#fast(mean, now, hides);
  }

  #limit(level, [whole, half]) {
    return this.#widths[level] > HALVES ? whole : half;
  }

  #begins(now, settles = 0) {
    this.#takes = [];
    this.#sum = 0;
    this.#owned = 0;
    this.#from = now + settles;
  }

  #goes(level, now) {
    this.level = level;
    this.#begins(now, SETTLES);
  }

  /** Whether the last step has not brought what it was for. */
  #isWrong(mean, rest) {
    const before = this.#before;
    if (!before) return false;
    if (this.level < before.level) return mean > this.#limit(this.level, SLOW);
    // Slower than before with less to do: there is more to draw than when that was counted, so the two do not compare.
    if (mean > before.mean) return false;
    return mean > SLOW[0] && !this.#helps(rest);
  }

  /** Whether what lies beside the work of the page has become less, as it should. */
  #helps(rest) {
    const { level, rest: was } = this.#before;
    return 1 - rest / was >= HELPS * (1 - this.costs() / this.costs(level));
  }

  /** It is not the card that is slow now. A step down that was only tried is taken back, unless it has helped. */
  #leaves(rest, now) {
    if (this.#before?.level < this.level && !this.#helps(rest)) this.#returns(now);
    this.#before = null;
  }

  #returns(now) {
    if (this.#before.level < this.level) this.#stays = this.#before.level;
    this.#goes(this.#before.level, now);
    this.#before = null;
    this.#next = now + this.#waits;
    this.#waits = Math.min(2 * this.#waits, LATEST);
  }

  /** The first level from there on that is quick enough, going by how long this one takes. */
  #enough(mean) {
    const fits = (i) => (mean * this.costs(i)) / this.costs() <= this.#limit(i, WANTED);
    const found = this.#widths.findIndex((_, i) => i > this.level && fits(i));
    return found < 0 ? this.#widths.length - 1 : found;
  }

  #slow(mean, rest, now) {
    const { level } = this;
    const isFirst = !this.#before;
    this.#before = null;
    const hasToWait = isFirst && [0, this.#stays].includes(level) && now < this.#next;
    if (hasToWait || level === this.#widths.length - 1) return;
    this.#before = { level, mean, rest };
    this.#next = now + this.#waits;
    this.#goes(this.#enough(mean), now);
  }

  #fast(mean, now, hides) {
    const { level } = this;
    this.#before = null;
    if (level === 0 || now < this.#next || !hides) return;
    // Where the display does not wait for the card, the numbers tell that it would be too slow.
    const next = (mean * this.costs(level - 1)) / this.costs();
    if (mean > SLOW[0] && next > this.#limit(level - 1, SLOW)) return;
    this.#before = { level, mean };
    this.#goes(level - 1, now);
  }
}
