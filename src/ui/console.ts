// The console docked at the bottom: log, input line with a grey inline suggestion,
// Tab completion and a history on the arrow keys. What a command does is not its business.

import type { CompletionContext } from "../core/index.ts";
import { complete, suggest } from "../core/index.ts";

export type LogKind = "in" | "out" | "err" | "sys";

const MAX_LINES = 1000;
const MAX_HISTORY = 100;

export interface ConsoleHooks {
  /** Runs a typed line. */
  run(line: string): void | Promise<void>;
  /** What the completion needs to know right now. */
  context(): CompletionContext;
}

export class ConsoleView {
  private logEl: HTMLElement;
  private input: HTMLInputElement;
  private ghost: HTMLElement;
  private root: HTMLElement;
  private toggleBtn: HTMLElement;
  private lines: Array<{ kind: LogKind; text: string }> = [];
  private history: string[] = [];
  private cursor = -1;
  private hooks: ConsoleHooks;
  onToggle: ((open: boolean) => void) | null = null;

  constructor(root: HTMLElement, hooks: ConsoleHooks) {
    this.root = root;
    this.hooks = hooks;
    this.logEl = root.querySelector<HTMLElement>("#conLog") as HTMLElement;
    this.input = root.querySelector<HTMLInputElement>("#conInput") as HTMLInputElement;
    this.ghost = root.querySelector<HTMLElement>("#conGhost") as HTMLElement;
    this.toggleBtn = root.querySelector<HTMLElement>("#conToggle") as HTMLElement;

    this.input.addEventListener("input", () => this.updateGhost());
    this.input.addEventListener("keydown", (e) => this.key(e));
    this.input.addEventListener("blur", () => this.updateGhost());
    this.toggleBtn.addEventListener("click", () => this.setOpen(!this.isOpen));
    root.querySelector("#conClear")?.addEventListener("click", () => this.clear());
    this.updateGhost();
  }

  get isOpen(): boolean {
    return !this.root.classList.contains("closed");
  }

  setOpen(open: boolean): void {
    this.root.classList.toggle("closed", !open);
    document.body.classList.toggle("con-closed", !open);
    this.toggleBtn.textContent = open ? "Hide" : "Show";
    if (open) this.logEl.scrollTop = this.logEl.scrollHeight;
    this.onToggle?.(open);
  }

  focus(): void {
    if (!this.isOpen) this.setOpen(true);
    this.input.focus();
  }

  print(text: string, kind: LogKind = "out"): void {
    for (const line of text.split("\n")) {
      this.lines.push({ kind, text: line });
      const el = document.createElement("div");
      el.className = `l ${kind}`;
      el.textContent = kind === "in" ? `> ${line}` : line;
      this.logEl.append(el);
    }
    while (this.lines.length > MAX_LINES) {
      this.lines.shift();
      this.logEl.firstChild?.remove();
    }
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  clear(): void {
    this.lines = [];
    this.logEl.replaceChildren();
  }

  /** The log as plain text for saving. */
  text(): string {
    return this.lines.map((l) => (l.kind === "in" ? `> ${l.text}` : l.kind === "err" ? `! ${l.text}` : l.text)).join("\n") + "\n";
  }

  get lineCount(): number {
    return this.lines.length;
  }

  // ---- input ----

  private updateGhost(): void {
    const value = this.input.value;
    const s = suggest(value, this.hooks.context());
    this.ghost.replaceChildren();
    const typed = document.createElement("span");
    typed.className = "typed";
    typed.textContent = value;
    const sug = document.createElement("span");
    sug.className = s.accepts ? "sug accepts" : "sug";
    sug.textContent = s.text;
    this.ghost.append(typed, sug);
  }

  private key(e: KeyboardEvent): void {
    const ctx = this.hooks.context();
    if (e.key === "Enter") {
      e.preventDefault();
      const line = this.input.value;
      this.input.value = "";
      this.cursor = -1;
      this.updateGhost();
      if (line.trim() === "") return;
      if (this.history[this.history.length - 1] !== line) this.history.push(line);
      if (this.history.length > MAX_HISTORY) this.history.shift();
      this.print(line, "in");
      void Promise.resolve(this.hooks.run(line));
    } else if (e.key === "Tab") {
      e.preventDefault();
      const r = complete(this.input.value, ctx);
      if (r.line !== this.input.value) this.input.value = r.line;
      else if (r.options.length > 1) this.print(r.options.join("  "), "sys");
      else if (r.options.length === 0) {
        const s = suggest(this.input.value, ctx);
        if (s.accepts) this.input.value += s.text;
      }
      this.updateGhost();
    } else if (e.key === "ArrowRight" && this.input.selectionStart === this.input.value.length && this.input.selectionEnd === this.input.value.length) {
      const s = suggest(this.input.value, ctx);
      if (s.accepts) {
        e.preventDefault();
        this.input.value += s.text;
        this.updateGhost();
      }
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (this.history.length === 0) return;
      e.preventDefault();
      if (e.key === "ArrowUp") this.cursor = this.cursor < 0 ? this.history.length - 1 : Math.max(0, this.cursor - 1);
      else this.cursor = this.cursor < 0 ? -1 : this.cursor + 1 >= this.history.length ? -1 : this.cursor + 1;
      this.input.value = this.cursor < 0 ? "" : (this.history[this.cursor] as string);
      this.updateGhost();
    } else if (e.key === "Escape") {
      this.input.value = "";
      this.cursor = -1;
      this.updateGhost();
    }
  }
}
