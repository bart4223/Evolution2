// The command table: the single source for the console, the help text, the suggestions,
// the tab completion and the application menu. The UI only implements what is listed here.

import { COLONIES, findColony } from "./colonies.ts";
import { isColorWord, NAMED_COLORS } from "./colors.ts";
import { MAX_SIZE } from "./habitat.ts";
import { parseRule, RULE_SETS } from "./rules.ts";
import { SAMPLES } from "./samples.ts";

export type ParamKind = "int" | "number" | "enum" | "sample" | "colony" | "rule" | "color" | "command";

export interface ParamSpec {
  name: string;
  kind: ParamKind;
  optional?: boolean;
  /** For "enum": the allowed words. */
  values?: readonly string[];
  min?: number;
  max?: number;
}

export interface MenuSpec {
  section: "File" | "Simulation" | "Habitat" | "View";
  label: string;
  /** Command or Control plus a digit (1–9 only). */
  accel?: string;
  /** A checkbox item: it runs the command without arguments, which toggles. */
  checkbox?: boolean;
}

export interface CommandSpec {
  name: string;
  params: readonly ParamSpec[];
  description: string;
  menu?: MenuSpec;
}

const p = (name: string, kind: ParamKind, extra: Partial<ParamSpec> = {}): ParamSpec => ({ name, kind, ...extra });
const optional = <T extends ParamSpec>(x: T): T => ({ ...x, optional: true });

