import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Biotope } from "../src/core/index.ts";
import {
  captureBiotope,
  createHabitat,
  createRng,
  formatColor,
  parseBiotope,
  NEW_SAMPLES,
  ORIGINAL_SAMPLES,
  SAMPLES,
  stringifyBiotope,
  validateBiotope,
} from "../src/core/index.ts";

const good = {
  format: "evolution-biotope",
  version: 1,
  name: "Test",
  width: 20,
  height: 10,
  process: { type: "life" },
  edge: "bounded",
  colonies: [{ type: "SpaceInvader", x: 2, y: 1, color: "#2e9e4f" }],
  cells: [{ x: 15, y: 5, color: "#c0392b" }],
};

function withChange(change: Record<string, unknown>): unknown {
  return { ...good, ...change };
}

function errorPaths(input: unknown): string[] {
  return validateBiotope(input).errors.map((e) => e.path);
}

describe("biotope validation", () => {
  it("accepts a good biotope and fills defaults", () => {
    const r = validateBiotope(good);
    assert.deepEqual(r.errors, []);
    assert.equal(r.biotope?.name, "Test");
    const minimal = validateBiotope({ format: "evolution-biotope", version: 1, name: "M", width: 5, height: 5 });
    assert.equal(minimal.biotope?.edge, "bounded");
    assert.deepEqual(minimal.biotope?.process, { type: "life" });
    assert.deepEqual(minimal.biotope?.colonies, []);
  });
  it("normalizes the colony type", () => {
    const r = validateBiotope(withChange({ colonies: [{ type: "space invader", x: 0, y: 0 }] }));
    assert.equal(r.biotope?.colonies[0]?.type, "SpaceInvader");
  });
  it("reports errors with the path of the field", () => {
    assert.deepEqual(errorPaths(withChange({ format: "x" })), ["format"]);
    assert.deepEqual(errorPaths(withChange({ version: 2 })), ["version"]);
    assert.deepEqual(errorPaths(withChange({ name: " " })), ["name"]);
    assert.deepEqual(errorPaths(withChange({ width: 0 })), ["width"]);
    assert.deepEqual(errorPaths(withChange({ height: 1.5 })), ["height"]);
    assert.deepEqual(errorPaths(withChange({ width: 501 })), ["width"]);
    assert.deepEqual(errorPaths(withChange({ edge: "ring" })), ["edge"]);
    assert.deepEqual(errorPaths(withChange({ edge: "torus", width: 2 })), ["edge"]);
    assert.deepEqual(errorPaths(withChange({ process: { type: "chaos" } })), ["process.type"]);
    assert.deepEqual(errorPaths(withChange({ process: { type: "rule", rule: "B9/S" } })), ["process.rule"]);
    assert.deepEqual(errorPaths(withChange({ process: { type: "rule" } })), ["process.rule"]);
    assert.deepEqual(errorPaths(withChange({ colonies: [{ type: "Nope", x: 0, y: 0 }] })), ["colonies[0].type"]);
    assert.deepEqual(errorPaths(withChange({ colonies: [{ type: "Blinker", x: "a", y: 0 }] })), ["colonies[0].x"]);
    assert.deepEqual(errorPaths(withChange({ colonies: [{ type: "Blinker", x: 0, y: 0, color: "green" }] })), ["colonies[0].color"]);
    assert.deepEqual(errorPaths(withChange({ cells: [{ x: 0, y: 0, age: 0 }] })), ["cells[0].age"]);
    assert.deepEqual(errorPaths(withChange({ cells: "no" })), ["cells"]);
    assert.deepEqual(errorPaths(withChange({ random: { min: 5, max: 2 } })), ["random.min"]);
    assert.deepEqual(errorPaths("text"), [""]);
    assert.deepEqual(errorPaths(null), [""]);
  });
  it("collects several errors at once and gives no biotope", () => {
    const r = validateBiotope(withChange({ name: "", width: 0, edge: "ring" }));
    assert.equal(r.biotope, undefined);
    assert.deepEqual(r.errors.map((e) => e.path).sort(), ["edge", "name", "width"]);
  });
  it("gives notes, not errors, for things that are skipped", () => {
    const r = validateBiotope(
      withChange({
        colonies: [{ type: "SpaceInvader", x: 15, y: 5 }],
        cells: [{ x: 99, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 1 }],
        extra: 1,
      }),
    );
    assert.deepEqual(r.errors, []);
    const paths = r.notes.map((n) => n.path);
    assert.ok(paths.includes("colonies[0]"));
    assert.ok(paths.includes("cells[0]"));
    assert.ok(paths.includes("cells[2]"));
    assert.ok(paths.includes("extra"));
  });
  it("parses JSON text and reports syntax errors", () => {
    assert.deepEqual(parseBiotope(JSON.stringify(good)).errors, []);
    const bad = parseBiotope("{ not json");
    assert.equal(bad.errors.length, 1);
    assert.match(bad.errors[0]?.message ?? "", /Not valid JSON/);
  });
});

