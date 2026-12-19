import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Habitat as HabitatType } from "../src/core/index.ts";
import {
  ageColor,
  COLONIES,
  EXTRA_COLONIES,
  ORIGINAL_COLONIES,
  createRng,
  findColony,
  formatColor,
  formatRule,
  GREEN_SHADES,
  Habitat,
  LIFE,
  MODULO_TWO,
  parseColor,
  parseRule,
} from "../src/core/index.ts";
import type { Cells } from "./reference.ts";
import { fromPoints, key, lifeBorn, lifeSurvives, moduloBorn, moduloSurvives, sorted, stepReference } from "./reference.ts";

function cellsOf(h: HabitatType): Cells {
  const s: Cells = new Set();
  h.forEach((x, y) => s.add(key(x, y)));
  return s;
}

function habitat(width: number, height: number, extra: Partial<ConstructorParameters<typeof Habitat>[0]> = {}): HabitatType {
  return new Habitat({ width, height, rng: createRng(1), ...extra });
}

describe("rules", () => {
  it("parses and formats B/S rules", () => {
    assert.equal(formatRule(LIFE), "B3/S23");
    assert.equal(formatRule(MODULO_TWO), "B1357/S1357");
    assert.deepEqual(parseRule("B3/S23"), LIFE);
    assert.deepEqual(parseRule(" b36 / s23 "), parseRule("B36/S23"));
    assert.equal(formatRule(parseRule("B2/S")), "B2/S");
  });
  it("rejects malformed rules", () => {
    assert.throws(() => parseRule("23/3"), /B3\/S23/);
    assert.throws(() => parseRule("B9/S1"), /digits 0 to 8/);
    assert.throws(() => parseRule(""), /Rule/);
  });
});

describe("colony catalog", () => {
  it("has the 13 colonies of the original with their cell counts", () => {
    const counts = Object.fromEntries(ORIGINAL_COLONIES.map((c) => [c.id, c.points.length]));
    assert.deepEqual(counts, {
      Simple: 1,
      Blinker: 3,
      Toad: 6,
      Clock: 6,
      Bipole: 6,
      Tripole: 8,
      Skid: 5,
      Pentomino: 5,
      Lost: 14,
      Octogone: 16,
      Pulsator: 18,
      Porpoise: 18,
      SpaceInvader: 44,
    });
  });
  it("lists the originals first, then the new patterns", () => {
    assert.deepEqual(
      COLONIES.map((c) => c.id),
      [...ORIGINAL_COLONIES, ...EXTRA_COLONIES].map((c) => c.id),
    );
    assert.equal(new Set(COLONIES.map((c) => c.id)).size, COLONIES.length);
    assert.equal(findColony("GliderGun")?.points.length, 36);
    assert.equal(findColony("Pulsar")?.points.length, 48);
    assert.equal(findColony("Spaceship")?.points.length, 9);
  });
  it("has unique, non-negative points", () => {
    for (const c of COLONIES) {
      assert.equal(new Set(c.points.map(([x, y]) => key(x, y))).size, c.points.length, c.id);
      for (const [x, y] of c.points) assert.ok(x >= 0 && y >= 0, c.id);
    }
  });
  it("finds colonies ignoring case and spaces", () => {
    assert.equal(findColony("Space Invader")?.id, "SpaceInvader");
    assert.equal(findColony("blinker")?.id, "Blinker");
    assert.equal(findColony("nope"), undefined);
  });
});

describe("generation step against the reference", () => {
  for (const colony of COLONIES) {
    it(`Game of Life: ${colony.id} for 60 generations`, () => {
      const h = habitat(200, 200);
      h.placeColony(colony.id, 90, 90);
      let ref = fromPoints(colony.points, 90, 90);
      for (let g = 1; g <= 60; g++) {
        const stepped = h.step();
        if (ref.size === 0) {
          assert.equal(stepped, false);
          break;
        }
        ref = stepReference(ref, lifeBorn, lifeSurvives);
        assert.deepEqual(sorted(cellsOf(h)), sorted(ref), `${colony.id} generation ${g}`);
      }
    });
  }
  it("ModuloTwo: 30 generations of a Space Invader", () => {
    const h = habitat(200, 200, { rule: MODULO_TWO });
    h.placeColony("SpaceInvader", 95, 95);
    let ref = fromPoints(findColony("SpaceInvader")!.points, 95, 95);
    for (let g = 1; g <= 30; g++) {
      h.step();
      ref = stepReference(ref, moduloBorn, moduloSurvives);
      assert.deepEqual(sorted(cellsOf(h)), sorted(ref), `generation ${g}`);
    }
  });
  it("random soup on a bounded field equals the reference with a dead border", () => {
    const rng = createRng(7);
    const h = habitat(30, 30);
    let ref: Cells = new Set();
    for (let i = 0; i < 300; i++) {
      const x = rng.int(0, 29);
      const y = rng.int(0, 29);
      h.add(x, y);
      ref.add(key(x, y));
    }
    for (let g = 0; g < 20; g++) {
      h.step();
      ref = new Set([...stepReference(ref, lifeBorn, lifeSurvives)].filter((k) => {
        const [x, y] = k.split(",").map(Number) as [number, number];
        return x >= 0 && x < 30 && y >= 0 && y < 30;
      }));
      assert.deepEqual(sorted(cellsOf(h)), sorted(ref), `generation ${g + 1}`);
    }
  });
});

