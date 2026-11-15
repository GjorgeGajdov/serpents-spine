/** The balance's tunable numbers (see constants/run.ts). */
export interface BalanceSettings {
  SPEED_RUN: number;
  BALANCE_TIP: number;
  BALANCE_GUST: number;
  BALANCE_SLOPE: number;
  BALANCE_PUSH: number;
  BALANCE_DAMP: number;
  BALANCE_SPEED_POWER: number;
}

/**
 * The player's balance on the serpent's back: -1 (falling left) to 1 (falling right), 0 centred. It moves like a
 * body standing on something round and alive:
 * - off-centre, it tips further, faster the further it is (unstable, like balancing on a ball);
 * - the serpent's movement shoves it about, in an uneven rhythm that never quite repeats, harder the more the
 *   serpent moves (calm at its tail, wild at its head);
 * - where the serpent banks into a turn, its tilted back pulls the player toward the low side;
 * - A and D push back.
 * The faster the run, the stronger the tipping and the gusts: slowing down steadies it. At either end, the player
 * falls (see Runner).
 */
export class Balance {
  /** Where the balance is (-1 to 1) and how fast it is moving (a second). */
  value = 0;
  /** How fast it is moving, a second (positive: toward the right). */
  rate = 0;
  /** The gusts' clock: it runs with the run, so the shoves come as the player covers ground. */
  private gustClock = 0;

  constructor(private settings: BalanceSettings) {}

  /**
   * Move it on by `dt` seconds, at `speed` metres a second, on a back banked by `roll` radians (positive tips the
   * right side down) and moving as strongly as `motion` (the serpent's: 1 is its middle strength), with `push`
   * from the keys (-1 left, 1 right). Returns true if the player has fallen.
   */
  update(
    dt: number,
    speed: number,
    roll: number,
    motion: number,
    push: number,
  ): boolean {
    const s = this.settings;
    const pace = (Math.max(0, speed) / s.SPEED_RUN) ** s.BALANCE_SPEED_POWER;
    this.gustClock += dt * (0.6 + 0.4 * Math.min(2, speed / s.SPEED_RUN));
    const t = this.gustClock;
    // Three uneven rhythms: their sum hardly repeats.
    const gust =
      (Math.sin(t * 1.31) +
        0.65 * Math.sin(t * 2.93 + 1.1) +
        0.45 * Math.sin(t * 5.17 + 2.3)) /
      2.1;
    const accel =
      s.BALANCE_TIP * pace * this.value +
      s.BALANCE_GUST * pace * motion * gust +
      s.BALANCE_SLOPE * roll +
      s.BALANCE_PUSH * push -
      s.BALANCE_DAMP * this.rate;
    this.rate += accel * dt;
    this.value += this.rate * dt;
    if (Math.abs(this.value) >= 1) {
      this.value = Math.sign(this.value);
      return true;
    }
    return false;
  }

  /** Back to the centre, still (after a fall). */
  reset() {
    this.value = 0;
    this.rate = 0;
  }
}