export const COMMANDS: readonly CommandSpec[] = [
  { name: "help", params: [optional(p("command", "command"))], description: "List the commands, or describe one" },

  { name: "habitat.new", params: [optional(p("width", "int", { min: 3, max: MAX_SIZE })), optional(p("height", "int", { min: 3, max: MAX_SIZE }))], description: "Open a new empty habitat (default 80 x 80)", menu: { section: "File", label: "New Habitat", accel: "CmdOrCtrl+1" } },
  { name: "habitat.close", params: [optional(p("id", "int", { min: 1 }))], description: "Close a habitat window (default: the current one)" },
  { name: "habitat.list", params: [], description: "List the open habitats" },
  { name: "habitat.select", params: [p("id", "int", { min: 1 })], description: "Make a habitat the current one for the commands below" },

  { name: "start", params: [], description: "Start the current habitat", menu: { section: "Habitat", label: "Start" } },
  { name: "stop", params: [], description: "Stop the current habitat", menu: { section: "Habitat", label: "Stop" } },
  { name: "step", params: [optional(p("count", "int", { min: 1, max: 10000 }))], description: "Advance the current habitat by count generations (default 1); goes forward again after back", menu: { section: "Habitat", label: "Step" } },
  { name: "back", params: [optional(p("count", "int", { min: 1, max: 10000 }))], description: "Take the current habitat count generations back (default 1), as far as the history reaches", menu: { section: "Habitat", label: "Step Back" } },
  { name: "clear", params: [], description: "Remove all creatures from the current habitat", menu: { section: "Habitat", label: "Clear" } },
  { name: "reset", params: [], description: "Back to the biotope the current habitat was opened with", menu: { section: "Habitat", label: "Reset" } },
  { name: "speed", params: [p("generations", "int", { min: 1, max: 60 })], description: "Generations per second, 1 to 60" },
  { name: "zoom", params: [p("pixels", "int", { min: 2, max: 24 })], description: "Cell size in pixels, 2 to 24" },
  { name: "grid", params: [optional(p("state", "enum", { values: ["on", "off"] }))], description: "Show the grid lines (without argument: toggle)" },
  { name: "process", params: [p("process", "rule")], description: "life, modulo2, a rule set like highlife (see process.list) or a rule like B36/S23" },
  { name: "process.list", params: [], description: "List the rule sets that can be used by name" },
  { name: "compare", params: [p("process", "rule")], description: "Open a second habitat with the same creatures and another process; both take the same steps" },
  { name: "evolve", params: [optional(p("state", "enum", { values: ["on", "off"] })), optional(p("percent", "number", { min: 0, max: 100 }))], description: "Evolution: species compete, and percent of births mutate (default 0.2); without argument: toggle" },
  { name: "species", params: [], description: "List the species (colors) alive in the current habitat with their rules" },
  { name: "species.set", params: [p("color", "color"), p("rule", "rule")], description: "Give the creatures of a color their own rule (used with evolve)" },
  { name: "edge", params: [p("edge", "enum", { values: ["bounded", "torus"] })], description: "bounded: dead beyond the border; torus: wraps around" },

  { name: "run.all", params: [], description: "Start every habitat", menu: { section: "Simulation", label: "Run All", accel: "CmdOrCtrl+5" } },
  { name: "stop.all", params: [], description: "Stop every habitat", menu: { section: "Simulation", label: "Stop All", accel: "CmdOrCtrl+6" } },
  { name: "reset.all", params: [], description: "Every habitat back to the biotope it was opened with", menu: { section: "Simulation", label: "Reset All" } },
  { name: "step.all", params: [], description: "One generation in every stopped habitat", menu: { section: "Simulation", label: "Step All", accel: "CmdOrCtrl+7" } },

  { name: "colony.list", params: [], description: "List the colonies that can be placed" },
  { name: "colony.place", params: [p("colony", "colony"), p("x", "int", { min: 0, max: MAX_SIZE - 1 }), p("y", "int", { min: 0, max: MAX_SIZE - 1 }), optional(p("color", "color"))], description: "Place a colony, x and y are its top-left corner" },
  { name: "creature.add", params: [p("x", "int", { min: 0, max: MAX_SIZE - 1 }), p("y", "int", { min: 0, max: MAX_SIZE - 1 }), optional(p("color", "color"))], description: "Add a single creature" },
  { name: "creature.remove", params: [p("x", "int", { min: 0, max: MAX_SIZE - 1 }), p("y", "int", { min: 0, max: MAX_SIZE - 1 })], description: "Remove the creature at x, y" },

  { name: "biotope.list", params: [], description: "List the sample biotopes" },
  { name: "biotope.load", params: [p("sample", "sample"), optional(p("where", "enum", { values: ["new"] }))], description: "Load a sample into the current habitat, or into a new one with new" },
  { name: "biotope.open", params: [], description: "Open a biotope JSON file in a new habitat", menu: { section: "File", label: "Open File…", accel: "CmdOrCtrl+2" } },
  { name: "biotope.save", params: [], description: "Save the creatures of the current habitat as a JSON file", menu: { section: "File", label: "Save Biotope…", accel: "CmdOrCtrl+3" } },
  { name: "biotope.edit", params: [], description: "Edit the current habitat's biotope in the editor" },
  { name: "editor.open", params: [], description: "Open the biotope editor", menu: { section: "File", label: "Biotope Editor", accel: "CmdOrCtrl+4" } },

  { name: "stats", params: [], description: "Generation, creatures, maximum and maximum age of the current habitat" },
  { name: "look", params: [optional(p("look", "enum", { values: ["modern", "classic"] }))], description: "Modern or classic look (without argument: toggle)", menu: { section: "View", label: "Modern Look", accel: "CmdOrCtrl+8", checkbox: true } },
  { name: "restore", params: [optional(p("state", "enum", { values: ["on", "off"] }))], description: "Restore the windows at the next start (without argument: toggle)" },
  { name: "console.toggle", params: [], description: "Show or hide the console", menu: { section: "View", label: "Console" } },
  { name: "log.save", params: [], description: "Save the console log as a text file", menu: { section: "File", label: "Save Log…", accel: "CmdOrCtrl+9" } },
  { name: "log.clear", params: [], description: "Clear the console log" },
];

export const COMMAND_NAMES: readonly string[] = COMMANDS.map((c) => c.name);

export function findCommand(name: string): CommandSpec | undefined {
  const n = name.trim().toLowerCase();
  return COMMANDS.find((c) => c.name === n);
}

/** What the completion needs to know about the running page. */
export interface CompletionContext {
  windows: readonly number[];
}

export function signature(spec: CommandSpec): string {
  return [spec.name, ...spec.params.map((x) => (x.optional ? `[${x.name}]` : `<${x.name}>`))].join(" ");
}

/** "Sample03" from 3, "3", "03" or "sample3"; undefined when there is no such sample. */
export function findSampleName(word: string): string | undefined {
  const w = word.trim().toLowerCase();
  const direct = SAMPLES.find((s) => s.name.toLowerCase() === w);
  if (direct) return direct.name;
  const m = /^(?:sample)?0*(\d+)$/.exec(w);
  if (!m) return undefined;
  const name = `Sample${String(Number(m[1])).padStart(2, "0")}`;
  return SAMPLES.some((s) => s.name === name) ? name : undefined;
}

// ---------------------------------------------------------------- parsing

