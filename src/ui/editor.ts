// The biotope editor: a form for every part of the biotope file, with live checks and the
// JSON text one click away. It works on a draft (text fields) and never on a habitat.

import type { Biotope, Draft, DraftCell, DraftColony } from "../core/index.ts";
import {
  COLONIES,
  copyItem,
  draftFromBiotope,
  draftText,
  emptyDraft,
  issuesAt,
  issuesUnder,
  MAX_SIZE,
  moveItem,
  parseBiotope,
  removeItem,
  SAMPLES,
  validateDraft,
} from "../core/index.ts";
import { h, option } from "./dom.ts";
import { pickTextFile, safeFileName } from "./files.ts";
import type { Workspace } from "./workspace.ts";

/** Rows shown per list; more rows are still part of the biotope and visible in the text. */
export const MAX_ROWS = 300;

export interface EditorHost {
  workspace: Workspace;
  message(text: string, bad?: boolean): void;
  /** The habitat windows the biotope can be loaded into. */
  targets(): Array<{ id: number; label: string }>;
  load(b: Biotope, target: number | "new"): void;
  save(b: Biotope): void;
}

interface Watch {
  path: string;
  input: HTMLElement;
  out: HTMLElement;
}

const HINTS = {
  name: "Shown in the window title and used as the file name.",
  description: "Optional. One line about what the biotope shows.",
  size: `Cells per side, 1 to ${MAX_SIZE}. The habitat window can be scrolled and zoomed.`,
  process: "Game of Life (B3/S23), ModuloTwo (B1357/S1357) or your own rule like B36/S23.",
  edge: "Bounded: cells beyond the border are dead. Torus: left meets right, top meets bottom (at least 3 × 3).",
  random: "Scatters single creatures. Without a seed every load looks different.",
  colonies: "Ready-made groups. x and y are the top-left corner of the pattern.",
  cells: "Single creatures. Age 1 or more; without a color they are black ink.",
};

export class Editor {
  private host: EditorHost;
  private draft: Draft = emptyDraft();
  private origin: Biotope | null = null;
  private panel: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private watches: Watch[] = [];
  private textArea: HTMLTextAreaElement | null = null;
  private textBox: HTMLElement | null = null;
  private textBtn: HTMLButtonElement | null = null;
  private status: HTMLElement | null = null;
  private loadBtn: HTMLButtonElement | null = null;
  private saveBtn: HTMLButtonElement | null = null;
  private targetSel: HTMLSelectElement | null = null;
  private colonyCount: HTMLElement | null = null;
  private cellCount: HTMLElement | null = null;
  private textBad = false;
  private textOpen = false;

  constructor(host: EditorHost) {
    this.host = host;
  }

  get isOpen(): boolean {
    return this.panel !== null && this.host.workspace.contains(this.panel);
  }

  /** Opens the editor (or brings it to the front), with the biotope when given. */
  open(b?: Biotope): void {
    if (b) {
      this.draft = draftFromBiotope(b);
      this.origin = b;
    }
    if (!this.isOpen) this.build();
    else this.render();
    if (this.panel) this.host.workspace.raise(this.panel);
  }

  /** Shows the biotope in the editor only if it is open. */
  follow(b: Biotope): void {
    if (this.isOpen) this.open(b);
  }

  close(): void {
    if (this.panel) this.host.workspace.remove(this.panel);
    this.panel = null;
  }

  // ---- model access for tests and the page ----

  current(): Draft {
    return this.draft;
  }

  // ---- building ----

  private build(): void {
    const closeBtn = h("button", { class: "px", textContent: "×", title: "Close", "data-role": "ed-close" });
    const header = h("div", { class: "ph" }, h("span", { class: "pt", textContent: "Biotope editor" }), h("span", { class: "ps", textContent: "Form for the biotope file" }), closeBtn);
    this.body = h("div", { class: "pb ed", "data-role": "editor" });
    this.panel = h("div", { class: "panel editor", "data-editor": "1" }, header, this.body);
    closeBtn.addEventListener("click", () => this.close());
    this.host.workspace.add(this.panel, header);
    this.render();
  }

