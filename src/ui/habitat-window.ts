import type { Biotope, Habitat, ProcessSpec, Rule, WindowState } from "../core/index.ts";
import {
  BIOTOPE_FORMAT,
  BIOTOPE_VERSION,
  canonicalRule,
  captureBiotope,
  COLONIES,
  createHabitat,
  DEFAULT_COLOR,
  findColony,
  formatRule,
  findRuleSet,
  History,
  historyCapacity,
  MAX_SIZE,
  MAX_SNAPSHOT_CELLS,
  NAMED_COLORS,
  Pacer,
  parseRule,
  processName,
  ruleOf,
  RULE_SETS,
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
  /** Opens a new habitat window (used by compare). */
  open(b: Biotope): HabitatWindow;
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

/** The key of the process menu entry for a process. */
function processKey(spec: ProcessSpec): string {
  if (spec.type !== "rule") return spec.type;
  const set = findRuleSet(formatRule(ruleOf(spec)));
  return set ? set.id : "rule";
}

/** The process a menu key stands for; "rule" needs the text of the rule field. */
function processOfKey(key: string, ruleText: string): ProcessSpec {
  if (key === "life" || key === "modulo2") return { type: key };
  const set = RULE_SETS.find((r) => r.id === key);
  return { type: "rule", rule: set ? set.rule : ruleText };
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
  history: History;
  /** The window this one is compared with: both always take the same steps and edits. */
  peer: HabitatWindow | null = null;
  /** In a compared pair, the second window does not run by itself; the first drives both. */
  follower = false;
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
  private backBtn: HTMLButtonElement;
  private evolveBox!: HTMLInputElement;
  private mutationInput!: HTMLInputElement;
  private compareSel!: HTMLSelectElement;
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
    this.history = new History(historyCapacity(this.habitat.width * this.habitat.height));
    this.process = source.process;

    this.title = h("span", { class: "pt", textContent: `Habitat ${id}` });
    this.subtitle = h("span", { class: "ps" });
    const closeBtn = h("button", { class: "px", textContent: "×", title: "Close", "data-role": "close" });
    const header = h("div", { class: "ph" }, this.title, this.subtitle, closeBtn);

    this.startBtn = h("button", { textContent: "Start", "data-role": "start" });
    this.backBtn = h("button", { textContent: "◀", title: "Back: one generation back (the history keeps as many as fit in memory)", "data-role": "back", disabled: true });
    this.stepBtn = h("button", { textContent: "Step", title: "One generation forward (again, after Back)", "data-role": "step" });
    const clearBtn = h("button", { textContent: "Clear", "data-role": "clear" });
    const resetBtn = h("button", { textContent: "Reset", title: "Back to the biotope this window was opened with", "data-role": "reset" });
    const editBtn = h("button", { textContent: "Edit…", title: "Open the biotope this window was opened with in the editor", "data-role": "edit" });
    const saveBtn = h("button", { textContent: "Save…", title: "Save the creatures as they are now to a JSON file", "data-role": "save" });

    const speed = (this.speedInput = h("input", { type: "range", min: 1, max: 60, value: 10, "data-role": "speed" }));
    this.speedLabel = h("span", { class: "val", textContent: "10/s" });
    const zoom = (this.zoomInput = h("input", { type: "range", min: 2, max: 24, value: this.zoom, "data-role": "zoom" }));
    const gridBox = (this.gridBox = h("input", { type: "checkbox", checked: true, "data-role": "grid" }));

    this.processSel = h("select", { "data-role": "process" });
    this.processSel.append(option("life", "Game of Life"), option("modulo2", "ModuloTwo"));
    for (const r of RULE_SETS) this.processSel.append(option(r.id, r.label));
    this.processSel.append(option("rule", "Rule…"));
    this.ruleInput = h("input", { type: "text", value: "B3/S23", size: 9, title: "Birth/Survival, e.g. B36/S23", hidden: true, "data-role": "rule" });
    this.edgeSel = h("select", { "data-role": "edge" });
    this.edgeSel.append(option("bounded", "bounded"), option("torus", "torus"));
    this.compareSel = h("select", { "data-role": "compare", title: "Open a second window with the same creatures and another process; both take the same steps" });
    this.compareSel.append(option("", "Compare with…"), option("life", "Game of Life"), option("modulo2", "ModuloTwo"));
    for (const r of RULE_SETS) this.compareSel.append(option(r.id, r.label));
    this.evolveBox = h("input", { type: "checkbox", "data-role": "evolve", title: "Every color is a species with its own rule; the most numerous neighbors claim a newborn cell" });
    this.mutationInput = h("input", { type: "number", min: 0, max: 100, step: 0.1, value: 0.2, "data-role": "mutation", title: "Chance in percent that a birth mutates (a new color and a slightly different rule)" });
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
      row(this.startBtn, this.backBtn, this.stepBtn, clearBtn, resetBtn, label("Speed", speed, this.speedLabel)),
      row(label("Zoom", zoom), label("Grid", gridBox), label("Process", this.processSel, this.ruleInput), label("Edge", this.edgeSel), sampleSel),
      row(label("Place", toolSel), label("Color", this.colorSel), h("span", { class: "hint", textContent: "Click places, ALT-click removes" })),
      row(label("Evolution", this.evolveBox, this.mutationInput, "% mutation"), this.compareSel, editBtn, saveBtn),
      viewport,
      this.counts,
    );
    this.panel = h("div", { class: "panel", "data-habitat": id }, header, body);

    // ---- events ----
    closeBtn.addEventListener("click", () => this.destroy());
    this.startBtn.addEventListener("click", () => this.setRunning(!this.running));
    this.stepBtn.addEventListener("click", () => this.stepForward());
    this.backBtn.addEventListener("click", () => this.stepBack());
    this.evolveBox.addEventListener("change", () => this.setEvolution(this.evolveBox.checked, Number(this.mutationInput.value)));
    this.mutationInput.addEventListener("input", () => {
      if (this.evolveBox.checked) this.setEvolution(true, Number(this.mutationInput.value));
    });
    this.compareSel.addEventListener("change", () => {
      const key = this.compareSel.value;
      this.compareSel.value = "";
      if (key === "") return;
      const problem = this.compareWith(processOfKey(key, ""));
      if (typeof problem === "string") this.host.message(problem, true);
    });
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
    this.history = new History(historyCapacity(this.habitat.width * this.habitat.height));
    this.process = source.process;
    const peer = this.peer;
    if (peer) {
      if (peer.habitat.width === this.habitat.width && peer.habitat.height === this.habitat.height) {
        peer.habitat.restore(this.habitat.snapshot());
        peer.habitat.mutation = this.habitat.mutation;
        peer.history.clear();
        peer.touch();
      } else this.unlink();
    }
    this.syncControls();
    this.host.message(`${source.name}${source.description ? ": " + source.description : ""}`);
    this.touch();
  }

  /** The creatures as they are now, as a biotope (for saving). */
  snapshot(): Biotope {
    return captureBiotope(this.habitat, this.source.name, this.process, this.source.description);
  }

  setRunning(on: boolean, fromPeer = false): void {
    if (on === this.running) return;
    this.running = on;
    this.startBtn.textContent = on ? "Stop" : "Start";
    this.stepBtn.disabled = on;
    this.backBtn.disabled = on || !this.history.canBack;
    if (!this.follower) {
      if (on) this.pacer.start(performance.now());
      else this.pacer.stop();
    }
    if (this.peer && !fromPeer) this.peer.setRunning(on, true);
    this.touch();
  }

  /** The window and the one it is compared with. */
  private group(): HabitatWindow[] {
    return this.peer ? [this, this.peer] : [this];
  }

  /** One generation, kept in the history so that it can be taken back. */
  private stepRecorded(): void {
    const before = this.habitat.snapshot();
    if (this.habitat.step()) this.history.record(before);
  }

  /** Calculates one generation (in a compared pair: in both windows). */
  stepOnce(): void {
    for (const w of this.group()) {
      w.stepRecorded();
      w.touch();
    }
  }

  /** One generation back; false when the history is used up (in a pair, both must be able to). */
  stepBack(): boolean {
    const all = this.group();
    if (this.running || !all.every((w) => w.history.canBack)) return false;
    for (const w of all) {
      const s = w.history.back(w.habitat.snapshot());
      if (s) w.habitat.restore(s);
      w.touch();
    }
    return true;
  }

  /** One generation forward: along what was taken back, or a new one. */
  stepForward(): void {
    const all = this.group();
    if (all.every((w) => w.history.canForward)) {
      for (const w of all) {
        const s = w.history.forward(w.habitat.snapshot());
        if (s) w.habitat.restore(s);
        w.touch();
      }
    } else this.stepOnce();
  }

  /** Something other than a step is about to change the creatures: it can be taken back too. */
  private recordEdit(): void {
    for (const w of this.group()) w.history.record(w.habitat.snapshot());
  }

  /** Changes the creatures here and in the compared window. */
  private edit(change: (h: Habitat) => void, record = true): void {
    if (record) this.recordEdit();
    for (const w of this.group()) {
      change(w.habitat);
      w.touch();
    }
  }

  // ---- evolution and compare ----

  get evolving(): boolean {
    return this.habitat.mutation !== null;
  }

  /** Switches evolution on (with the chance in percent that a birth mutates) or off. */
  setEvolution(on: boolean, percent = 0.2): void {
    const p = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
    this.habitat.mutation = on ? p / 100 : null;
    this.evolveBox.checked = on;
    if (on) this.mutationInput.value = String(Math.round(p * 1000) / 1000);
    this.updateHeader();
    this.touch();
  }

  /**
   * Opens a second window with the same creatures and the other process. From then on both take
   * the same steps and edits, and the status line counts the cells in which they differ.
   * Returns the new window, or a text with the problem.
   */
  compareWith(spec: ProcessSpec): HabitatWindow | string {
    if (this.peer) return `Already compared with Habitat ${this.peer.id}. Close one of the two first.`;
    const b = this.snapshot();
    b.process = spec;
    b.name = `${this.source.name} (compare)`;
    const w = this.host.open(b);
    w.habitat.restore(this.habitat.snapshot());
    w.habitat.mutation = this.habitat.mutation;
    w.history.clear();
    this.peer = w;
    w.peer = this;
    w.follower = true;
    w.syncControls();
    this.syncControls();
    w.setRunning(this.running, true);
    this.host.message(`Habitat ${w.id} runs ${processName(spec)} on the same creatures. Both take the same steps.`);
    this.touch();
    w.touch();
    this.host.focused(this);
    return w;
  }

  /** Ends the pairing; both windows go on on their own. */
  unlink(): void {
    const peer = this.peer;
    if (!peer) return;
    this.peer = null;
    peer.peer = null;
    for (const w of [this, peer]) {
      const was = w.follower;
      w.follower = false;
      if (was && w.running) w.pacer.start(performance.now());
      w.syncControls();
      w.touch();
    }
  }

  /** Gives the creatures of a color their own rule (evolution mode). */
  setSpecies(color: number, rule: Rule): void {
    this.habitat.setSpecies(color, rule);
    this.touch();
  }

  markDirty(): void {
    this.redraw();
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
    this.unlink();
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
    this.processSel.value = processKey(spec);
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
    this.edit((h) => h.clear());
  }

  addCreature(x: number, y: number, color?: number): boolean {
    if (!this.habitat.inBounds(x, y)) return false;
    this.edit((h) => h.add(x, y, color ?? DEFAULT_COLOR));
    return true;
  }

  removeCreature(x: number, y: number): boolean {
    if (!this.habitat.inBounds(x, y)) return false;
    const had = this.habitat.get(x, y) !== null;
    this.edit((h) => h.remove(x, y));
    return had;
  }

  placeColony(id: string, x: number, y: number, color?: number): void {
    const shade = color ?? this.habitat.randomShade();
    this.edit((h) => h.placeColony(id, x, y, shade));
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
      this.history = new History(historyCapacity(this.habitat.width * this.habitat.height));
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
    if (this.running && !this.follower) {
      const n = this.pacer.advance(now);
      for (let i = 0; i < n; i++) {
        this.stepRecorded();
        this.peer?.stepRecorded();
      }
      if (n > 0) {
        this.dirty = true;
        this.peer?.markDirty();
      }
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
    let text = `Generation ${s.generation} · Creatures ${s.count} · Max creatures ${s.maxCount} · Max age ${s.maxAge}`;
    if (hab.mutation !== null) text += ` · Species ${hab.speciesCounts().length}`;
    if (this.peer) text += ` · Differs from Habitat ${this.peer.id} in ${hab.differences(this.peer.habitat)} cells`;
    this.counts.textContent = text;
    this.backBtn.disabled = this.running || !this.group().every((w) => w.history.canBack);
  }

  // ---- controls ----

  private syncControls(): void {
    const p = this.process;
    const key = processKey(p);
    this.processSel.value = key;
    this.ruleInput.hidden = key !== "rule";
    this.ruleInput.classList.remove("bad");
    if (p.type === "rule" && p.rule) this.ruleInput.value = canonicalRule(p.rule);
    this.edgeSel.value = this.habitat.edge;
    this.stepBtn.disabled = this.running;
    this.speedInput.disabled = this.follower;
    this.evolveBox.checked = this.habitat.mutation !== null;
    if (this.habitat.mutation !== null) this.mutationInput.value = String(Math.round(this.habitat.mutation * 100000) / 1000);
    this.updateHeader();
  }

  private updateHeader(): void {
    const hab = this.habitat;
    const pair = this.peer ? ` · compared with Habitat ${this.peer.id}` : "";
    const evo = hab.mutation !== null ? " · evolution" : "";
    this.subtitle.textContent = `${this.source.name} · ${processName(this.process)} · ${hab.edge} · ${hab.width} × ${hab.height}${evo}${pair}`;
  }

  private applyProcess(): string | undefined {
    const key = this.processSel.value;
    this.ruleInput.hidden = key !== "rule";
    const spec = processOfKey(key, this.ruleInput.value);
    if (key === "rule") {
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
      this.placeColony(this.tool, c.x, c.y, this.chosenColor());
      return;
    }
    this.recordEdit();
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
    const color = this.chosenColor() ?? DEFAULT_COLOR;
    if (this.dragMode === "remove") this.edit((h) => h.remove(c.x, c.y), false);
    else this.edit((h) => h.add(c.x, c.y, color), false);
  }

  private endDrag(): void {
    if (this.dragMode) this.host.changed();
    this.dragMode = null;
  }
}
