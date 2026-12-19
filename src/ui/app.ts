import type { Biotope } from "../core/index.ts";
import { SAMPLES } from "../core/index.ts";
import { option } from "./dom.ts";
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
  };

  const open = (source: Biotope): HabitatWindow => {
    const w = new HabitatWindow(nextId++, source, host);
    windows.push(w);
    host.message(`${source.name}${source.description ? ": " + source.description : ""}`);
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
  $("runAll").addEventListener("click", () => windows.forEach((w) => w.setRunning(true)));
  $("stopAll").addEventListener("click", () => windows.forEach((w) => w.setRunning(false)));
  $("stepAll").addEventListener("click", () => windows.forEach((w) => !w.running && w.stepOnce()));

  // The page follows the system appearance: redraw when it changes.
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => windows.forEach((w) => w.touch()));

  open(SAMPLES.find((x) => x.name === "Sample03") as Biotope);
}
