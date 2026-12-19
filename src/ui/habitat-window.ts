import type { Biotope, Habitat, ProcessSpec, WindowState } from "../core/index.ts";
import {
  BIOTOPE_FORMAT,
  BIOTOPE_VERSION,
  captureBiotope,
  COLONIES,
  createHabitat,
  DEFAULT_COLOR,
  findColony,
  MAX_SIZE,
  MAX_SNAPSHOT_CELLS,
  NAMED_COLORS,
  Pacer,
  parseRule,
  processName,
  ruleOf,
  SAMPLES,
} from "../core/index.ts";
import { h, option } from "./dom.ts";
import type { Ghost } from "./render.ts";
import { drawHabitat, effectiveCell } from "./render.ts";
import type { Tickable, Ticker } from "./ticker.ts";
import type { Workspace } from "./workspace.ts";

/** Colors offered for creatures and colonies placed by hand. */
const COLORS: ReadonlyArray<{ id: string; label: string; value: number | undefined }> = [
  { id: "auto", label: "Auto", value: undefined },
  ...Object.entries(NAMED_COLORS).map(([id, value]) => ({ id, label: id.charAt(0).toUpperCase() + id.slice(1), value })),
];

export interface WindowHost {
  ticker: Ticker;
  workspace: Workspace;
  message(text: string, bad?: boolean): void;
  closed(w: HabitatWindow): void;
  /** Opens the biotope in the editor. */
  edit(b: Biotope): void;
  /** Saves the biotope as a file. */
  save(b: Biotope): void;
  /** Something worth remembering changed (window opened, closed, edited, moved). */
  changed(): void;
  /** The window was clicked: it becomes the current one for the console commands. */
  focused(w: HabitatWindow): void;
}

/** An empty biotope of the given size: the start of a new, blank habitat. */
export function blankBiotope(width: number, height: number, name = "Blank"): Biotope {
  return {
    format: BIOTOPE_FORMAT,
    version: BIOTOPE_VERSION,
    name,
    width,
    height,
    process: { type: "life" },
    edge: "bounded",
    colonies: [],
    cells: [],
  };
}

export function clampSize(n: number): number {
  return Math.max(3, Math.min(MAX_SIZE, Math.round(Number.isFinite(n) ? n : 80)));
}

const prefersDark = (): boolean => window.matchMedia("(prefers-color-scheme: dark)").matches;

/** One habitat in its own movable window. */
export class HabitatWindow implements Tickable {
  readonly id: number;
  readonly panel: HTMLElement;
  habitat: Habitat;
  source: Biotope;
  running = false;
  zoom = 7;
  grid = true;
  private process: ProcessSpec;
  private pacer = new Pacer(10);
  private dirty = true;
  private tool = "";
  private hover: { x: number; y: number } | null = null;
  private dragMode: "add" | "remove" | null = null;
  private lastCell = "";
  private host: WindowHost;

  private title: HTMLElement;
  private subtitle: HTMLElement;
  private canvas: HTMLCanvasElement;
  private counts: HTMLElement;
  private startBtn: HTMLButtonElement;
  private stepBtn: HTMLButtonElement;
  private speedLabel: HTMLElement;
  private processSel: HTMLSelectElement;
  private ruleInput: HTMLInputElement;
  private edgeSel: HTMLSelectElement;
  private colorSel: HTMLSelectElement;
  private speedInput!: HTMLInputElement;
  private zoomInput!: HTMLInputElement;
  private gridBox!: HTMLInputElement;

