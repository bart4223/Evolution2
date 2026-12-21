// What each command of the table does. The table itself (names, arguments, help) is in core/commands.ts;
// here every entry gets its implementation, and a check makes sure none is missing.

import type { Biotope, CompletionContext, ProcessSpec } from "../core/index.ts";
import { canonicalRule, colorByWord, COLONIES, COMMANDS, findRuleSet, formatColor, formatRule, helpLines, parseCommand, parseRule, processName, RULE_SETS, SAMPLES } from "../core/index.ts";
import type { HabitatWindow } from "./habitat-window.ts";
import { blankBiotope } from "./habitat-window.ts";

export interface ShellEnv {
  windows(): HabitatWindow[];
  current(): HabitatWindow | undefined;
  select(w: HabitatWindow): void;
  open(b: Biotope): HabitatWindow;
  openEditor(b?: Biotope): void;
  followEditor(b: Biotope): void;
  save(b: Biotope): Promise<void>;
  openFile(): Promise<void>;
  look(): boolean;
  setLook(modern: boolean): void;
  restore(): boolean;
  setRestore(on: boolean): void;
  toggleConsole(): void;
  saveLog(): Promise<void>;
  clearLog(): void;
  print(text: string): void;
}

type Handler = (args: string[]) => void | Promise<void>;

export interface Shell {
  /** Runs a line; resolves true when it worked. Problems are printed as errors. */
  run(line: string): Promise<boolean>;
  context(): CompletionContext;
}

