// The workspace holds movable panels (windows), like in Classify.

export class Workspace {
  readonly root: HTMLElement;
  private z = 10;
  private last: HTMLElement | null = null;
  /** Called when a panel was added, moved or removed. */
  onChange: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  /** Adds a panel, makes its header the drag handle and places it. */
  add(panel: HTMLElement, handle: HTMLElement): void {
    panel.style.zIndex = String(++this.z);
    this.root.appendChild(panel);
    this.place(panel);
    panel.addEventListener("pointerdown", () => this.raise(panel));
    let dx = 0;
    let dy = 0;
    let dragging = false;
    handle.addEventListener("pointerdown", (e) => {
      if ((e.target as HTMLElement).closest("button, input, select")) return;
      dragging = true;
      handle.classList.add("dragging");
      handle.setPointerCapture(e.pointerId);
      dx = e.clientX - panel.offsetLeft;
      dy = e.clientY - panel.offsetTop;
      e.preventDefault();
    });
    handle.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      panel.style.left = `${Math.max(0, e.clientX - dx)}px`;
      panel.style.top = `${Math.max(0, e.clientY - dy)}px`;
      this.fit();
    });
    const end = (): void => {
      if (dragging) this.onChange?.();
      dragging = false;
      handle.classList.remove("dragging");
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    this.last = panel;
  }

  /** Brings the panel in front of the others. */
  raise(panel: HTMLElement): void {
    panel.style.zIndex = String(++this.z);
  }

  contains(panel: HTMLElement): boolean {
    return this.root.contains(panel);
  }

  remove(panel: HTMLElement): void {
    if (this.last === panel) this.last = null;
    panel.remove();
    this.fit();
  }

  /**
   * Puts a new panel to the right of the previous one when it fits in the workspace width,
   * otherwise in a new row below everything.
   */
  private place(panel: HTMLElement): void {
    const gap = 16;
    const width = this.root.clientWidth;
    let x = 0;
    let y = 0;
    const prev = this.last;
    if (!prev || !this.root.contains(prev)) {
      // the previous panel is gone: start a new row below the others, never on top of them
      const others = Array.from(this.root.children).filter((el) => el !== panel);
      if (others.length > 0) y = this.bottom(panel) + gap;
    } else {
      const right = prev.offsetLeft + prev.offsetWidth + gap;
      if (right + panel.offsetWidth <= width) {
        x = right;
        y = prev.offsetTop;
      } else {
        y = this.bottom(panel) + gap;
      }
    }
    panel.style.left = `${x}px`;
    panel.style.top = `${y}px`;
    this.fit();
  }

  private bottom(except?: HTMLElement): number {
    let b = 0;
    for (const el of Array.from(this.root.children) as HTMLElement[]) {
      if (el === except) continue;
      b = Math.max(b, el.offsetTop + el.offsetHeight);
    }
    return b;
  }

  /** Keeps the workspace tall enough for all panels so the page can scroll. */
  fit(): void {
    this.root.style.minHeight = `${Math.max(400, this.bottom() + 24)}px`;
  }
}
