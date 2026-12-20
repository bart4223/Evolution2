import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalRule,
  captureBiotope,
  complete,
  createHabitat,
  createRng,
  formatRule,
  Habitat,
  History,
  historyCapacity,
  parseBiotope,
  parseCommand,
  parseRule,
  processName,
  RULE_SETS,
  SAMPLES,
  shiftHue,
  stringifyBiotope,
  validateBiotope,
} from "../src/core/index.ts";
import type { Biotope } from "../src/core/index.ts";

const RED = 0xc0392b;
const BLUE = 0x2a6fdb;

function gliderHabitat(seed = 1): Habitat {
  const h = new Habitat({ width: 20, height: 20, edge: "torus", rng: createRng(seed) });
  h.placeColony("Spaceship", 2, 2, RED);
  return h;
}

describe("rule sets", () => {
  it("all parse and have unique names", () => {
    assert.equal(new Set(RULE_SETS.map((r) => r.id)).size, RULE_SETS.length);
    for (const r of RULE_SETS) assert.equal(formatRule(parseRule(r.rule)), r.rule, r.id);
  });
  it("are found by name, spelled in any way", () => {
    assert.equal(formatRule(parseRule("highlife")), "B36/S23");
    assert.equal(formatRule(parseRule("Day-and-Night")), "B3678/S34678");
    assert.equal(formatRule(parseRule("daynight")), "B3678/S34678");
    assert.equal(canonicalRule("seeds"), "B2/S");
    assert.equal(canonicalRule("b3/s23"), "b3/s23");
    assert.throws(() => parseRule("nonsense"));
  });
  it("show their name as the process name", () => {
    assert.equal(processName({ type: "rule", rule: "B36/S23" }), "HighLife");
    assert.equal(processName({ type: "rule", rule: "B35/S2" }), "Rule B35/S2");
  });
  it("HighLife differs from Life: a replicator needs B6", () => {
    const life = new Habitat({ width: 30, height: 30, edge: "torus", rng: createRng(1) });
    const hl = new Habitat({ width: 30, height: 30, edge: "torus", rule: parseRule("highlife"), rng: createRng(1) });
    for (const h of [life, hl]) h.placeColony("Acorn", 10, 12, RED);
    for (let i = 0; i < 40; i++) {
      life.step();
      hl.step();
    }
    assert.ok(life.differences(hl) > 0);
  });
});

describe("snapshots and history", () => {
  it("restore puts everything back, including the random generator", () => {
    const h = createHabitat(SAMPLES[2] as Biotope, createRng(7));
    for (let i = 0; i < 5; i++) h.step();
    const snap = h.snapshot();
    const ref: Array<[number, number, number]> = [];
    for (let i = 0; i < 10; i++) {
      h.step();
      ref.push([h.stats.count, h.stats.maxAge, h.stats.generation]);
    }
    h.restore(snap);
    assert.equal(h.stats.generation, 5);
    for (let i = 0; i < 10; i++) {
      h.step();
      assert.deepEqual([h.stats.count, h.stats.maxAge, h.stats.generation], ref[i]);
    }
  });
  it("a snapshot is a copy, not a view", () => {
    const h = gliderHabitat();
    const snap = h.snapshot();
    h.clear();
    assert.equal(h.stats.count, 0);
    h.restore(snap);
    assert.equal(h.stats.count, 9);
  });
  it("restore refuses a snapshot of another size", () => {
    const a = new Habitat({ width: 5, height: 5 });
    const b = new Habitat({ width: 6, height: 5 });
    assert.throws(() => a.restore(b.snapshot()));
  });
  it("History goes back and forward, and a new step cuts the way forward", () => {
    const h = gliderHabitat();
    const hist = new History(100);
    const states: number[] = [];
    for (let i = 0; i < 4; i++) {
      hist.record(h.snapshot());
      h.step();
      states.push(h.stats.generation);
    }
    assert.equal(hist.depth, 4);
    const s = hist.back(h.snapshot());
    assert.ok(s);
    h.restore(s);
    assert.equal(h.stats.generation, 3);
    assert.ok(hist.canForward);
    const f = hist.forward(h.snapshot());
    assert.ok(f);
    h.restore(f);
    assert.equal(h.stats.generation, 4);
    assert.ok(!hist.canForward);
    hist.back(h.snapshot());
    hist.record(h.snapshot());
    assert.ok(!hist.canForward);
  });
  it("History keeps at most `capacity` steps", () => {
    const h = gliderHabitat();
    const hist = new History(3);
    for (let i = 0; i < 10; i++) hist.record(h.snapshot());
    assert.equal(hist.depth, 3);
    assert.equal(hist.back(h.snapshot()) !== undefined, true);
  });
  it("the capacity shrinks with the habitat size", () => {
    assert.ok(historyCapacity(80 * 80) >= 500);
    assert.ok(historyCapacity(500 * 500) < historyCapacity(80 * 80));
    assert.ok(historyCapacity(10_000_000) >= 10);
  });
  it("going back and forth replays exactly the same generations", () => {
    const h = createHabitat(SAMPLES[12] as Biotope, createRng(3));
    const hist = new History(100);
    const log: number[] = [];
    for (let i = 0; i < 20; i++) {
      hist.record(h.snapshot());
      h.step();
      log.push(h.stats.count);
    }
    for (let i = 0; i < 20; i++) {
      const s = hist.back(h.snapshot());
      assert.ok(s);
      h.restore(s);
    }
    assert.equal(h.stats.generation, 0);
    for (let i = 0; i < 20; i++) {
      const s = hist.forward(h.snapshot());
      assert.ok(s);
      h.restore(s);
      assert.equal(h.stats.count, log[i]);
    }
  });
});

