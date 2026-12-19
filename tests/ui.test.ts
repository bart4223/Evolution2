import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DARK, displayColor, LIGHT, paletteFor } from "../src/ui/palette.ts";
import { effectiveCell, MAX_CANVAS } from "../src/ui/render.ts";
import { clampSize } from "../src/ui/habitat-window.ts";
import { menuTemplate } from "../src/ui/desktop.ts";
import { safeFileName } from "../src/ui/files.ts";

describe("display colors", () => {
  it("black creatures take the ink color so they stay visible in dark mode", () => {
    assert.equal(displayColor(0x000000, 1, false), LIGHT.ink);
    assert.equal(displayColor(0x000000, 5, true), DARK.ink);
  });
  it("light mode keeps the color, dark mode lightens it", () => {
    assert.equal(displayColor(0x005a00, 1, false), "#005a00");
    assert.equal(displayColor(0x005a00, 1, true), "#669c66");
  });
  it("old creatures fade by stage in both appearances", () => {
    for (const dark of [false, true]) {
      const p = paletteFor(dark);
      assert.equal(displayColor(0x2e9e4f, 10, dark), p.aged[0]);
      assert.equal(displayColor(0x2e9e4f, 20, dark), p.aged[1]);
      assert.equal(displayColor(0x2e9e4f, 30, dark), p.aged[2]);
    }
    assert.deepEqual(LIGHT.aged, ["#006400", "#a9a9a9", "#808080"]);
  });
  it("gives the same answer on repeated calls (cache)", () => {
    assert.equal(displayColor(0xc0392b, 3, true), displayColor(0xc0392b, 3, true));
  });
});

describe("cell size", () => {
  it("uses the zoom as is for normal habitats", () => {
    assert.equal(effectiveCell(7, 80, 80), 7);
    assert.equal(effectiveCell(24, 100, 50), 24);
  });
  it("shrinks the cell when the canvas would get too big", () => {
    assert.equal(effectiveCell(24, 500, 500), Math.floor(MAX_CANVAS / 500));
    assert.ok(effectiveCell(24, 500, 500) * 500 <= MAX_CANVAS);
    assert.equal(effectiveCell(2, 500, 500), 2);
  });
});

describe("window sizes", () => {
  it("clamps to 3..500 and falls back to 80 for nonsense", () => {
    assert.equal(clampSize(1), 3);
    assert.equal(clampSize(9999), 500);
    assert.equal(clampSize(40.4), 40);
    assert.equal(clampSize(Number.NaN), 80);
  });
});

describe("file names", () => {
  it("keeps letters, digits, space and . _ - only", () => {
    assert.equal(safeFileName("Sample09"), "Sample09.json");
    assert.equal(safeFileName("Gosper glider gun"), "Gosper glider gun.json");
    assert.equal(safeFileName("a/b\\c:d*e?"), "a_b_c_d_e_.json");
    assert.equal(safeFileName("Größe & Zahl #1"), "Größe _ Zahl _1.json");
    assert.equal(safeFileName("  "), "Biotope.json");
    assert.equal(safeFileName("already.JSON"), "already.JSON");
    assert.equal(safeFileName("..hidden"), "hidden.json");
  });
});

describe("application menu", () => {
  it("is built from the command table and runs the same command lines", () => {
    const ran: string[] = [];
    const menu = menuTemplate((l) => ran.push(l), false);
    assert.deepEqual(menu.map((m) => m.label ?? m.role), ["File", "editMenu", "Simulation", "Habitat", "View"]);
    const all = menu.flatMap((m) => m.submenu ?? []);
    assert.ok(all.length >= 14);
    for (const item of all) item.click?.({ checked: true });
    assert.ok(ran.includes("habitat.new") && ran.includes("run.all") && ran.includes("log.save") && ran.includes("look modern"));
    const look = all.find((i) => i.type === "checkbox");
    assert.equal(look?.checked, false);
    ran.length = 0;
    look?.click?.({ checked: false });
    assert.deepEqual(ran, ["look classic"]);
    assert.equal(menuTemplate(() => undefined, true).flatMap((m) => m.submenu ?? []).find((i) => i.type === "checkbox")?.checked, true);
  });
  it("never uses Cmd+Q and keeps the edit menu role", () => {
    const text = JSON.stringify(menuTemplate(() => undefined, false));
    assert.ok(!text.includes("+Q") && text.includes("editMenu"));
  });
});