export function createShell(env: ShellEnv, fail: (text: string) => void): Shell {
  const cur = (): HabitatWindow => {
    const w = env.current();
    if (!w) throw new Error("No habitat is open. Use habitat.new or biotope.load <sample> new.");
    return w;
  };
  const byId = (id: number): HabitatWindow => {
    const w = env.windows().find((x) => x.id === id);
    if (!w) throw new Error(`There is no habitat ${id}. See habitat.list.`);
    return w;
  };
  const onOff = (arg: string | undefined, now: boolean): boolean => (arg === undefined ? !now : arg === "on");
  const num = (s: string | undefined, fallback: number): number => (s === undefined ? fallback : Number(s));
  const colorOf = (word: string | undefined): number | undefined => (word === undefined || word === "auto" ? undefined : colorByWord(word));
  const specOf = (word: string): ProcessSpec => (word === "life" || word === "modulo2" ? { type: word } : { type: "rule", rule: canonicalRule(word) });
  const label = (w: HabitatWindow): string => `Habitat ${w.id} (${w.source.name})`;

  const handlers: Record<string, Handler> = {
    help: ([topic]) => env.print(helpLines(topic).join("\n")),

    "habitat.new": ([w, h]) => {
      const win = env.open(blankBiotope(num(w, 80), num(h, num(w, 80))));
      env.print(`${label(win)} opened.`);
    },
    "habitat.close": ([id]) => {
      const w = id === undefined ? cur() : byId(Number(id));
      const name = label(w);
      w.destroy();
      env.print(`${name} closed.`);
    },
    "habitat.list": () => {
      const list = env.windows();
      if (list.length === 0) return env.print("No habitats are open.");
      const now = env.current();
      env.print(list.map((w) => `${w === now ? "*" : " "} ${w.id}  ${w.source.name} · ${processName(w.processSpec)} · ${w.habitat.edge} · ${w.habitat.width} × ${w.habitat.height} · generation ${w.habitat.stats.generation}${w.running ? " · running" : ""}`).join("\n"));
    },
    "habitat.select": ([id]) => {
      const w = byId(Number(id));
      env.select(w);
      env.print(`${label(w)} is now the current habitat.`);
    },

    start: () => cur().setRunning(true),
    stop: () => cur().setRunning(false),
    step: ([n]) => {
      const w = cur();
      if (w.running) throw new Error("The habitat is running. Use stop first.");
      for (let i = 0; i < num(n, 1); i++) w.stepForward();
      env.print(`Generation ${w.habitat.stats.generation}, ${w.habitat.stats.count} creatures.`);
    },
    back: ([n]) => {
      const w = cur();
      if (w.running) throw new Error("The habitat is running. Use stop first.");
      let done = 0;
      for (let i = 0; i < num(n, 1) && w.stepBack(); i++) done++;
      if (done === 0) throw new Error("Nothing to go back to: the history is empty.");
      env.print(`Generation ${w.habitat.stats.generation}, ${w.habitat.stats.count} creatures (${done} back).`);
    },
    clear: () => cur().clear(),
    reset: () => cur().load(cur().source),
    speed: ([n]) => cur().setSpeed(Number(n)),
    zoom: ([n]) => cur().setZoom(Number(n)),
    grid: ([state]) => {
      const w = cur();
      w.setGrid(onOff(state, w.grid));
    },
    process: ([p]) => {
      const problem = cur().setProcess(specOf(p as string));
      if (problem) throw new Error(problem);
    },
    "process.list": () =>
      env.print(["  life           B3/S23         Conway's Game of Life", "  modulo2        B1357/S1357    The original's ModuloTwo", ...RULE_SETS.map((r) => `  ${r.id.padEnd(14)} ${r.rule.padEnd(14)} ${r.description}`)].join("\n")),
    compare: ([p]) => {
      const w = cur();
      const r = w.compareWith(specOf(p as string));
      if (typeof r === "string") throw new Error(r);
      env.print(`${label(r)} compares ${processName(r.processSpec)} with ${processName(w.processSpec)}.`);
    },
    evolve: ([state, percent]) => {
      const w = cur();
      const on = onOff(state, w.evolving);
      w.setEvolution(on, num(percent, 0.2));
      env.print(on ? `Evolution on: ${num(percent, 0.2)}% of the births mutate.` : "Evolution off.");
    },
    species: () => {
      const w = cur();
      const list = w.habitat.speciesCounts();
      if (list.length === 0) return env.print("No creatures.");
      const shown = list.slice(0, 20).map((x) => {
        const rule = formatRule(x.rule);
        return `  ${formatColor(x.color)}  ${String(x.count).padStart(6)} creatures  ${rule}${findRuleSet(rule) ? ` (${findRuleSet(rule)?.label})` : ""}`;
      });
      env.print([`${list.length} species${w.evolving ? "" : " (evolution is off: all use the habitat's rule)"}:`, ...shown, ...(list.length > 20 ? [`  … and ${list.length - 20} more`] : [])].join("\n"));
    },
    "species.set": ([color, rule]) => {
      const c = colorOf(color);
      if (c === undefined) throw new Error("species.set needs a color, not auto.");
      cur().setSpecies(c, parseRule(rule as string));
      env.print(`${formatColor(c)} now lives by ${formatRule(parseRule(rule as string))}.`);
    },
    edge: ([e]) => {
      const problem = cur().setEdge(e as "bounded" | "torus");
      if (problem) throw new Error(problem);
    },

    "run.all": () => env.windows().forEach((w) => w.setRunning(true)),
    "stop.all": () => env.windows().forEach((w) => w.setRunning(false)),
    "reset.all": () => {
      const list = env.windows().filter((w) => !w.follower);
      list.forEach((w) => w.load(w.source));
      env.print(`${list.length} habitat${list.length === 1 ? "" : "s"} reset.`);
    },
    "step.all": () => env.windows().forEach((w) => !w.running && !w.follower && w.stepForward()),

    "colony.list": () => env.print(COLONIES.map((c) => `  ${c.id.padEnd(15)} ${String(c.points.length).padStart(3)} cells  ${c.label}`).join("\n")),
    "colony.place": ([id, x, y, color]) => cur().placeColony(id as string, Number(x), Number(y), colorOf(color)),
    "creature.add": ([x, y, color]) => {
      if (!cur().addCreature(Number(x), Number(y), colorOf(color))) throw new Error(`${x}, ${y} is outside the habitat.`);
    },
    "creature.remove": ([x, y]) => {
      const w = cur();
      if (!w.habitat.inBounds(Number(x), Number(y))) throw new Error(`${x}, ${y} is outside the habitat.`);
      w.removeCreature(Number(x), Number(y));
    },

    "biotope.list": () => env.print(SAMPLES.map((s) => `  ${s.name}  ${s.width} × ${s.height}  ${s.description ?? ""}`).join("\n")),
    "biotope.load": ([name, where]) => {
      const sample = SAMPLES.find((s) => s.name === name) as Biotope;
      if (where === "new") env.open(sample);
      else {
        cur().load(sample);
        env.followEditor(sample);
      }
      env.print(`${sample.name} loaded.`);
    },
    "biotope.open": () => env.openFile(),
    "biotope.save": () => env.save(cur().snapshot()),
    "biotope.edit": () => env.openEditor(cur().source),
    "editor.open": () => env.openEditor(),

    stats: () => {
      const w = cur();
      const s = w.habitat.stats;
      env.print(`${label(w)}: generation ${s.generation}, creatures ${s.count}, max creatures ${s.maxCount}, max age ${s.maxAge}`);
    },
    look: ([l]) => {
      const modern = l === undefined ? !env.look() : l === "modern";
      env.setLook(modern);
      env.print(`${modern ? "Modern" : "Classic"} look.`);
    },
    restore: ([state]) => {
      const on = onOff(state, env.restore());
      env.setRestore(on);
      env.print(`Restore on start is ${on ? "on" : "off"}.`);
    },
    "console.toggle": () => env.toggleConsole(),
    "log.save": () => env.saveLog(),
    "log.clear": () => env.clearLog(),
  };

  // every command of the table must have an implementation, and the other way round
  const missing = COMMANDS.filter((c) => !handlers[c.name]).map((c) => c.name);
  const extra = Object.keys(handlers).filter((n) => !COMMANDS.some((c) => c.name === n));
  if (missing.length > 0 || extra.length > 0) throw new Error(`Command table and handlers differ: missing ${missing.join(",")} extra ${extra.join(",")}`);

  return {
    async run(line: string): Promise<boolean> {
      const parsed = parseCommand(line);
      if (!parsed.ok) {
        if (!parsed.empty) fail(parsed.error);
        return parsed.empty === true;
      }
      try {
        await (handlers[parsed.spec.name] as Handler)(parsed.args);
        return true;
      } catch (e) {
        fail((e as Error).message);
        return false;
      }
    },
    context: () => ({ windows: env.windows().map((w) => w.id) }),
  };
}
