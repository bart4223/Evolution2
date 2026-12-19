// One shared animation loop for all habitat windows. It only runs while some window wants frames
// (running, or has something new to draw).

export interface Tickable {
  /** Called once per animation frame with the frame time in milliseconds. */
  frame(now: number): void;
  wantsFrame(): boolean;
}

export class Ticker {
  private items = new Set<Tickable>();
  private handle = 0;

  add(item: Tickable): void {
    this.items.add(item);
    this.request();
  }

  remove(item: Tickable): void {
    this.items.delete(item);
  }

  /** Makes sure the loop runs for the next frame. */
  request(): void {
    if (this.handle === 0) this.handle = requestAnimationFrame(this.loop);
  }

  private loop = (now: number): void => {
    this.handle = 0;
    let again = false;
    for (const item of Array.from(this.items)) {
      item.frame(now);
      if (item.wantsFrame()) again = true;
    }
    if (again) this.request();
  };
}