describe("compare", () => {
  it("two habitats from one snapshot stay equal under the same rule and differ under another", () => {
    const a = createHabitat(SAMPLES[6] as Biotope, createRng(4));
    const b = new Habitat({ width: a.width, height: a.height, edge: a.edge, rng: createRng(99) });
    b.restore(a.snapshot());
    for (let i = 0; i < 30; i++) {
      a.step();
      b.step();
    }
    assert.equal(a.differences(b), 0);
    b.rule = parseRule("daynight");
    for (let i = 0; i < 10; i++) {
      a.step();
      b.step();
    }
    assert.ok(a.differences(b) > 0);
  });
  it("differences is -1 for habitats of different sizes", () => {
    assert.equal(new Habitat({ width: 5, height: 5 }).differences(new Habitat({ width: 6, height: 5 })), -1);
  });
});

describe("evolution", () => {
  it("is off by default, and off means the old behavior", () => {
    const h = new Habitat({ width: 10, height: 10 });
    assert.equal(h.mutation, null);
    h.mutation = 0.5;
    h.mutation = null;
    assert.equal(h.mutation, null);
  });
  it("without mutation and with one species it behaves like the plain rule (up to colors)", () => {
    const plain = gliderHabitat(5);
    const evo = gliderHabitat(5);
    evo.mutation = 0;
    for (let i = 0; i < 25; i++) {
      plain.step();
      evo.step();
      assert.equal(plain.differences(evo), 0);
    }
  });
  it("every species lives by its own rule", () => {
    const h = new Habitat({ width: 30, height: 12, edge: "torus", rng: createRng(1) });
    h.mutation = 0;
    h.setSpecies(RED, parseRule("B3/S23"));
    h.setSpecies(BLUE, parseRule("B3/S")); // blue creatures never survive
    h.add(3, 5, RED);
    h.add(4, 5, RED);
    h.add(5, 5, RED); // a blinker
    h.add(20, 5, BLUE);
    h.add(21, 5, BLUE);
    h.add(22, 5, BLUE);
    h.step();
    assert.equal(h.get(4, 4)?.color, RED);
    assert.equal(h.get(21, 5), null, "the blue middle creature does not survive");
    assert.equal(h.get(21, 4)?.color, BLUE, "blue still has births (B3)");
  });
  it("the species with most neighbors claims a newborn cell", () => {
    const h = new Habitat({ width: 9, height: 9, edge: "bounded", rng: createRng(2) });
    h.mutation = 0;
    for (const [x, y, c] of [[3, 3, RED], [4, 3, RED], [5, 3, BLUE]] as const) h.add(x, y, c);
    h.step();
    assert.equal(h.get(4, 4)?.color, RED, "two red and one blue neighbor");
  });
  it("mutation creates new species with changed rules, deterministically", () => {
    const run = (seed: number): string => {
      const h = new Habitat({ width: 60, height: 60, edge: "torus", rng: createRng(seed) });
      h.mutation = 0.05;
      h.placeColony("Acorn", 28, 28, 0x2e9e4f);
      for (let i = 0; i < 150; i++) h.step();
      return h
        .speciesCounts()
        .map((s) => `${s.color}:${s.count}:${formatRule(s.rule)}`)
        .join(",");
    };
    const a = run(11);
    assert.equal(a, run(11));
    assert.notEqual(a, run(12));
    assert.ok(a.split(",").length > 1, "more than one species");
    assert.ok(!a.includes("B0"), "a mutated rule never gets birth at 0 neighbors");
  });
  it("mutation 0 never creates a species", () => {
    const h = new Habitat({ width: 40, height: 40, edge: "torus", rng: createRng(1) });
    h.mutation = 0;
    h.placeColony("Acorn", 18, 18, 0x2e9e4f);
    for (let i = 0; i < 80; i++) h.step();
    assert.equal(h.speciesCounts().length, 1);
  });
  it("snapshots keep the species", () => {
    const h = new Habitat({ width: 40, height: 40, edge: "torus", rng: createRng(1) });
    h.mutation = 0.1;
    h.placeColony("Acorn", 18, 18, 0x2e9e4f);
    for (let i = 0; i < 40; i++) h.step();
    const snap = h.snapshot();
    const before = h.speciesTable.size;
    for (let i = 0; i < 40; i++) h.step();
    h.restore(snap);
    assert.equal(h.speciesTable.size, before);
  });
  it("shiftHue changes the color and keeps it visible", () => {
    for (const c of [0x000000, 0x005a00, 0xc0392b, 0xffffff]) {
      const d = shiftHue(c, 40);
      assert.notEqual(d, c);
      assert.ok(d >= 0 && d <= 0xffffff);
    }
    assert.notEqual(shiftHue(RED, 30), shiftHue(RED, -30));
  });
});