  private render(): void {
    const body = this.body;
    if (!body) return;
    this.watches = [];
    this.textBad = false; // a fresh form always shows the draft
    body.replaceChildren();
    const d = this.draft;

    // top tools: sample, file, text
    const sampleSel = h("select", { "data-role": "ed-sample" });
    sampleSel.append(option("", "Load sample into the form…"));
    for (const s of SAMPLES) sampleSel.append(option(s.name, `${s.name} – ${s.description ?? ""}`));
    sampleSel.addEventListener("change", () => {
      const s = SAMPLES.find((x) => x.name === sampleSel.value);
      sampleSel.value = "";
      if (s) this.open(s);
    });
    const fileBtn = h("button", { textContent: "Open file…", title: "Read a biotope JSON file into the form", "data-role": "ed-file" });
    fileBtn.addEventListener("click", () => void this.openFile());
    const newBtn = h("button", { textContent: "New", title: "Start with an empty form", "data-role": "ed-new" });
    newBtn.addEventListener("click", () => {
      this.draft = emptyDraft();
      this.origin = null;
      this.render();
    });
    const resetBtn = h("button", { textContent: "Restore", title: "Back to what the form was opened with", "data-role": "ed-restore" });
    resetBtn.addEventListener("click", () => {
      this.draft = this.origin ? draftFromBiotope(this.origin) : emptyDraft();
      this.render();
    });
    this.textBtn = h("button", { textContent: this.textOpen ? "Hide text" : "Show text", title: "The biotope as JSON text", "data-role": "ed-text-toggle" });
    this.textBtn.addEventListener("click", () => {
      this.textOpen = !this.textOpen;
      this.render();
    });
    body.append(h("div", { class: "tools" }, sampleSel, fileBtn, newBtn, resetBtn, this.textBtn));

    // the text field
    this.textArea = h("textarea", { class: "etext", spellcheck: false, "data-role": "ed-text" });
    this.textArea.addEventListener("input", () => this.textChanged());
    this.textBox = h("div", { class: "etextbox", hidden: !this.textOpen }, this.textArea, h("div", { class: "hint", textContent: "Edits here update the form as soon as the text is valid." }));
    body.append(this.textBox);

    // plain fields
    const grid = h("div", { class: "eform" });
    const text = (key: "name" | "description", size: number, path: string): HTMLInputElement => {
      const input = h("input", { type: "text", value: d[key], size, "data-role": `ed-${key}` });
      input.addEventListener("input", () => {
        d[key] = input.value;
        this.refresh();
      });
      return this.watched(path, input).input as HTMLInputElement;
    };
    grid.append(...this.row("Name", [text("name", 28, "name")], HINTS.name, "name"));
    grid.append(...this.row("Description", [text("description", 52, "description")], HINTS.description, "description"));

    const numberInput = (key: "width" | "height", path: string): HTMLInputElement => {
      const input = h("input", { type: "text", value: d[key], size: 5, inputMode: "numeric", "data-role": `ed-${key}` });
      input.addEventListener("input", () => {
        d[key] = input.value;
        this.refresh();
      });
      this.watched(path, input);
      return input;
    };
    grid.append(...this.row("Size", [h("label", {}, "Width ", numberInput("width", "width")), h("label", {}, "Height ", numberInput("height", "height"))], HINTS.size, "width"));

    const processSel = h("select", { "data-role": "ed-process" });
    processSel.append(option("life", "Game of Life"), option("modulo2", "ModuloTwo"), option("rule", "Rule…"));
    processSel.value = d.processType;
    const ruleInput = h("input", { type: "text", value: d.rule, size: 10, hidden: d.processType !== "rule", title: "Birth/Survival, e.g. B36/S23", "data-role": "ed-rule" });
    this.watched("process.rule", ruleInput);
    processSel.addEventListener("change", () => {
      d.processType = processSel.value as Draft["processType"];
      ruleInput.hidden = d.processType !== "rule";
      this.refresh();
    });
    ruleInput.addEventListener("input", () => {
      d.rule = ruleInput.value;
      this.refresh();
    });
    grid.append(...this.row("Process", [processSel, ruleInput], HINTS.process, "process.rule"));

    const edgeSel = h("select", { "data-role": "ed-edge" });
    edgeSel.append(option("bounded", "bounded"), option("torus", "torus"));
    edgeSel.value = d.edge;
    this.watched("edge", edgeSel);
    edgeSel.addEventListener("change", () => {
      d.edge = edgeSel.value as Draft["edge"];
      this.refresh();
    });
    grid.append(...this.row("Edge", [edgeSel], HINTS.edge, "edge"));

    const randomBox = h("input", { type: "checkbox", checked: d.random, "data-role": "ed-random" });
    const rnd = (key: "min" | "max" | "seed", path: string, size: number): HTMLInputElement => {
      const input = h("input", { type: "text", value: d[key], size, inputMode: "numeric", disabled: !d.random, "data-role": `ed-${key}` });
      input.addEventListener("input", () => {
        d[key] = input.value;
        this.refresh();
      });
      this.watched(path, input);
      return input;
    };
    const minIn = rnd("min", "random.min", 5);
    const maxIn = rnd("max", "random.max", 5);
    const seedIn = rnd("seed", "random.seed", 8);
    randomBox.addEventListener("change", () => {
      d.random = randomBox.checked;
      for (const i of [minIn, maxIn, seedIn]) i.disabled = !d.random;
      this.refresh();
    });
    grid.append(
      ...this.row("Random", [h("label", {}, randomBox, " scatter "), h("label", {}, "min ", minIn), h("label", {}, "max ", maxIn), h("label", {}, "seed ", seedIn)], HINTS.random, "random.max"),
    );
    body.append(grid);

    // lists
    body.append(this.colonySection(), this.cellSection());

    // status and actions
    this.status = h("div", { class: "estatus", "data-role": "ed-status" });
    this.targetSel = h("select", { "data-role": "ed-target" });
    this.fillTargets();
    this.targetSel.addEventListener("pointerdown", () => this.fillTargets());
    this.loadBtn = h("button", { textContent: "Load", title: "Open the biotope in the chosen window", "data-role": "ed-load" });
    this.loadBtn.addEventListener("click", () => this.load());
    this.saveBtn = h("button", { textContent: "Save file", title: "Download the biotope as a JSON file", "data-role": "ed-save" });
    this.saveBtn.addEventListener("click", () => this.save());
    body.append(this.status, h("div", { class: "tools" }, h("label", {}, "Load into ", this.targetSel), this.loadBtn, this.saveBtn));

    this.refresh();
  }

