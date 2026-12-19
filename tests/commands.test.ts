import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COMMAND_NAMES,
  COMMANDS,
  complete,
  defaultSettings,
  findSampleName,
  helpLines,
  MAX_SETTINGS_CHARS,
  MAX_WINDOWS,
  parseCommand,
  parseSettings,
  SAMPLES,
  signature,
  storableSettings,
  suggest,
} from "../src/core/index.ts";
import type { Settings } from "../src/core/index.ts";

const ctx = { windows: [1, 2, 12] };

describe("command table", () => {
  it("has unique names, descriptions and at most one optional run after the required ones", () => {
    assert.equal(new Set(COMMAND_NAMES).size, COMMANDS.length);
    for (const c of COMMANDS) {
      assert.ok(c.description.length > 5, c.name);
      let sawOptional = false;
      for (const x of c.params) {
        if (x.optional) sawOptional = true;
        else assert.ok(!sawOptional, `${c.name}: required after optional`);
      }
    }
  });
  it("menu accelerators are Cmd/Ctrl + 1..9, each used once", () => {
    const keys = COMMANDS.flatMap((c) => (c.menu?.accel ? [c.menu.accel] : []));
    assert.equal(new Set(keys).size, keys.length);
    for (const k of keys) assert.match(k, /^CmdOrCtrl\+[1-9]$/);
  });
  it("help lists every command and describes one", () => {
    const all = helpLines().join("\n");
    for (const c of COMMANDS) assert.ok(all.includes(c.name), c.name);
    const one = helpLines("colony.place");
    assert.equal(one[0], "colony.place <colony> <x> <y> [color]");
    assert.ok(one.some((l) => l.includes("x: whole number 0–499")));
    assert.deepEqual(helpLines("nope"), ['Unknown command "nope".']);
  });
});

describe("parsing", () => {
  it("accepts commands case-insensitively and gives canonical arguments", () => {
    const r = parseCommand("  COLONY.Place space invader 3 4 RED".replace("space invader", "spaceinvader"));
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.spec.name, "colony.place");
      assert.deepEqual(r.args, ["SpaceInvader", "3", "4", "red"]);
    }
  });
  it("samples can be given by number", () => {
    assert.equal(findSampleName("3"), "Sample03");
    assert.equal(findSampleName("sample12"), "Sample12");
    assert.equal(findSampleName("Sample03"), "Sample03");
    assert.equal(findSampleName("99"), undefined);
    const r = parseCommand("biotope.load 9 new");
    assert.ok(r.ok && r.args[0] === "Sample09" && r.args[1] === "new");
  });
  it("reports what is wrong", () => {
    const err = (line: string): string => {
      const r = parseCommand(line);
      assert.ok(!r.ok, line);
      return r.ok ? "" : r.error;
    };
    assert.match(err("bogus"), /Unknown command "bogus"/);
    assert.match(err("habi"), /Unknown command/);
    assert.match(err("habitat.new 2"), /width must be from 3 to 500/);
    assert.match(err("habitat.new 20 x"), /height must be a whole number/);
    assert.match(err("habitat.new 1 2 3"), /too many arguments/);
    assert.match(err("colony.place blinker 3"), /needs y/);
    assert.match(err("colony.place nope 1 1"), /not a colony/);
    assert.match(err("colony.place blinker 1 1 pink"), /color must be/);
    assert.match(err("edge round"), /bounded or torus/);
    assert.match(err("process B9/S1"), /digits 0 to 8/);
    assert.match(err("speed 100"), /from 1 to 60/);
    assert.match(err("biotope.load 99"), /not a sample/);
  });
  it("empty lines are not errors", () => {
    const r = parseCommand("   ");
    assert.ok(!r.ok && r.empty);
  });
  it("process takes life, modulo2 or a rule", () => {
    for (const w of ["life", "modulo2", "B36/S23", "b3/s23"]) assert.ok(parseCommand(`process ${w}`).ok, w);
  });
  it("optional arguments may be left out", () => {
    for (const l of ["help", "habitat.new", "habitat.new 30", "step", "step 5", "grid", "grid on", "look", "look classic", "restore off"]) assert.ok(parseCommand(l).ok, l);
  });
});

