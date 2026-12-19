import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ageColor, ageStage, Pacer } from "../src/core/index.ts";

describe("Pacer", () => {
  it("gives steps by elapsed time, independent of the frame rate", () => {
    const p = new Pacer(10);
    p.start(0);
    assert.equal(p.advance(50), 0);
    assert.equal(p.advance(100), 1);
    assert.equal(p.advance(150), 0);
    assert.equal(p.advance(200), 1);
    // 60 frames of 16.67 ms = 1 second: 10 steps in total
    const q = new Pacer(10);
    q.start(0);
    let total = 0;
    for (let i = 1; i <= 60; i++) total += q.advance(i * (1000 / 60));
    assert.equal(total, 10);
  });
  it("starts with 0 steps and treats a missing start like a start", () => {
    const p = new Pacer(60);
    assert.equal(p.advance(1000), 0);
    assert.equal(p.advance(1100), 6);
  });
  it("caps a burst after a long pause", () => {
    const p = new Pacer(60, 8);
    p.start(0);
    assert.equal(p.advance(60000), 8);
    assert.equal(p.advance(60016), 0);
  });
  it("follows a rate change while running", () => {
    const p = new Pacer(1);
    p.start(0);
    assert.equal(p.advance(500), 0);
    p.rate = 20;
    assert.equal(p.advance(600), 2 + 0);
  });
  it("ignores a clock that goes backwards and restarts cleanly after stop", () => {
    const p = new Pacer(10);
    p.start(1000);
    assert.equal(p.advance(900), 0);
    p.stop();
    assert.equal(p.advance(5000), 0);
    assert.equal(p.advance(5100), 1);
  });
});

describe("age stages", () => {
  it("steps at 10, 20 and 30", () => {
    const stages = [1, 9, 10, 19, 20, 29, 30, 99].map(ageStage);
    assert.deepEqual(stages, [0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it("ageColor follows the stage", () => {
    assert.equal(ageColor(0x123456, 9), 0x123456);
    assert.equal(ageColor(0x123456, 30), 0x808080);
  });
});