  constructor(id: number, source: Biotope, host: WindowHost) {
    this.id = id;
    this.host = host;
    this.source = source;
    this.habitat = createHabitat(source);
    this.process = source.process;

    this.title = h("span", { class: "pt", textContent: `Habitat ${id}` });
    this.subtitle = h("span", { class: "ps" });
    const closeBtn = h("button", { class: "px", textContent: "×", title: "Close", "data-role": "close" });
    const header = h("div", { class: "ph" }, this.title, this.subtitle, closeBtn);

    this.startBtn = h("button", { textContent: "Start", "data-role": "start" });
    this.stepBtn = h("button", { textContent: "Step", "data-role": "step" });
    const clearBtn = h("button", { textContent: "Clear", "data-role": "clear" });
    const resetBtn = h("button", { textContent: "Reset", title: "Back to the biotope this window was opened with", "data-role": "reset" });
    const editBtn = h("button", { textContent: "Edit…", title: "Open the biotope this window was opened with in the editor", "data-role": "edit" });
    const saveBtn = h("button", { textContent: "Save…", title: "Save the creatures as they are now to a JSON file", "data-role": "save" });

    const speed = (this.speedInput = h("input", { type: "range", min: 1, max: 60, value: 10, "data-role": "speed" }));
    this.speedLabel = h("span", { class: "val", textContent: "10/s" });
    const zoom = (this.zoomInput = h("input", { type: "range", min: 2, max: 24, value: this.zoom, "data-role": "zoom" }));
    const gridBox = (this.gridBox = h("input", { type: "checkbox", checked: true, "data-role": "grid" }));

    this.processSel = h("select", { "data-role": "process" });
    this.processSel.append(option("life", "Game of Life"), option("modulo2", "ModuloTwo"), option("rule", "Rule…"));
    this.ruleInput = h("input", { type: "text", value: "B3/S23", size: 9, title: "Birth/Survival, e.g. B36/S23", hidden: true, "data-role": "rule" });
    this.edgeSel = h("select", { "data-role": "edge" });
    this.edgeSel.append(option("bounded", "bounded"), option("torus", "torus"));
    const sampleSel = h("select", { "data-role": "sample" });
    sampleSel.append(option("", "Load sample…"));
    for (const s of SAMPLES) sampleSel.append(option(s.name, s.name));

    const toolSel = h("select", { "data-role": "tool" });
    toolSel.append(option("", "Creature"));
    for (const c of COLONIES) if (c.id !== "Simple") toolSel.append(option(c.id, `${c.label} (${c.points.length})`));
    this.colorSel = h("select", { "data-role": "color" });
    for (const c of COLORS) this.colorSel.append(option(c.id, c.label));

    this.canvas = h("canvas", { class: "chart", "data-role": "canvas" });
    const viewport = h("div", { class: "viewport" }, this.canvas);
    this.counts = h("div", { class: "counts", "data-role": "counts" });

    const row = (...items: Array<Node | string>): HTMLElement => h("div", { class: "tools" }, ...items);
    const label = (text: string, ...items: Array<Node | string>): HTMLElement => h("label", {}, text, ...items);
    const body = h(
      "div",
      { class: "pb" },
      row(this.startBtn, this.stepBtn, clearBtn, resetBtn, editBtn, saveBtn, label("Speed", speed, this.speedLabel)),
      row(label("Zoom", zoom), label("Grid", gridBox), label("Process", this.processSel, this.ruleInput), label("Edge", this.edgeSel), sampleSel),
      row(label("Place", toolSel), label("Color", this.colorSel), h("span", { class: "hint", textContent: "Click places, ALT-click removes" })),
      viewport,
      this.counts,
    );
    this.panel = h("div", { class: "panel", "data-habitat": id }, header, body);

    // ---- events ----
    closeBtn.addEventListener("click", () => this.destroy());
    this.startBtn.addEventListener("click", () => this.setRunning(!this.running));
    this.stepBtn.addEventListener("click", () => this.stepOnce());
    clearBtn.addEventListener("click", () => this.clear());
    resetBtn.addEventListener("click", () => this.load(this.source));
    editBtn.addEventListener("click", () => this.host.edit(this.source));
    saveBtn.addEventListener("click", () => this.host.save(this.snapshot()));
    speed.addEventListener("input", () => this.setSpeed(Number(speed.value)));
    zoom.addEventListener("input", () => this.setZoom(Number(zoom.value)));
    gridBox.addEventListener("change", () => this.setGrid(gridBox.checked));
    this.processSel.addEventListener("change", () => void this.applyProcess());
    this.ruleInput.addEventListener("input", () => void this.applyProcess());
    this.edgeSel.addEventListener("change", () => {
      const problem = this.setEdge(this.edgeSel.value as "bounded" | "torus");
      this.host.message(problem ?? "", problem !== undefined);
    });
    sampleSel.addEventListener("change", () => {
      const s = SAMPLES.find((x) => x.name === sampleSel.value);
      sampleSel.value = "";
      if (s) this.load(s);
    });
    toolSel.addEventListener("change", () => {
      this.tool = toolSel.value;
      this.touch();
    });
    this.canvas.addEventListener("pointerdown", (e) => this.pointerDown(e));
    this.canvas.addEventListener("pointermove", (e) => this.pointerMove(e));
    this.canvas.addEventListener("pointerup", () => this.endDrag());
    this.canvas.addEventListener("pointercancel", () => this.endDrag());
    this.canvas.addEventListener("pointerleave", () => {
      if (this.hover) {
        this.hover = null;
        this.redraw();
      }
    });
    this.panel.addEventListener("pointerdown", () => host.focused(this));

    this.syncControls();
    host.workspace.add(this.panel, header);
    host.ticker.add(this);
    host.focused(this);
  }

