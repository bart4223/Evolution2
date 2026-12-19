// Turns elapsed time into a whole number of generation steps, so that the simulation speed does
// not depend on the frame rate of the screen.

export class Pacer {
  /** Generations per second. */
  rate: number;
  /** At most this many steps per call, so a slow frame or a hidden tab cannot cause a burst. */
  readonly maxPerCall: number;
  private last: number | null = null;
  private carry = 0;

  constructor(rate: number, maxPerCall = 8) {
    this.rate = rate;
    this.maxPerCall = maxPerCall;
  }

  /** Call when the simulation starts running. */
  start(now: number): void {
    this.last = now;
    this.carry = 0;
  }

  /** Number of steps due at time `now` (milliseconds). The first call after start() gives 0. */
  advance(now: number): number {
    if (this.last === null) {
      this.start(now);
      return 0;
    }
    const dt = Math.max(0, now - this.last);
    this.last = now;
    this.carry += (dt * this.rate) / 1000;
    let n = Math.floor(this.carry);
    this.carry -= n;
    if (n > this.maxPerCall) {
      n = this.maxPerCall;
      this.carry = 0;
    }
    return n;
  }

  stop(): void {
    this.last = null;
    this.carry = 0;
  }
}