describe("biotopes with evolution", () => {
  const base = { format: "evolution-biotope", version: 1, name: "E", width: 10, height: 10, edge: "torus" };
  it("accepts species and mutation, with rule names", () => {
    const r = validateBiotope({ ...base, evolution: { mutation: 0.01, species: [{ color: "#C0392B", rule: "highlife" }] } });
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.biotope?.evolution, { mutation: 0.01, species: [{ color: "#c0392b", rule: "B36/S23" }] });
  });
  it("a missing mutation means 0, and species are optional", () => {
    assert.deepEqual(validateBiotope({ ...base, evolution: {} }).biotope?.evolution, { mutation: 0, species: [] });
  });
  it("reports errors with paths", () => {
    const r = validateBiotope({ ...base, evolution: { mutation: 2, species: [{ color: "red", rule: "B3" }, 5] } });
    const paths = r.errors.map((e) => e.path);
    assert.ok(paths.includes("evolution.mutation"));
    assert.ok(paths.includes("evolution.species[0].color"));
    assert.ok(paths.includes("evolution.species[0].rule"));
    assert.ok(paths.includes("evolution.species[1]"));
  });
  it("process rules given by name are stored as rules", () => {
    const r = validateBiotope({ ...base, process: { type: "rule", rule: "seeds" } });
    assert.deepEqual(r.biotope?.process, { type: "rule", rule: "B2/S" });
  });
  it("create, capture, stringify and parse again keeps the evolution", () => {
    const sample = SAMPLES.find((s) => s.name === "Sample17") as Biotope;
    const h = createHabitat(sample, createRng(1));
    assert.equal(h.mutation, 0);
    assert.equal(formatRule(h.speciesRule(0x2a6fdb)), "B36/S23");
    const captured = captureBiotope(h, "Copy", sample.process);
    assert.equal(captured.evolution?.species.length, 2);
    const again = parseBiotope(stringifyBiotope(captured));
    assert.deepEqual(again.errors, []);
    assert.deepEqual(again.biotope, captured);
    const h2 = createHabitat(again.biotope as Biotope, createRng(2));
    assert.equal(formatRule(h2.speciesRule(0x2a6fdb)), "B36/S23");
  });
  it("without evolution nothing is added", () => {
    const h = createHabitat(SAMPLES[0] as Biotope, createRng(1));
    assert.equal(captureBiotope(h, "x", { type: "life" }).evolution, undefined);
  });
  it("the new samples work: kingdoms compete, mutation makes species", () => {
    const kingdoms = createHabitat(SAMPLES.find((s) => s.name === "Sample17") as Biotope, createRng(5));
    for (let i = 0; i < 200; i++) kingdoms.step();
    assert.ok(kingdoms.stats.count > 0);
    const evo = createHabitat(SAMPLES.find((s) => s.name === "Sample18") as Biotope, createRng(5));
    for (let i = 0; i < 250; i++) evo.step();
    assert.ok(evo.speciesCounts().length > 3);
  });
});

describe("commands of phase 5", () => {
  it("parses back, compare, evolve, species", () => {
    const ok = (line: string): string[] => {
      const r = parseCommand(line);
      assert.ok(r.ok, line + (r.ok ? "" : ": " + r.error));
      return r.args;
    };
    assert.deepEqual(ok("back 3"), ["3"]);
    assert.deepEqual(ok("compare highlife"), ["highlife"]);
    assert.deepEqual(ok("compare B36/S23"), ["B36/S23"]);
    assert.deepEqual(ok("process daynight"), ["daynight"]);
    assert.deepEqual(ok("evolve on 0.5"), ["on", "0.5"]);
    assert.deepEqual(ok("evolve"), []);
    assert.deepEqual(ok("species.set red seeds"), ["red", "seeds"]);
    ok("species");
    ok("process.list");
  });
  it("rejects bad arguments", () => {
    for (const line of ["back 0", "evolve on 101", "evolve on abc", "evolve maybe", "compare", "compare nonsense", "species.set red"]) assert.ok(!parseCommand(line).ok, line);
  });
  it("completes rule set names", () => {
    assert.equal(complete("process hig", { windows: [] }).line, "process highlife ");
    assert.equal(complete("compare day", { windows: [] }).line, "compare daynight ");
  });
});
