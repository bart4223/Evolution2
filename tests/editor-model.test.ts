import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Biotope } from "../src/core/index.ts";
import {
  copyItem,
  draftFromBiotope,
  draftText,
  draftToObject,
  emptyDraft,
  issuesAt,
  issuesUnder,
  moveItem,
  parseBiotope,
  removeItem,
  SAMPLES,
  validateDraft,
} from "../src/core/index.ts";

describe("editor model", () => {
  it("an empty draft is a valid biotope", () => {
    const r = validateDraft(emptyDraft());
    assert.deepEqual(r.errors, []);
    assert.equal(r.biotope?.width, 40);
  });
  it("every sample survives a trip through the form data", () => {
    for (const s of SAMPLES) {
      const back = validateDraft(draftFromBiotope(s));
      assert.deepEqual(back.errors, [], s.name);
      assert.deepEqual(back.biotope, s, s.name);
    }
  });
  it("the text of a valid draft parses back to the same biotope", () => {
    const d = draftFromBiotope(SAMPLES[2] as Biotope);
    const parsed = parseBiotope(draftText(d));
    assert.deepEqual(parsed.biotope, SAMPLES[2]);
  });
  it("half-typed values are errors with a path, not exceptions", () => {
    const d = emptyDraft();
    d.width = "";
    d.height = "4x";
    d.colonies.push({ type: "Glider", x: "1", y: "", color: "green" });
    d.cells.push({ x: "a", y: "2", color: "", age: "0" });
    const r = validateDraft(d);
    assert.equal(r.biotope, undefined);
    const paths = r.errors.map((e) => e.path);
    for (const p of ["width", "height", "colonies[0].type", "colonies[0].y", "colonies[0].color", "cells[0].x", "cells[0].age"]) {
      assert.ok(paths.includes(p), p);
    }
    assert.ok(draftText(d, r).includes('"Glider"'));
  });
  it("empty optional fields are left out", () => {
    const d = emptyDraft();
    d.colonies.push({ type: "Blinker", x: "3", y: "3", color: "" });
    d.cells.push({ x: "1", y: "1", color: " ", age: "" });
    const o = draftToObject(d) as { colonies: object[]; cells: object[]; random?: unknown; description?: unknown };
    assert.deepEqual(o.colonies[0], { type: "Blinker", x: 3, y: 3 });
    assert.deepEqual(o.cells[0], { x: 1, y: 1 });
    assert.equal(o.random, undefined);
    assert.equal(o.description, undefined);
  });
  it("random scatter and rule text are carried", () => {
    const d = emptyDraft();
    d.random = true;
    d.min = "5";
    d.max = "3";
    d.processType = "rule";
    d.rule = "B36/S23";
    let r = validateDraft(d);
    assert.deepEqual(r.errors.map((e) => e.path), ["random.min"]);
    d.max = "9";
    d.seed = "7";
    r = validateDraft(d);
    assert.deepEqual(r.biotope?.random, { min: 5, max: 9, seed: 7 });
    assert.deepEqual(r.biotope?.process, { type: "rule", rule: "B36/S23" });
    d.rule = "B9";
    assert.deepEqual(validateDraft(d).errors.map((e) => e.path), ["process.rule"]);
  });
  it("move, copy and remove", () => {
    const list = [{ n: "a" }, { n: "b" }, { n: "c" }];
    assert.equal(moveItem(list, 0, -1), false);
    assert.equal(moveItem(list, 2, 1), false);
    assert.equal(moveItem(list, 0, 1), true);
    assert.deepEqual(list.map((i) => i.n), ["b", "a", "c"]);
    assert.equal(copyItem(list, 1), true);
    assert.deepEqual(list.map((i) => i.n), ["b", "a", "a", "c"]);
    assert.notEqual(list[1], list[2]);
    assert.equal(removeItem(list, 3), true);
    assert.equal(removeItem(list, 9), false);
    assert.deepEqual(list.map((i) => i.n), ["b", "a", "a"]);
  });
  it("finds issues per field and per row", () => {
    const d = emptyDraft();
    d.width = "10";
    d.height = "10";
    d.colonies.push({ type: "Blinker", x: "9", y: "9", color: "" }, { type: "Nope", x: "1", y: "1", color: "" });
    const r = validateDraft(d);
    assert.equal(issuesAt(r, "colonies[1].type").length, 1);
    assert.equal(issuesUnder(r, "colonies[1]").length, 1);
    assert.equal(issuesUnder(r, "colonies[0]").length, 1); // Blinker at the edge: a note
    d.colonies.splice(1, 1);
    const note = issuesAt(validateDraft(d), "colonies[0]");
    assert.equal(note.length, 1);
    assert.equal(note[0]?.error, false);
  });
});