  private fillTargets(): void {
    const sel = this.targetSel;
    if (!sel) return;
    const keep = sel.value;
    sel.replaceChildren(option("new", "a new window"));
    for (const t of this.host.targets()) sel.append(option(String(t.id), t.label));
    sel.value = Array.from(sel.options).some((o) => o.value === keep) ? keep : "new";
  }

  /** A form row: label, the controls with their message line, and the hint under them. */
  private row(label: string, controls: HTMLElement[], hint: string, path: string): HTMLElement[] {
    const out = h("div", { class: "fe", "data-for": path });
    const outputs = [out];
    // controls watched under another path (width/height, min/max/seed) get their own text through the shared line
    this.watches.filter((w) => controls.some((c) => c === w.input || c.contains(w.input))).forEach((w) => (w.out = out));
    return [h("div", { class: "fl", textContent: label }), h("div", { class: "fc" }, h("div", { class: "fcontrols" }, ...controls), ...outputs, h("div", { class: "hint", textContent: hint }))];
  }

  private watched(path: string, input: HTMLElement): Watch {
    const w: Watch = { path, input, out: input };
    this.watches.push(w);
    return w;
  }

  // ---- lists ----

  private listHeader(title: string, hint: string, onAdd: () => void, countOut: (el: HTMLElement) => void, role: string): HTMLElement {
    const count = h("span", { class: "count" });
    countOut(count);
    const add = h("button", { textContent: "Add", "data-role": `ed-${role}-add` });
    add.addEventListener("click", onAdd);
    return h("div", { class: "lhead" }, h("strong", { textContent: title }), count, add, h("span", { class: "hint", textContent: hint }));
  }

  private colonySection(): HTMLElement {
    const list = this.draft.colonies;
    const wrap = h("div", { class: "esec" });
    wrap.append(
      this.listHeader(
        "Colonies",
        HINTS.colonies,
        () => {
          list.push({ type: "Blinker", x: "0", y: "0", color: "" });
          this.render();
        },
        (el) => (this.colonyCount = el),
        "colony",
      ),
    );
    const box = h("div", { class: "elist", "data-role": "ed-colonies" });
    list.slice(0, MAX_ROWS).forEach((c, i) => box.append(this.colonyRow(list, c, i)));
    if (list.length === 0) box.append(h("div", { class: "hint", textContent: "No colonies." }));
    if (list.length > MAX_ROWS) box.append(h("div", { class: "hint", textContent: `Showing the first ${MAX_ROWS} of ${list.length}. The text shows all.` }));
    wrap.append(box);
    return wrap;
  }

