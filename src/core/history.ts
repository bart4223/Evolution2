// Step back and forward: a bounded stack of snapshots before and after the present.

import type { HabitatSnapshot } from "./habitat.ts";

/** About this many bytes of snapshots per habitat at most. */
const BUDGET_BYTES = 48_000_000;
const MAX_STEPS = 1000;

export function historyCapacity(cells: number): number {
  return Math.max(10, Math.min(MAX_STEPS, Math.floor(BUDGET_BYTES / Math.max(1, cells * 9))));
}

export class History {
  private past: HabitatSnapshot[] = [];
  private future: HabitatSnapshot[] = [];
  readonly capacity: number;

  constructor(capacity: number) {
    this.capacity = Math.max(1, Math.floor(capacity));
  }

  get canBack(): boolean {
    return this.past.length > 0;
  }

  get canForward(): boolean {
    return this.future.length > 0;
  }

  /** How many steps can be taken back. */
  get depth(): number {
    return this.past.length;
  }

  /** The state before something new happens: a step or an edit. What could have been redone is gone. */
  record(before: HabitatSnapshot): void {
    this.past.push(before);
    if (this.past.length > this.capacity) this.past.shift();
    this.future = [];
  }

  /** Takes a step back: gives the state to restore, and keeps `now` for going forward again. */
  back(now: HabitatSnapshot): HabitatSnapshot | undefined {
    const s = this.past.pop();
    if (s) this.future.push(now);
    return s;
  }

  /** Goes forward again along what was taken back, if anything is left. */
  forward(now: HabitatSnapshot): HabitatSnapshot | undefined {
    const s = this.future.pop();
    if (s) this.past.push(now);
    return s;
  }

  /** Forgets the redo part only (something was changed that cannot be replayed). */
  cut(): void {
    this.future = [];
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}