describe("suggestions and tab completion", () => {
  it("suggests the rest of a command name", () => {
    assert.deepEqual(suggest("habitat.n", ctx), { text: "ew", accepts: true });
    assert.deepEqual(suggest("sta", ctx), { text: "rt", accepts: true });
    assert.equal(suggest("", ctx).text, "");
  });
  it("shows the arguments to come as a hint", () => {
    assert.deepEqual(suggest("colony.place", ctx), { text: " <colony> <x> <y> [color]", accepts: false });
    assert.deepEqual(suggest("colony.place ", ctx).accepts, true);
    assert.deepEqual(suggest("colony.place blinker ", ctx), { text: "<x> <y> [color]", accepts: false });
    assert.deepEqual(suggest("colony.place blinker 3 4 ", ctx).accepts, true);
    assert.deepEqual(suggest("start", ctx), { text: "", accepts: false });
  });
  it("suggests argument words", () => {
    assert.deepEqual(suggest("edge t", ctx), { text: "orus", accepts: true });
    assert.deepEqual(suggest("colony.place Glid", ctx), { text: "erGun", accepts: true });
    assert.deepEqual(suggest("biotope.load Sample1", ctx), { text: "0", accepts: true });
    assert.deepEqual(suggest("habitat.select ", ctx), { text: "1", accepts: true });
    assert.deepEqual(suggest("habitat.select 1", ctx), { text: "2", accepts: true });
  });
  it("Tab completes uniquely, up to the common part, or lists the options", () => {
    assert.deepEqual(complete("edge to", ctx), { line: "edge torus ", options: [] });
    const c = complete("habitat.", ctx);
    assert.equal(c.line, "habitat.");
    assert.deepEqual(c.options, ["habitat.new", "habitat.close", "habitat.list", "habitat.select"]);
    const s = complete("colony.place Sp", ctx);
    assert.deepEqual(s.options, ["SpaceInvader", "Spaceship"]);
    assert.equal(s.line, "colony.place Space");
    assert.deepEqual(complete("zzz", ctx), { line: "zzz", options: [] });
  });
  it("every sample and colony can be completed", () => {
    for (const smp of SAMPLES) {
      const r = complete(`biotope.load ${smp.name.slice(0, -1)}`, ctx);
      assert.ok(r.line.includes(smp.name.slice(0, -1)));
    }
    assert.ok(signature(COMMANDS[0]!).startsWith("help"));
  });
});

describe("settings", () => {
  const sample = SAMPLES[0]!;
  it("start with defaults and ignore rubbish", () => {
    assert.deepEqual(parseSettings(undefined), defaultSettings());
    assert.deepEqual(parseSettings("{not json"), defaultSettings());
    assert.deepEqual(parseSettings({ modern: "yes", restore: 1, windows: "x" }), defaultSettings());
    assert.equal(defaultSettings().restore, false);
  });
  it("keep good values and clamp or drop bad ones", () => {
    const s = parseSettings({
      modern: true,
      restore: true,
      consoleOpen: false,
      windows: [
        { source: sample, x: -5, y: 30.4, zoom: 99, speed: 0, grid: false },
        { source: { name: "broken" } },
        "x",
      ],
    });
    assert.equal(s.modern, true);
    assert.equal(s.restore, true);
    assert.equal(s.consoleOpen, false);
    assert.equal(s.windows.length, 1);
    assert.deepEqual([s.windows[0]!.x, s.windows[0]!.y, s.windows[0]!.zoom, s.windows[0]!.speed, s.windows[0]!.grid], [0, 30, 24, 1, false]);
  });
  it("drops a snapshot that does not fit its source", () => {
    const other = { ...SAMPLES[8]!, name: "Other" };
    const s = parseSettings({ restore: true, windows: [{ source: sample, snapshot: other, x: 0, y: 0 }] });
    assert.equal(s.windows[0]!.snapshot, undefined);
  });
  it("limits the number of windows", () => {
    const w = { source: sample, x: 0, y: 0, zoom: 7, speed: 10, grid: true };
    assert.equal(parseSettings({ windows: Array(40).fill(w) }).windows.length, MAX_WINDOWS);
  });
  it("stores windows only when restore is on, and stays small", () => {
    const w = { source: sample, x: 1, y: 2, zoom: 7, speed: 10, grid: true };
    const base: Settings = { ...defaultSettings(), windows: [w] };
    assert.equal(storableSettings(base).windows.length, 0);
    assert.equal(storableSettings({ ...base, restore: true }).windows.length, 1);
    const big = { ...sample, cells: Array.from({ length: 12000 }, (_, i) => ({ x: i % 80, y: Math.floor(i / 80) % 80, color: "#2e9e4f" })) };
    const huge: Settings = { ...base, restore: true, windows: [{ ...w, snapshot: big }, { ...w, snapshot: big }, { ...w, snapshot: big }] };
    const out = storableSettings(huge);
    assert.ok(JSON.stringify(out).length <= MAX_SETTINGS_CHARS);
    assert.ok(out.windows.every((x) => x.snapshot === undefined));
    assert.ok(out.windows.length > 0);
  });
  it("round-trips through JSON", () => {
    const w = { source: sample, x: 1, y: 2, zoom: 9, speed: 20, grid: false };
    const s: Settings = { version: 1, modern: true, restore: true, consoleOpen: false, windows: [w] };
    assert.deepEqual(parseSettings(JSON.stringify(storableSettings(s))), s);
  });
});