  // ---- state ----

  /** Replaces the habitat with the biotope (a new random scatter, a fresh start). */
  load(source: Biotope): void {
    this.setRunning(false);
    this.source = source;
    this.habitat = createHabitat(source);
    this.process = source.process;
    this.syncControls();
    this.host.message(`${source.name}${source.description ? ": " + source.description : ""}`);
    this.touch();
  }

  /** The creatures as they are now, as a biotope (for saving). */
  snapshot(): Biotope {
    return captureBiotope(this.habitat, this.source.name, this.process, this.source.description);
  }

  setRunning(on: boolean): void {
    if (on === this.running) return;
    this.running = on;
    this.startBtn.textContent = on ? "Stop" : "Start";
    this.stepBtn.disabled = on;
    if (on) this.pacer.start(performance.now());
    else this.pacer.stop();
    this.touch();
  }

  stepOnce(): void {
    this.habitat.step();
    this.touch();
  }

  /** Marks the window as needing a redraw, and as changed (worth remembering). */
  touch(): void {
    this.redraw();
    this.host.changed();
  }

  /** A redraw only, for things that are not worth remembering (the pointer moving). */
  private redraw(): void {
    this.dirty = true;
    this.host.ticker.request();
  }

  destroy(): void {
    this.setRunning(false);
    this.host.ticker.remove(this);
    this.host.workspace.remove(this.panel);
    this.host.closed(this);
    this.host.changed();
  }

  // ---- what the console and the page can ask of a window ----

  get speed(): number {
    return this.pacer.rate;
  }

  get processSpec(): ProcessSpec {
    return this.process;
  }

  setSpeed(n: number): void {
    const v = Math.max(1, Math.min(60, Math.round(n)));
    this.pacer.rate = v;
    this.speedInput.value = String(v);
    this.speedLabel.textContent = `${v}/s`;
    this.host.changed();
  }

  setZoom(n: number): void {
    this.zoom = Math.max(2, Math.min(24, Math.round(n)));
    this.zoomInput.value = String(this.zoom);
    this.touch();
  }

  setGrid(on: boolean): void {
    this.grid = on;
    this.gridBox.checked = on;
    this.touch();
  }

  /** Switches the process. Returns the problem as text when the rule is not valid. */
  setProcess(spec: ProcessSpec): string | undefined {
    this.processSel.value = spec.type;
    if (spec.type === "rule" && spec.rule) this.ruleInput.value = spec.rule;
    return this.applyProcess();
  }

  /** Switches the edge. Returns the problem as text (e.g. a torus needs 3 x 3). */
  setEdge(edge: "bounded" | "torus"): string | undefined {
    try {
      this.habitat.edge = edge;
    } catch (e) {
      this.edgeSel.value = this.habitat.edge;
      return (e as Error).message;
    }
    this.edgeSel.value = edge;
    this.updateHeader();
    this.touch();
    return undefined;
  }

  clear(): void {
    this.habitat.clear();
    this.touch();
  }

  addCreature(x: number, y: number, color?: number): boolean {
    if (!this.habitat.inBounds(x, y)) return false;
    this.habitat.add(x, y, color ?? DEFAULT_COLOR);
    this.touch();
    return true;
  }

  removeCreature(x: number, y: number): boolean {
    if (!this.habitat.inBounds(x, y)) return false;
    const had = this.habitat.get(x, y) !== undefined;
    this.habitat.remove(x, y);
    this.touch();
    return had;
  }

  placeColony(id: string, x: number, y: number, color?: number): void {
    this.habitat.placeColony(id, x, y, color);
    this.touch();
  }

  /** How the window stands, for remembering it. The creatures are kept when there are not too many. */
  state(): WindowState {
    const s: WindowState = {
      source: this.source,
      x: this.panel.offsetLeft,
      y: this.panel.offsetTop,
      zoom: this.zoom,
      speed: this.speed,
      grid: this.grid,
    };
    if (this.habitat.stats.count <= MAX_SNAPSHOT_CELLS) s.snapshot = captureBiotope(this.habitat, this.source.name, this.process, this.source.description);
    return s;
  }

  /** Puts the window back as it was remembered. */
  restore(w: WindowState): void {
    if (w.snapshot) {
      this.habitat = createHabitat(w.snapshot);
      this.process = w.snapshot.process;
    }
    this.panel.style.left = `${w.x}px`;
    this.panel.style.top = `${w.y}px`;
    this.setSpeed(w.speed);
    this.setZoom(w.zoom);
    this.setGrid(w.grid);
    this.syncControls();
    this.host.workspace.fit();
    this.touch();
  }