export type Parsed = { ok: true; spec: CommandSpec; args: string[] } | { ok: false; empty?: boolean; error: string };

function checkParam(spec: CommandSpec, param: ParamSpec, word: string): { value: string } | { error: string } {
  const bad = (what: string): { error: string } => ({ error: `${spec.name}: ${param.name} ${what}` });
  switch (param.kind) {
    case "int": {
      if (!/^-?\d+$/.test(word)) return bad("must be a whole number");
      const n = Number(word);
      const min = param.min ?? Number.MIN_SAFE_INTEGER;
      const max = param.max ?? Number.MAX_SAFE_INTEGER;
      if (n < min || n > max) return bad(param.max === undefined ? `must be ${min} or more` : `must be from ${min} to ${max}`);
      return { value: String(n) };
    }
    case "number": {
      if (!/^\d+(\.\d+)?$/.test(word)) return bad("must be a number");
      const n = Number(word);
      const min = param.min ?? 0;
      const max = param.max ?? Number.MAX_SAFE_INTEGER;
      if (n < min || n > max) return bad(`must be from ${min} to ${max}`);
      return { value: String(n) };
    }
    case "enum": {
      const v = (param.values ?? []).find((x) => x === word.toLowerCase());
      return v ? { value: v } : bad(`must be ${(param.values ?? []).join(" or ")}`);
    }
    case "sample": {
      const s = findSampleName(word);
      return s ? { value: s } : bad(`"${word}" is not a sample, see biotope.list`);
    }
    case "colony": {
      const c = findColony(word);
      return c ? { value: c.id } : bad(`"${word}" is not a colony, see colony.list`);
    }
    case "rule": {
      const w = word.toLowerCase();
      if (w === "life" || w === "modulo2") return { value: w };
      try {
        parseRule(word);
        return { value: word };
      } catch (e) {
        return bad(`must be life, modulo2, a rule set name or a rule: ${(e as Error).message}`);
      }
    }
    case "color":
      return isColorWord(word) ? { value: word.toLowerCase() } : bad(`must be auto, ${Object.keys(NAMED_COLORS).join(", ")} or #rrggbb`);
    case "command": {
      const c = findCommand(word);
      return c ? { value: c.name } : bad(`"${word}" is not a command`);
    }
  }
}

/** Splits, finds the command and checks every argument. The args come back in their canonical spelling. */
export function parseCommand(line: string): Parsed {
  const words = line.trim().split(/\s+/).filter((w) => w !== "");
  if (words.length === 0) return { ok: false, empty: true, error: "" };
  const spec = findCommand(words[0] as string);
  if (!spec) {
    const near = COMMAND_NAMES.filter((n) => n.startsWith((words[0] as string).toLowerCase()));
    return { ok: false, error: `Unknown command "${words[0]}".${near.length > 0 ? ` Did you mean ${near.slice(0, 4).join(", ")}?` : ""} Type help.` };
  }
  const given = words.slice(1);
  const required = spec.params.filter((x) => !x.optional).length;
  if (given.length < required) return { ok: false, error: `${spec.name} needs ${spec.params[given.length]?.name}. Usage: ${signature(spec)}` };
  if (given.length > spec.params.length) return { ok: false, error: `${spec.name} has too many arguments. Usage: ${signature(spec)}` };
  const args: string[] = [];
  for (let i = 0; i < given.length; i++) {
    const r = checkParam(spec, spec.params[i] as ParamSpec, given[i] as string);
    if ("error" in r) return { ok: false, error: r.error };
    args.push(r.value);
  }
  return { ok: true, spec, args };
}

// ---------------------------------------------------------------- help

export function helpLines(topic?: string): string[] {
  if (topic) {
    const c = findCommand(topic);
    if (!c) return [`Unknown command "${topic}".`];
    const lines = [signature(c), `  ${c.description}`];
    for (const x of c.params) {
      const what = x.kind === "number" ? `number${x.min !== undefined && x.max !== undefined ? ` ${x.min}–${x.max}` : ""}` : x.kind === "enum" ? (x.values ?? []).join(" | ") : x.kind === "int" ? `whole number${x.min !== undefined && x.max !== undefined ? ` ${x.min}–${x.max}` : x.min !== undefined ? ` ≥ ${x.min}` : ""}` : x.kind;
      lines.push(`  ${x.name}: ${what}${x.optional ? " (optional)" : ""}`);
    }
    if (c.menu?.accel) lines.push(`  Menu: ${c.menu.section} ▸ ${c.menu.label} (${c.menu.accel.replace("CmdOrCtrl", "Cmd")})`);
    return lines;
  }
  const width = Math.max(...COMMANDS.map((c) => signature(c).length));
  return ["Commands (Tab completes, ↑↓ recalls, help <command> describes one):", ...COMMANDS.map((c) => `  ${signature(c).padEnd(width)}  ${c.description}`)];
}