  private cellSection(): HTMLElement {
    const list = this.draft.cells;
    const wrap = h("div", { class: "esec" });
    wrap.append(
      this.listHeader(
        "Cells",
        HINTS.cells,
        () => {
          list.push({ x: "0", y: "0", color: "", age: "" });
          this.render();
        },
        (el) => (this.cellCount = el),
        "cell",
      ),
    );
    const box = h("div", { class: "elist", "data-role": "ed-cells" });
    list.slice(0, MAX_ROWS).forEach((c, i) => box.append(this.cellRow(list, c, i)));
    if (list.length === 0) box.append(h("div", { class: "hint", textContent: "No single cells." }));
    if (list.length > MAX_ROWS) box.append(h("div", { class: "hint", textContent: `Showing the first ${MAX_ROWS} of ${list.length}. The text shows all.` }));
    wrap.append(box);
    return wrap;
  }

  private textField<T extends object>(item: T, key: keyof T & string, path: string, size: number, placeholder = ""): HTMLInputElement {
    const input = h("input", { type: "text", value: String(item[key]), size, placeholder, "data-role": `ed-f-${key}` });
    input.addEventListener("input", () => {
      (item as Record<string, string>)[key] = input.value;
      this.refresh();
    });
    this.watched(path, input);
    return input;
  }

