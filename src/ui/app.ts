import type { Biotope } from "../core/index.ts";
import { stringifyBiotope } from "../core/index.ts";
import { parseBiotope, SAMPLES } from "../core/index.ts";
import { option } from "./dom.ts";
import { Editor, fileNameOf } from "./editor.ts";
import { pickTextFile, saveTextFile } from "./files.ts";
import type { WindowHost } from "./habitat-window.ts";
import { blankBiotope, clampSize, HabitatWindow } from "./habitat-window.ts";
import { Ticker } from "./ticker.ts";
import { Workspace } from "./workspace.ts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** The controller bar on top and the workspace with the habitat windows. */
export function startApp(): void {
  const windows: HabitatWindow[] = [];
  let nextId = 1;
  const message = $("message");
  const widthIn = $<HTMLInputElement>("newW");
  const heightIn = $<HTMLInputElement>("newH");
  const sampleSel = $<HTMLSelectElement>("sample");

  const host: WindowHost = {
    ticker: new Ticker(),
    workspace: new Workspace($("workspace")),
    message(text: string, bad = false): void {
      message.textContent = text;
      message.classList.toggle("bad", bad);
    },
    closed(w: HabitatWindow): void {
      const i = windows.indexOf(w);
      if (i >= 0) windows.splice(i, 1);
    },
    edit(b: Biotope): void {
      editor.open(b);
    },
    save(b: Biotope): void {
      void save(b);
    },
  };

  const save = async (b: Biotope): Promise<void> => {
    const name = fileNameOf(b);
    const outcome = await saveTextFile(name, stringifyBiotope(b));
    host.message(outcome === "saved" ? `${name} saved.` : outcome === "declined" ? "Save cancelled." : `${name} could not be saved.`, outcome === "failed");
  };

  const editor = new Editor({
    workspace: host.workspace,
    message: (text, bad) => host.message(text, bad),
    targets: () => windows.map((w) => ({ id: w.id, label: `Habitat ${w.id} – ${w.source.name}` })),
    load(b, target) {
      const w = target === "new" ? undefined : windows.find((x) => x.id === target);
      if (w) {
        w.load(b);
        host.workspace.raise(w.panel);
      } else open(b, false);
    },
    save: (b) => void save(b),
  });

  const open = (source: Biotope, follow = true): HabitatWindow => {
    const w = new HabitatWindow(nextId++, source, host);
    windows.push(w);
    host.message(`${source.name}${source.description ? ": " + source.description : ""}`);
    if (follow) editor.follow(source);
    return w;
  };

  for (const s of SAMPLES) sampleSel.append(option(s.name, `${s.name} – ${s.description ?? ""}`));
  sampleSel.value = "Sample03";

  $("newBtn").addEventListener("click", () => {
    const w = clampSize(Number(widthIn.value));
    const h = clampSize(Number(heightIn.value));
    widthIn.value = String(w);
    heightIn.value = String(h);
    open(blankBiotope(w, h));
  });
  $("openBtn").addEventListener("click", () => {
    const s = SAMPLES.find((x) => x.name === sampleSel.value);
    if (s) open(s);
  });
  $("fileBtn").addEventListener("click", async () => {
    const f = await pickTextFile();
    if (!f) return;
    const r = parseBiotope(f.text);
    if (!r.biotope) {
      const first = r.errors[0];
      host.message(`${f.name}: ${first?.path ? first.path + " – " : ""}${first?.message ?? "not a biotope file"}`, true);
      return;
    }
    open(r.biotope);
  });
  $("editorBtn").addEventListener("click", () => editor.open());
  $("runAll").addEventListener("click", () => windows.forEach((w) => w.setRunning(true)));
  $("stopAll").addEventListener("click", () => windows.forEach((w) => w.setRunning(false)));
  $("stepAll").addEventListener("click", () => windows.forEach((w) => !w.running && w.stepOnce()));

  // The page follows the system appearance: redraw when it changes.
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => windows.forEach((w) => w.touch()));

  open(SAMPLES.find((x) => x.name === "Sample03") as Biotope);
}
