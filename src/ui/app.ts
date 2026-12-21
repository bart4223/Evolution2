import type { Biotope, Settings } from "../core/index.ts";
import { defaultSettings, parseBiotope, SAMPLES, stringifyBiotope } from "../core/index.ts";
import { ConsoleView } from "./console.ts";
import { setupDesktop } from "./desktop.ts";
import type { DesktopHandle } from "./desktop.ts";
import { option } from "./dom.ts";
import { Editor, fileNameOf } from "./editor.ts";
import { pickTextFile, saveTextFile } from "./files.ts";
import type { WindowHost } from "./habitat-window.ts";
import { blankBiotope, clampSize, HabitatWindow } from "./habitat-window.ts";
import { SettingsStore } from "./persistence.ts";
import { createShell } from "./shell.ts";
import { Ticker } from "./ticker.ts";
import { Workspace } from "./workspace.ts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** The controller bar on top, the workspace with the habitat windows, the console at the bottom. */
export async function startApp(): Promise<void> {
  const windows: HabitatWindow[] = [];
  let current: HabitatWindow | undefined;
  let nextId = 1;
  let desktop: DesktopHandle | null = null;
  const settings: Settings = defaultSettings();
  const store = new SettingsStore();
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  const message = $("message");
  const widthIn = $<HTMLInputElement>("newW");
  const heightIn = $<HTMLInputElement>("newH");
  const sampleSel = $<HTMLSelectElement>("sample");
  const modernBox = $<HTMLInputElement>("modernBox");
  const restoreBox = $<HTMLInputElement>("restoreBox");

  // ---- the console (its log also takes everything the message line says) ----
  const consoleView = new ConsoleView($("console"), {
    run: (line) => shell.run(line).then(() => undefined),
    context: () => ({ windows: windows.map((w) => w.id) }),
  });
  const say = (text: string, bad = false): void => {
    message.textContent = text;
    message.classList.toggle("bad", bad);
    if (text !== "") consoleView.print(text, bad ? "err" : "sys");
  };

  // ---- remembering ----
  const snapshot = (): Settings => ({
    version: 1,
    modern: settings.modern,
    restore: settings.restore,
    consoleOpen: consoleView.isOpen,
    windows: windows.map((w) => w.state()),
  });
  const flush = (): void => {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (store.loaded) void store.save(snapshot());
  };
  const changed = (): void => {
    if (!store.loaded) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 1000);
  };
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
  window.addEventListener("pagehide", flush);

  // ---- look ----
  const applyLook = (modern: boolean): void => {
    settings.modern = modern;
    document.body.classList.toggle("modern", modern);
    modernBox.checked = modern;
    desktop?.refresh(modern);
  };
  const applyRestore = (on: boolean): void => {
    settings.restore = on;
    restoreBox.checked = on;
  };

  // ---- windows ----
  const host: WindowHost = {
    ticker: new Ticker(),
    workspace: new Workspace($("workspace")),
    message: say,
    closed(w: HabitatWindow): void {
      const i = windows.indexOf(w);
      if (i >= 0) windows.splice(i, 1);
      if (current === w) current = windows[windows.length - 1];
    },
    edit: (b) => editor.open(b),
    open: (b) => open(b, false),
    save: (b) => void save(b),
    changed,
    focused: (w) => {
      current = w;
    },
  };
  host.workspace.onChange = changed;

  const save = async (b: Biotope): Promise<void> => {
    const name = fileNameOf(b);
    const outcome = await saveTextFile(name, stringifyBiotope(b));
    say(outcome === "saved" ? `${name} saved.` : outcome === "declined" ? "Save cancelled." : `${name} could not be saved.`, outcome === "failed");
  };

  const open = (source: Biotope, follow = true): HabitatWindow => {
    const w = new HabitatWindow(nextId++, source, host);
    windows.push(w);
    current = w;
    say(`${source.name}${source.description ? ": " + source.description : ""}`);
    if (follow) editor.follow(source);
    changed();
    return w;
  };

  const editor = new Editor({
    workspace: host.workspace,
    message: say,
    targets: () => windows.map((w) => ({ id: w.id, label: `Habitat ${w.id} – ${w.source.name}` })),
    load(b, target) {
      const w = target === "new" ? undefined : windows.find((x) => x.id === target);
      if (w) {
        w.load(b);
        host.workspace.raise(w.panel);
        current = w;
      } else open(b, false);
    },
    save: (b) => void save(b),
  });

  const openFile = async (): Promise<void> => {
    const f = await pickTextFile();
    if (!f) return;
    const r = parseBiotope(f.text);
    if (!r.biotope) {
      const first = r.errors[0];
      say(`${f.name}: ${first?.path ? first.path + " – " : ""}${first?.message ?? "not a biotope file"}`, true);
      return;
    }
    open(r.biotope);
  };

  const saveLog = async (): Promise<void> => {
    const outcome = await saveTextFile("Evolution log.txt", consoleView.text());
    say(outcome === "saved" ? "Evolution log.txt saved." : outcome === "declined" ? "Save cancelled." : "The log could not be saved.", outcome === "failed");
  };

  // ---- commands: one table, one implementation per command ----
  const shell = createShell(
    {
      windows: () => windows,
      current: () => current,
      select: (w) => {
        current = w;
        host.workspace.raise(w.panel);
      },
      open: (b) => open(b),
      openEditor: (b) => editor.open(b),
      followEditor: (b) => editor.follow(b),
      save,
      openFile,
      look: () => settings.modern,
      setLook: (m) => {
        applyLook(m);
        changed();
      },
      restore: () => settings.restore,
      setRestore: (on) => {
        applyRestore(on);
        changed();
      },
      toggleConsole: () => consoleView.setOpen(!consoleView.isOpen),
      saveLog,
      clearLog: () => consoleView.clear(),
      print: (t) => consoleView.print(t, "out"),
    },
    (text) => say(text, true),
  );

  // ---- the grey bar ----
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
  $("fileBtn").addEventListener("click", () => void openFile());
  $("editorBtn").addEventListener("click", () => editor.open());
  $("runAll").addEventListener("click", () => void shell.run("run.all"));
  $("stopAll").addEventListener("click", () => void shell.run("stop.all"));
  $("stepAll").addEventListener("click", () => void shell.run("step.all"));
  $("resetAll").addEventListener("click", () => void shell.run("reset.all"));
  $("conSave").addEventListener("click", () => void saveLog());
  modernBox.addEventListener("change", () => {
    applyLook(modernBox.checked);
    changed();
  });
  restoreBox.addEventListener("change", () => {
    applyRestore(restoreBox.checked);
    changed();
  });
  consoleView.onToggle = changed;

  // The page follows the system appearance: redraw when it changes.
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => windows.forEach((w) => w.touch()));

  // ---- start: the quick copy first (no flash of the wrong look), then the stored one ----
  const local = store.loadLocal();
  if (local) {
    applyLook(local.modern);
    consoleView.setOpen(local.consoleOpen);
  }
  consoleView.print("Evolution. Type help for the commands.", "sys");

  const remote = await store.loadRemote();
  const stored = remote ?? local ?? defaultSettings();
  applyLook(stored.modern);
  applyRestore(stored.restore);
  consoleView.setOpen(stored.consoleOpen);

  if (stored.restore && stored.windows.length > 0) {
    for (const w of stored.windows) open(w.source, false).restore(w);
    say(`Restored ${stored.windows.length} window${stored.windows.length === 1 ? "" : "s"}.`);
  } else {
    open(SAMPLES.find((x) => x.name === "Sample03") as Biotope, false);
  }
  store.markLoaded(snapshot());

  // the installed Mac app: icon and menu from the command table
  desktop = await setupDesktop((line) => void shell.run(line));
  desktop?.refresh(settings.modern);
}