  private colorField<T extends { color: string }>(item: T, path: string): HTMLElement {
    const text = this.textField(item, "color", `${path}.color`, 8, "random green");
    text.title = "#rrggbb, empty for a random green";
    const picker = h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : "#2e9e4f", title: "Pick a color", "data-role": "ed-f-picker" });
    picker.addEventListener("input", () => {
      item.color = picker.value;
      text.value = picker.value;
      this.refresh();
    });
    return h("span", { class: "colorf" }, text, picker);
  }

  private rowButtons<T extends object>(list: T[], i: number): HTMLElement {
    const mk = (label: string, role: string, title: string, fn: () => boolean): HTMLButtonElement => {
      const b = h("button", { textContent: label, title, "data-role": `ed-${role}` });
      b.addEventListener("click", () => {
        if (fn()) this.render();
      });
      return b;
    };
    return h(
      "span",
      { class: "rbtn" },
      mk("Up", "up", "Move up", () => moveItem(list, i, -1)),
      mk("Down", "down", "Move down", () => moveItem(list, i, 1)),
      mk("Copy", "copy", "Insert a copy below", () => copyItem(list, i)),
      mk("Remove", "remove", "Remove", () => removeItem(list, i)),
    );
  }

  private colonyRow(list: DraftColony[], c: DraftColony, i: number): HTMLElement {
    const path = `colonies[${i}]`;
    const typeSel = h("select", { "data-role": "ed-f-type" });
    for (const def of COLONIES) typeSel.append(option(def.id, def.label));
    if (!COLONIES.some((def) => def.id === c.type)) typeSel.append(option(c.type, c.type));
    typeSel.value = c.type;
    typeSel.addEventListener("change", () => {
      c.type = typeSel.value;
      this.refresh();
    });
    this.watched(`${path}.type`, typeSel);
    const out = h("div", { class: "fe rowfe", "data-for": path });
    const row = h(
      "div",
      { class: "erow", "data-row": String(i) },
      h("span", { class: "idx", textContent: String(i + 1) }),
      typeSel,
      h("label", {}, "x ", this.textField(c, "x", `${path}.x`, 4)),
      h("label", {}, "y ", this.textField(c, "y", `${path}.y`, 4)),
      this.colorField(c, path),
      this.rowButtons(list, i),
    );
    for (const w of this.watches) if (w.path.startsWith(path + ".") && w.out === w.input) w.out = out;
    return h("div", { class: "erowwrap" }, row, out);
  }

  private cellRow(list: DraftCell[], c: DraftCell, i: number): HTMLElement {
    const path = `cells[${i}]`;
    const out = h("div", { class: "fe rowfe", "data-for": path });
    const row = h(
      "div",
      { class: "erow", "data-row": String(i) },
      h("span", { class: "idx", textContent: String(i + 1) }),
      h("label", {}, "x ", this.textField(c, "x", `${path}.x`, 4)),
      h("label", {}, "y ", this.textField(c, "y", `${path}.y`, 4)),
      this.colorField(c, path),
      h("label", {}, "age ", this.textField(c, "age", `${path}.age`, 4, "1")),
      this.rowButtons(list, i),
    );
    for (const w of this.watches) if (w.path.startsWith(path + ".") && w.out === w.input) w.out = out;
    return h("div", { class: "erowwrap" }, row, out);
  }

  // ---- checking ----

  /** Validates the draft and updates every message, the counts, the buttons and the text. */
  private refresh(fromText = false): void {
    const result = validateDraft(this.draft);
    const messages = new Map<HTMLElement, string[]>();
    for (const w of this.watches) {
      const issues = issuesAt(result, w.path);
      const bad = issues.some((i) => i.error);
      w.input.classList.toggle("bad", bad);
      if (w.out !== w.input) {
        const list = messages.get(w.out) ?? [];
        for (const i of issues) if (!list.includes(i.message)) list.push(i.message);
        messages.set(w.out, list);
      }
    }
    // row-level notes (like "lies outside the habitat") belong to the row itself
    this.body?.querySelectorAll<HTMLElement>(".fe[data-for]").forEach((el) => {
      const path = el.dataset.for ?? "";
      const list = messages.get(el) ?? [];
      const own = path.includes("[") ? issuesUnder(result, path) : issuesAt(result, path);
      for (const i of own) if (!list.includes(i.message)) list.push(i.message);
      el.textContent = list.join(" · ");
      el.classList.toggle("err", own.some((i) => i.error));
    });

    const ok = result.biotope !== undefined && !this.textBad;
    if (this.colonyCount) this.colonyCount.textContent = `(${this.draft.colonies.length})`;
    if (this.cellCount) this.cellCount.textContent = `(${this.draft.cells.length})`;
    if (this.loadBtn) this.loadBtn.disabled = !ok;
    if (this.saveBtn) this.saveBtn.disabled = !ok;
    if (this.status) {
      this.status.classList.toggle("bad", !ok);
      this.status.textContent = this.textBad
        ? "The text is not valid yet, the form keeps its last valid state."
        : ok
          ? result.notes.length > 0
            ? `OK — ${result.notes.length} note${result.notes.length === 1 ? "" : "s"}: ${result.notes[0]?.path} ${result.notes[0]?.message}`
            : "OK — the biotope can be loaded or saved."
          : `${result.errors.length} problem${result.errors.length === 1 ? "" : "s"}: ${result.errors[0]?.path ? result.errors[0].path + " – " : ""}${result.errors[0]?.message}`;
    }
    if (this.textArea && !fromText) this.textArea.value = draftText(this.draft, result);
  }

  private textChanged(): void {
    if (!this.textArea) return;
    const parsed = parseBiotope(this.textArea.value);
    if (parsed.biotope) {
      this.textBad = false;
      this.draft = draftFromBiotope(parsed.biotope);
      const keep = this.textArea.value;
      const pos = this.textArea.selectionStart;
      this.textOpen = true;
      this.render();
      if (this.textArea) {
        this.textArea.value = keep;
        this.textArea.focus();
        this.textArea.setSelectionRange(pos, pos);
      }
    } else {
      this.textBad = true;
      this.refresh(true);
      if (this.status) this.status.textContent = `Text: ${parsed.errors[0]?.path ? parsed.errors[0].path + " – " : ""}${parsed.errors[0]?.message ?? "invalid"}`;
    }
  }

  // ---- actions ----

  private result(): Biotope | undefined {
    return this.textBad ? undefined : validateDraft(this.draft).biotope;
  }

  private load(): void {
    const b = this.result();
    if (!b) return;
    const target = this.targetSel?.value ?? "new";
    this.origin = b;
    this.host.load(b, target === "new" ? "new" : Number(target));
  }

  private save(): void {
    const b = this.result();
    if (b) this.host.save(b);
  }

  private async openFile(): Promise<void> {
    const f = await pickTextFile();
    if (!f) return;
    const r = parseBiotope(f.text);
    if (!r.biotope) {
      const first = r.errors[0];
      this.host.message(`${f.name}: ${first?.path ? first.path + " – " : ""}${first?.message ?? "not a biotope file"}`, true);
      return;
    }
    this.open(r.biotope);
    this.host.message(`${f.name} is in the editor.`);
  }
}

/** The file name a biotope is saved under. */
export function fileNameOf(b: Biotope): string {
  return safeFileName(b.name);
}