describe("biotope to habitat", () => {
  it("builds the habitat from colonies and cells", () => {
    const b = validateBiotope(good).biotope as Biotope;
    const h = createHabitat(b, createRng(1));
    assert.equal(h.width, 20);
    assert.equal(h.height, 10);
    assert.equal(h.stats.count, 44 + 1);
    assert.equal(h.get(15, 5)?.color, 0xc0392b);
    assert.equal(h.get(2 + 2, 1)?.color, 0x2e9e4f);
  });
  it("uses the process and edge of the biotope", () => {
    const b = validateBiotope(withChange({ process: { type: "modulo2" }, edge: "torus", colonies: [], cells: [{ x: 5, y: 5 }] })).biotope as Biotope;
    const h = createHabitat(b, createRng(1));
    assert.equal(h.edge, "torus");
    h.step();
    assert.equal(h.stats.count, 8);
  });
  it("saves and loads again without loss", () => {
    const h = createHabitat(validateBiotope(good).biotope as Biotope, createRng(3));
    for (let i = 0; i < 7; i++) h.step();
    const text = stringifyBiotope(captureBiotope(h, "Saved", { type: "life" }, "after 7 generations"));
    const back = parseBiotope(text);
    assert.deepEqual(back.errors, []);
    const h2 = createHabitat(back.biotope as Biotope, createRng(9));
    const dump = (x: typeof h): string[] => {
      const out: string[] = [];
      x.forEach((cx, cy, color, age) => out.push(`${cx},${cy},${formatColor(color)},${age}`));
      return out;
    };
    assert.deepEqual(dump(h2), dump(h));
    assert.equal(back.biotope?.description, "after 7 generations");
  });
  it("writes readable JSON with one line per cell", () => {
    const h = createHabitat(validateBiotope(good).biotope as Biotope, createRng(3));
    const text = stringifyBiotope(captureBiotope(h, "Saved", { type: "life" }));
    const lines = text.split("\n");
    assert.equal(lines.filter((l) => l.includes('"x":')).length, 45);
    assert.ok(lines.every((l) => l.length < 80));
    assert.ok(text.endsWith("}\n"));
  });
});

describe("the samples", () => {
  it("are all valid", () => {
    assert.equal(ORIGINAL_SAMPLES.length, 8);
    assert.equal(SAMPLES.length, ORIGINAL_SAMPLES.length + NEW_SAMPLES.length);
    assert.equal(new Set(SAMPLES.map((s) => s.name)).size, SAMPLES.length);
    for (const s of SAMPLES) {
      const r = validateBiotope(JSON.parse(JSON.stringify(s)));
      assert.deepEqual(r.errors, [], s.name);
      assert.deepEqual(r.notes, [], s.name);
    }
  });
  it("start with the expected number of creatures", () => {
    const expected: Record<string, number> = {
      Sample01: 3 * 3 + 2 * 6,
      Sample02: 3 + 6 + 6 + 6 + 16,
      Sample03: 6 + 8 + 3 + 6 + 18 + 18,
      Sample04: 5,
      Sample05: 2 * 14,
      Sample06: 5,
      Sample08: 44,
    };
    for (const s of ORIGINAL_SAMPLES) {
      const h = createHabitat(s, createRng(1));
      if (s.name === "Sample07") {
        assert.ok(h.stats.count > 150 && h.stats.count <= 400, `Sample07 has ${h.stats.count}`);
      } else {
        assert.equal(h.stats.count, expected[s.name], s.name);
      }
    }
  });
  it("run for 200 generations without trouble", () => {
    for (const s of SAMPLES) {
      const h = createHabitat(s, createRng(5));
      for (let i = 0; i < 200; i++) h.step();
      assert.ok(h.stats.generation >= 1, s.name);
    }
  });
  it("Sample01 oscillates forever: blinkers and clocks stay put", () => {
    const h = createHabitat(SAMPLES[0] as Biotope, createRng(1));
    for (let i = 0; i < 100; i++) h.step();
    assert.equal(h.stats.count, 21);
  });
  it("the random sample is repeatable with a seed and differs without one", () => {
    const base = SAMPLES[6] as Biotope;
    const seeded: Biotope = { ...base, random: { min: 200, max: 400, seed: 42 } };
    const count = (b: Biotope, seed: number): number => createHabitat(b, createRng(seed)).stats.count;
    assert.equal(count(seeded, 1), count(seeded, 2));
    assert.notEqual(count(base, 1), count(base, 2));
  });
});

describe("the new samples", () => {
  const step = (name: string, n: number): ReturnType<typeof createHabitat> => {
    const b = SAMPLES.find((x) => x.name === name) as Biotope;
    const h = createHabitat(b, createRng(1));
    for (let i = 0; i < n; i++) h.step();
    return h;
  };
  it("the spaceships on the torus keep their 27 creatures", () => {
    assert.equal(step("Sample11", 0).stats.count, 27);
    assert.equal(step("Sample11", 400).stats.count, 27);
  });
  it("Diehard dies in generation 130", () => {
    assert.ok(step("Sample16", 129).stats.count > 0);
    assert.equal(step("Sample16", 130).stats.count, 0);
  });
  it("the glider gun keeps growing", () => {
    assert.ok(step("Sample09", 300).stats.count > step("Sample09", 150).stats.count);
  });
  it("the Seeds sample explodes", () => {
    assert.ok(step("Sample15", 60).stats.count > 1000);
  });
  it("the ModuloTwo sample copies itself", () => {
    assert.equal(step("Sample14", 1).stats.count, 8);
  });
});