// ---------------------------------------------------------------- suggestions and Tab

interface Spot {
  /** The line without the word being typed. */
  base: string;
  /** The word being typed (may be empty). */
  prefix: string;
  /** What could complete it. */
  candidates: string[];
  /** The command and the index of the argument being typed; undefined while typing the command itself. */
  spec?: CommandSpec;
  argIndex?: number;
}

export function candidatesFor(param: ParamSpec, ctx: CompletionContext): string[] {
  switch (param.kind) {
    case "enum":
      return [...(param.values ?? [])];
    case "sample":
      return SAMPLES.map((s) => s.name);
    case "colony":
      return COLONIES.map((c) => c.id);
    case "rule":
      return ["life", "modulo2", ...RULE_SETS.map((r) => r.id)];
    case "color":
      return ["auto", ...Object.keys(NAMED_COLORS)];
    case "command":
      return [...COMMAND_NAMES];
    case "number":
      return [];
    case "int":
      return param.name === "id" ? ctx.windows.map(String) : [];
  }
}

function spot(line: string, ctx: CompletionContext): Spot {
  const trailing = /\s$/.test(line) || line === "";
  const words = line.trim().split(/\s+/).filter((w) => w !== "");
  const prefix = trailing ? "" : (words[words.length - 1] ?? "");
  const base = trailing ? line : line.slice(0, line.length - prefix.length);
  const starts = (c: string): boolean => c.toLowerCase().startsWith(prefix.toLowerCase()) && c.toLowerCase() !== prefix.toLowerCase();
  if (words.length === 0 || (words.length === 1 && !trailing)) return { base, prefix, candidates: COMMAND_NAMES.filter(starts) };
  const spec = findCommand(words[0] as string);
  const argIndex = trailing ? words.length - 1 : words.length - 2;
  const param = spec?.params[argIndex];
  if (!spec || !param) return { base, prefix, candidates: [], spec, argIndex };
  return { base, prefix, candidates: candidatesFor(param, ctx).filter(starts), spec, argIndex };
}

export interface Suggestion {
  /** The grey text after the cursor. */
  text: string;
  /** True when Tab or → would accept it (a completion); false for a mere hint of the arguments. */
  accepts: boolean;
}

/** The grey inline suggestion for the line as typed so far. */
export function suggest(line: string, ctx: CompletionContext): Suggestion {
  if (line.trim() === "") return { text: "", accepts: false };
  const s = spot(line, ctx);
  const first = s.candidates[0];
  if (first !== undefined) return { text: first.slice(s.prefix.length), accepts: true };
  if (s.prefix === "" || s.spec === undefined) {
    // nothing to complete: show the arguments still to come
    const spec = s.spec ?? findCommand(line.trim());
    if (!spec) return { text: "", accepts: false };
    const from = s.spec ? (s.argIndex ?? 0) : 0;
    const rest = spec.params.slice(from).map((x) => (x.optional ? `[${x.name}]` : `<${x.name}>`));
    if (rest.length === 0) return { text: "", accepts: false };
    return { text: (/\s$/.test(line) ? "" : " ") + rest.join(" "), accepts: false };
  }
  return { text: "", accepts: false };
}

export interface Completion {
  line: string;
  /** All candidates when there is more than one (for listing). */
  options: string[];
}

/** Tab: completes the word being typed as far as it is unambiguous. */
export function complete(line: string, ctx: CompletionContext): Completion {
  const s = spot(line, ctx);
  const c = s.candidates;
  if (c.length === 0) return { line, options: [] };
  if (c.length === 1) return { line: s.base + (c[0] as string) + " ", options: [] };
  let common = c[0] as string;
  for (const x of c) {
    let i = 0;
    while (i < common.length && i < x.length && common[i]?.toLowerCase() === x[i]?.toLowerCase()) i++;
    common = common.slice(0, i);
  }
  return { line: common.length > s.prefix.length ? s.base + common : line, options: c };
}