describe("known patterns", () => {
  it("Blinker has period 2", () => {
    const h = habitat(7, 7);
    h.placeColony("Blinker", 2, 2);
    const start = sorted(cellsOf(h));
    h.step();
    assert.notDeepEqual(sorted(cellsOf(h)), start);
    h.step();
    assert.deepEqual(sorted(cellsOf(h)), start);
  });
  it("Clock has period 2", () => {
    const h = habitat(12, 12);
    h.placeColony("Clock", 4, 4);
    const start = sorted(cellsOf(h));
    h.step();
    assert.notDeepEqual(sorted(cellsOf(h)), start);
    h.step();
    assert.deepEqual(sorted(cellsOf(h)), start);
  });
  it("Skid is a glider: after 4 generations it moved by (1, 1)", () => {
    const h = habitat(30, 30);
    h.placeColony("Skid", 5, 5);
    for (let i = 0; i < 4; i++) h.step();
    assert.deepEqual(sorted(cellsOf(h)), sorted(fromPoints(findColony("Skid")!.points, 6, 6)));
  });
  it("a 2 x 2 block is a still life", () => {
    const h = habitat(8, 8);
    for (const [x, y] of [[3, 3], [4, 3], [3, 4], [4, 4]] as const) h.add(x, y);
    const start = sorted(cellsOf(h));
    for (let i = 0; i < 5; i++) h.step();
    assert.deepEqual(sorted(cellsOf(h)), start);
  });
  it("a glider on a bounded field ends as a block in the corner and then rests", () => {
    const h = habitat(10, 10);
    h.placeColony("Skid", 0, 0);
    for (let i = 0; i < 60; i++) h.step();
    assert.equal(h.stats.count, 4);
    const rest = sorted(cellsOf(h));
    h.step();
    assert.deepEqual(sorted(cellsOf(h)), rest);
  });
  it("a glider on a torus comes back to its place after width x 4 generations", () => {
    const h = habitat(10, 10, { edge: "torus" });
    h.placeColony("Skid", 2, 2);
    const start = sorted(cellsOf(h));
    for (let i = 0; i < 40; i++) h.step();
    assert.deepEqual(sorted(cellsOf(h)), start);
    assert.equal(h.stats.count, 5);
  });
  it("ModuloTwo: a single creature becomes a ring of 8 and the original dies", () => {
    const h = habitat(11, 11, { rule: MODULO_TWO });
    h.add(5, 5);
    h.step();
    assert.equal(h.stats.count, 8);
    assert.equal(h.isAlive(5, 5), false);
    assert.equal(h.isAlive(4, 4) && h.isAlive(6, 6) && h.isAlive(5, 4) && h.isAlive(4, 5), true);
  });
  it("ModuloTwo replicates: after 2^k generations a single creature is 8 copies at distance 2^k", () => {
    const h = habitat(41, 41, { rule: MODULO_TWO });
    h.add(20, 20);
    for (let i = 0; i < 4; i++) h.step();
    const expected: Cells = new Set();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) expected.add(key(20 + 4 * dx, 20 + 4 * dy));
    assert.deepEqual(sorted(cellsOf(h)), sorted(expected));
  });
  it("free rules work: Seeds B2/S makes every creature die each generation", () => {
    const h = habitat(10, 10, { rule: parseRule("B2/S") });
    h.add(4, 4);
    h.add(5, 4);
    h.step();
    assert.equal(h.isAlive(4, 4) || h.isAlive(5, 4), false);
    // Two neighbors exactly: the cells above and below each of the two originals
    assert.equal(h.stats.count, 4);
  });
});