  // ---- Tickable ----

  frame(now: number): void {
    if (this.running) {
      const n = this.pacer.advance(now);
      for (let i = 0; i < n; i++) this.habitat.step();
      if (n > 0) this.dirty = true;
    }
    if (this.dirty) this.draw();
  }

  wantsFrame(): boolean {
    return this.running || this.dirty;
  }

  // ---- drawing ----

  private draw(): void {
    this.dirty = false;
    const hab = this.habitat;
    const cell = effectiveCell(this.zoom, hab.width, hab.height);
    let ghost: Ghost | null = null;
    if (this.tool !== "" && this.hover) {
      const def = findColony(this.tool);
      if (def) ghost = { points: def.points, x: this.hover.x, y: this.hover.y };
    }
    drawHabitat(this.canvas, hab, { cell, grid: this.grid, dark: prefersDark(), dpr: window.devicePixelRatio || 1 }, ghost);
    const s = hab.stats;
    this.counts.textContent = `Generation ${s.generation} · Creatures ${s.count} · Max creatures ${s.maxCount} · Max age ${s.maxAge}`;
  }

  // ---- controls ----

  private syncControls(): void {
    const p = this.process;
    this.processSel.value = p.type;
    this.ruleInput.hidden = p.type !== "rule";
    this.ruleInput.classList.remove("bad");
    if (p.type === "rule" && p.rule) this.ruleInput.value = p.rule;
    this.edgeSel.value = this.habitat.edge;
    this.stepBtn.disabled = this.running;
    this.updateHeader();
  }

  private updateHeader(): void {
    const hab = this.habitat;
    this.subtitle.textContent = `${this.source.name} · ${processName(this.process)} · ${hab.edge} · ${hab.width} × ${hab.height}`;
  }

  private applyProcess(): string | undefined {
    const type = this.processSel.value as ProcessSpec["type"];
    this.ruleInput.hidden = type !== "rule";
    let spec: ProcessSpec = { type };
    if (type === "rule") {
      spec = { type, rule: this.ruleInput.value };
      try {
        parseRule(this.ruleInput.value);
        this.ruleInput.classList.remove("bad");
        this.host.message("");
      } catch (e) {
        this.ruleInput.classList.add("bad");
        this.host.message((e as Error).message, true);
        return (e as Error).message;
      }
    } else {
      this.ruleInput.classList.remove("bad");
      this.host.message("");
    }
    this.process = spec;
    this.habitat.rule = ruleOf(spec);
    this.updateHeader();
    this.touch();
    return undefined;
  }

  // ---- pointer ----

  private cellAt(e: PointerEvent): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const cell = effectiveCell(this.zoom, this.habitat.width, this.habitat.height);
    const x = Math.floor((e.clientX - rect.left) / cell);
    const y = Math.floor((e.clientY - rect.top) / cell);
    return this.habitat.inBounds(x, y) ? { x, y } : null;
  }

  private chosenColor(): number | undefined {
    return COLORS.find((c) => c.id === this.colorSel.value)?.value;
  }

  private pointerDown(e: PointerEvent): void {
    const c = this.cellAt(e);
    if (!c || e.button !== 0) return;
    this.canvas.setPointerCapture(e.pointerId);
    if (e.altKey) this.dragMode = "remove";
    else if (this.tool === "") this.dragMode = "add";
    else {
      this.habitat.placeColony(this.tool, c.x, c.y, this.chosenColor());
      this.touch();
      return;
    }
    this.lastCell = "";
    this.paint(c);
  }

  private pointerMove(e: PointerEvent): void {
    const c = this.cellAt(e);
    if (this.tool !== "" && (c?.x !== this.hover?.x || c?.y !== this.hover?.y)) {
      this.hover = c;
      this.redraw();
    }
    if (this.dragMode && c) this.paint(c);
  }

  private paint(c: { x: number; y: number }): void {
    const key = `${c.x},${c.y}`;
    if (key === this.lastCell) return;
    this.lastCell = key;
    if (this.dragMode === "remove") this.habitat.remove(c.x, c.y);
    else this.habitat.add(c.x, c.y, this.chosenColor() ?? DEFAULT_COLOR);
    this.touch();
  }

  private endDrag(): void {
    if (this.dragMode) this.host.changed();
    this.dragMode = null;
  }
}
