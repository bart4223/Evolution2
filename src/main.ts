import type { Biotope, Habitat, ProcessSpec } from "./core/index.ts";
import {
  ageColor,
  captureBiotope,
  createHabitat,
  formatColor,
  parseBiotope,
  processName,
  ruleOf,
  SAMPLES,
  stringifyBiotope,
} from "./core/index.ts";

// Phase 1 core check: a plain page to try the core. The real habitat window follows in phase 2.

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const view = $<HTMLCanvasElement>("view");
const ctx = view.getContext("2d") as CanvasRenderingContext2D;
const sampleSel = $<HTMLSelectElement>("sample");
const processSel = $<HTMLSelectElement>("process");
const edgeSel = $<HTMLSelectElement>("edge");
const json = $<HTMLTextAreaElement>("json");
const msg = $("msg");

let habitat: Habitat;
let process: ProcessSpec = { type: "life" };
let name = "Sample01";
let timer: number | undefined;

function say(text: string, bad = false): void {
  msg.textContent = text;
  msg.className = bad ? "bad" : "";
}

function draw(): void {
  const css = getComputedStyle(document.documentElement);
  const cell = Math.max(1, Math.floor(640 / Math.max(habitat.width, habitat.height)));
  view.width = habitat.width * cell;
  view.height = habitat.height * cell;
  ctx.fillStyle = darkMode() ? "#121211" : "#ffffff";
  ctx.fillRect(0, 0, view.width, view.height);
  if (cell >= 6) {
    ctx.strokeStyle = css.getPropertyValue("--grid").trim() || "#e3e3dd";
    ctx.beginPath();
    for (let x = 0; x <= habitat.width; x++) {
      ctx.moveTo(x * cell + 0.5, 0);
      ctx.lineTo(x * cell + 0.5, view.height);
    }
    for (let y = 0; y <= habitat.height; y++) {
      ctx.moveTo(0, y * cell + 0.5);
      ctx.lineTo(view.width, y * cell + 0.5);
    }
    ctx.stroke();
  }
  habitat.forEach((x, y, color, age) => {
    ctx.fillStyle = formatColor(ageColor(color, age));
    ctx.fillRect(x * cell, y * cell, cell, cell);
  });
  const s = habitat.stats;
  $("stats").textContent = `${processName(process)} · ${habitat.edge} · ${habitat.width} x ${habitat.height} · Generations ${s.generation} · Creatures ${s.count} · Max creatures ${s.maxCount} · Max age ${s.maxAge}`;
}

function darkMode(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function show(h: Habitat, p: ProcessSpec): void {
  habitat = h;
  process = p;
  processSel.value = p.type === "rule" ? "life" : p.type;
  edgeSel.value = h.edge;
  draw();
}

function loadBiotope(b: Biotope): void {
  stop();
  name = b.name;
  show(createHabitat(b), b.process);
  say(`${b.name}${b.description ? ": " + b.description : ""}`);
}

function stop(): void {
  if (timer !== undefined) window.clearInterval(timer);
  timer = undefined;
  $("run").textContent = "Run";
}

for (const s of SAMPLES) {
  const o = document.createElement("option");
  o.value = s.name;
  o.textContent = `${s.name} – ${s.description ?? ""}`;
  sampleSel.appendChild(o);
}
sampleSel.addEventListener("change", () => loadBiotope(SAMPLES.find((s) => s.name === sampleSel.value) as Biotope));
processSel.addEventListener("change", () => {
  process = { type: processSel.value as "life" | "modulo2" };
  habitat.rule = ruleOf(process);
  draw();
});
edgeSel.addEventListener("change", () => {
  try {
    habitat.edge = edgeSel.value as "bounded" | "torus";
    say("");
  } catch (e) {
    edgeSel.value = habitat.edge;
    say((e as Error).message, true);
  }
  draw();
});
$("step").addEventListener("click", () => {
  habitat.step();
  draw();
});
$("run").addEventListener("click", () => {
  if (timer !== undefined) return stop();
  $("run").textContent = "Stop";
  timer = window.setInterval(() => {
    habitat.step();
    draw();
  }, 100);
});
$("clear").addEventListener("click", () => {
  stop();
  habitat.clear();
  draw();
});
$("toText").addEventListener("click", () => {
  json.value = stringifyBiotope(captureBiotope(habitat, name, process));
  say("Current creatures written as JSON.");
});
$("fromText").addEventListener("click", () => {
  const r = parseBiotope(json.value);
  if (!r.biotope) {
    say(r.errors.map((e) => `${e.path || "(file)"}: ${e.message}`).join("\n"), true);
    return;
  }
  loadBiotope(r.biotope);
  if (r.notes.length > 0) say(`Loaded, with notes:\n${r.notes.map((n) => `${n.path || "(file)"}: ${n.message}`).join("\n")}`);
});
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => draw());

loadBiotope(SAMPLES[0] as Biotope);