describe("placing and editing", () => {
  it("add and remove respect busy cells and bounds", () => {
    const h = habitat(5, 5);
    assert.equal(h.add(1, 1, 0xff0000), true);
    assert.equal(h.add(1, 1), false);
    assert.equal(h.add(5, 0), false);
    assert.equal(h.add(-1, 0), false);
    assert.equal(h.add(0.5, 0), false);
    assert.deepEqual(h.get(1, 1), { color: 0xff0000, age: 1 });
    assert.equal(h.remove(1, 1), true);
    assert.equal(h.remove(1, 1), false);
    assert.equal(h.get(1, 1), null);
  });
  it("a colony skips busy cells and cells outside a bounded habitat", () => {
    const h = habitat(10, 10);
    h.add(2, 1, 0x123456);
    const placed = h.placeColony("Blinker", 1, -1, 0x00ff00);
    // Blinker points: (2,-1) outside, (2,0) free, (2,1) busy
    assert.equal(placed, 1);
    assert.equal(h.get(2, 1)?.color, 0x123456);
    assert.equal(h.stats.count, 2);
  });
  it("a colony wraps around on a torus", () => {
    const h = habitat(10, 10, { edge: "torus" });
    const placed = h.placeColony("Blinker", 8, 9, 0x00ff00);
    assert.equal(placed, 3);
    assert.equal(h.isAlive(9, 9) && h.isAlive(9, 0) && h.isAlive(9, 1), true);
  });
  it("an unknown colony throws", () => {
    assert.throws(() => habitat(5, 5).placeColony("Nope", 0, 0), /Unknown colony/);
  });
  it("a colony without color gets one of the three greens", () => {
    const h = habitat(20, 20);
    h.placeColony("Toad", 2, 2);
    const colors = new Set<number>();
    h.forEach((_x, _y, c) => colors.add(c));
    assert.equal(colors.size, 1);
    assert.ok(GREEN_SHADES.includes([...colors][0] as number));
  });
  it("rejects bad sizes and a tiny torus", () => {
    assert.throws(() => new Habitat({ width: 0, height: 5 }), /width/);
    assert.throws(() => new Habitat({ width: 5, height: 501 }), /height/);
    assert.throws(() => new Habitat({ width: 2, height: 5, edge: "torus" }), /3 x 3/);
    const h = habitat(2, 5);
    assert.throws(() => (h.edge = "torus"), /3 x 3/);
  });
});

describe("statistics, age and color", () => {
  it("counts generations only while creatures exist", () => {
    const h = habitat(10, 10);
    assert.equal(h.step(), false);
    assert.equal(h.stats.generation, 0);
    h.add(1, 1);
    assert.equal(h.step(), true);
    assert.deepEqual(h.stats, { generation: 1, count: 0, maxCount: 1, maxAge: 0 });
    assert.equal(h.step(), false);
    assert.equal(h.stats.generation, 1);
  });
  it("tracks the maximum count and the maximum age", () => {
    const h = habitat(8, 8);
    for (const [x, y] of [[3, 3], [4, 3], [3, 4], [4, 4]] as const) h.add(x, y);
    for (let i = 0; i < 5; i++) h.step();
    assert.deepEqual(h.stats, { generation: 5, count: 4, maxCount: 4, maxAge: 6 });
    assert.equal(h.get(3, 3)?.age, 6);
  });
  it("survivors age by one, newborns start at age 1", () => {
    const h = habitat(7, 7);
    h.placeColony("Blinker", 2, 2);
    h.step();
    // The Blinker stands at x=3, y=2..4. After one step it lies at y=3, x=2..4:
    // the center (3,3) survived (age 2), the two ends are newborn (age 1).
    assert.equal(h.get(3, 3)?.age, 2);
    assert.equal(h.get(2, 3)?.age, 1);
    assert.equal(h.get(4, 3)?.age, 1);
  });
  it("survivors keep their color and newborns take the color of a parent", () => {
    const h = habitat(30, 30);
    h.placeColony("Blinker", 5, 5, 0xff0000);
    h.placeColony("Blinker", 6, 5, 0x0000ff);
    const parents = new Set([0xff0000, 0x0000ff]);
    for (let g = 0; g < 6; g++) {
      h.step();
      h.forEach((_x, _y, color) => assert.ok(parents.has(color), `color ${formatColor(color)}`));
    }
  });
  it("clear resets creatures and statistics", () => {
    const h = habitat(10, 10);
    h.placeColony("Blinker", 2, 2);
    h.step();
    h.clear();
    assert.deepEqual(h.stats, { generation: 0, count: 0, maxCount: 0, maxAge: 0 });
    assert.equal(h.get(2, 2), null);
  });
  it("the seeded generator makes runs repeatable", () => {
    const run = (): string[] => {
      const h = habitat(40, 40);
      h.placeColony("Pentomino", 18, 18, 0xff0000);
      h.placeColony("Pentomino", 12, 12, 0x0000ff);
      for (let i = 0; i < 25; i++) h.step();
      const out: string[] = [];
      h.forEach((x, y, c) => out.push(`${x},${y}:${c}`));
      return out;
    };
    assert.deepEqual(run(), run());
  });
  it("age colors fade as in the original renderer", () => {
    assert.equal(ageColor(0x00b700, 1), 0x00b700);
    assert.equal(ageColor(0x00b700, 9), 0x00b700);
    assert.equal(ageColor(0x00b700, 10), 0x006400);
    assert.equal(ageColor(0x00b700, 19), 0x006400);
    assert.equal(ageColor(0x00b700, 20), 0xa9a9a9);
    assert.equal(ageColor(0x00b700, 29), 0xa9a9a9);
    assert.equal(ageColor(0x00b700, 30), 0x808080);
    assert.equal(ageColor(0x00b700, 500), 0x808080);
  });
  it("parses and formats colors", () => {
    assert.equal(parseColor("#2e9e4f"), 0x2e9e4f);
    assert.equal(parseColor("2e9e4f"), undefined);
    assert.equal(parseColor("#fff"), undefined);
    assert.equal(formatColor(0x2e9e4f), "#2e9e4f");
    assert.equal(formatColor(0x00b7), "#0000b7");
  });
});

describe("new patterns behave as known from the literature", () => {
  const run = (id: string, size: number, generations: number): HabitatType => {
    const h = habitat(size, size);
    h.placeColony(id, Math.floor(size / 2) - 10, Math.floor(size / 2) - 10);
    for (let i = 0; i < generations; i++) h.step();
    return h;
  };
  it("still lifes do not change", () => {
    for (const id of ["Block", "Beehive"]) {
      const before = cellsOf(run(id, 40, 0));
      assert.deepEqual(sorted(cellsOf(run(id, 40, 5))), sorted(before), id);
    }
  });
  it("the pulsar has period 3", () => {
    const start = sorted(cellsOf(run("Pulsar", 60, 0)));
    assert.notDeepEqual(sorted(cellsOf(run("Pulsar", 60, 1))), start);
    assert.notDeepEqual(sorted(cellsOf(run("Pulsar", 60, 2))), start);
    assert.deepEqual(sorted(cellsOf(run("Pulsar", 60, 3))), start);
  });
  it("the pentadecathlon seed becomes a period-15 oscillator with 12 creatures", () => {
    const a = sorted(cellsOf(run("Pentadecathlon", 80, 15)));
    const b = sorted(cellsOf(run("Pentadecathlon", 80, 30)));
    assert.equal(a.length, 12);
    assert.deepEqual(a, b);
  });
  it("the lightweight spaceship moves 2 cells in 4 generations", () => {
    const h0 = run("Spaceship", 60, 0);
    const h1 = run("Spaceship", 60, 4);
    const shift = (h: HabitatType): number => Math.min(...[...cellsOf(h)].map((k) => Number(k.split(",")[0])));
    assert.equal(h1.stats.count, 9);
    assert.equal(Math.abs(shift(h1) - shift(h0)), 2);
  });
  it("the glider gun adds 5 creatures every 30 generations", () => {
    const h = habitat(200, 200);
    h.placeColony("GliderGun", 5, 5);
    for (let i = 0; i < 30; i++) h.step();
    const a = h.stats.count;
    for (let i = 0; i < 30; i++) h.step();
    const b = h.stats.count;
    for (let i = 0; i < 30; i++) h.step();
    assert.equal(b - a, 5);
    assert.equal(h.stats.count - b, 5);
  });
  it("Diehard vanishes after exactly 130 generations", () => {
    const h = habitat(200, 200);
    h.placeColony("Diehard", 90, 90);
    for (let i = 0; i < 129; i++) h.step();
    assert.ok(h.stats.count > 0);
    h.step();
    assert.equal(h.stats.count, 0);
  });
});
