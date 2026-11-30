// Unit test engine live COACHLINE — fisika: bola, pergerakan, tabrakan.

import { describe, expect, it } from "vitest";
import { estimateAttributes } from "../../src/lib/data/attributes";
import type { SimPlayer } from "../../src/lib/engine/live";
import {
  maxSpeedFor,
  resolvePlayerCollisions,
  stepBall,
} from "../../src/lib/engine/live/physics";
import type { BallState } from "../../src/lib/engine/live";

function ball(over: Partial<BallState> = {}): BallState {
  return {
    x: 50, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null,
    ...over,
  };
}

function playerStub(stamina: number): SimPlayer {
  const est = estimateAttributes({
    id: "stub", position: "FW", detail: "ST", leagueId: null, age: 25,
  });
  return {
    id: "stub", team: 0, name: "Stub", position: "FW",
    x: 50, y: 34, vx: 0, vy: 0, speed: 0, stamina, hasBall: false,
    attrs: est.attributes, detail: "ST", slotIndex: 9,
    homeX: 50, homeY: 34, facingX: 1, facingY: 0,
    yellowCards: 0, sentOff: false, onField: true,
    nextDecisionAt: 0, targetX: 50, targetY: 34, targetSprint: false,
    controlled: false, diveX: 0, diveY: 0, diveT: 0,
    pressTargetId: null, markTargetId: null, offsideFlagged: false,
    skillCooldownUntil: 0, lastTouchAt: -10, topSpeed: 0,
  } as SimPlayer;
}

describe("stepBall", () => {
  it("gravitasi menarik bola udara ke bawah", () => {
    const b = ball({ z: 10, vz: 0 });
    stepBall(b, 0.5, { weather: "clear" });
    expect(b.z).toBeLessThan(10);
    expect(b.vz).toBeLessThan(0);
  });

  it("bola memantul di tanah dan kehilangan energi", () => {
    const b = ball({ z: 0.1, vz: -5 });
    stepBall(b, 0.05, { weather: "clear" });
    // Setelah pantulan, vz harus positif tapi lebih kecil dari 5.
    expect(b.vz).toBeGreaterThanOrEqual(0);
    expect(b.vz).toBeLessThan(5);
    expect(b.z).toBeGreaterThanOrEqual(0);
  });

  it("gesekan tanah memperlambat bola menggelinding", () => {
    const b = ball({ vx: 10, vy: 0 });
    for (let i = 0; i < 20; i++) stepBall(b, 0.1, { weather: "clear" });
    expect(Math.hypot(b.vx, b.vy)).toBeLessThan(10);
    expect(Math.hypot(b.vx, b.vy)).toBeGreaterThan(5);
  });

  it("spin membelokkan bola di udara (efek Magnus)", () => {
    const noSpin = ball({ vx: 20, z: 2, vz: 0 });
    const spin = ball({ vx: 20, z: 2, vz: 0, spin: 8 });
    for (let i = 0; i < 10; i++) {
      stepBall(noSpin, 0.1, { weather: "clear" });
      stepBall(spin, 0.1, { weather: "clear" });
    }
    expect(Math.abs(spin.y - 34)).toBeGreaterThan(Math.abs(noSpin.y - 34) + 0.05);
  });

  it("bola tidak pernah di bawah tanah", () => {
    const b = ball({ z: 3, vz: -8, vx: 15 });
    for (let i = 0; i < 60; i++) stepBall(b, 0.05, { weather: "clear" });
    expect(b.z).toBeGreaterThanOrEqual(0);
  });
});

describe("maxSpeedFor + stamina", () => {
  it("stamina rendah = kecepatan maksimum lebih rendah", () => {
    const fresh = playerStub(95);
    const tired = playerStub(5);
    const vFresh = maxSpeedFor(fresh, true);
    const vTired = maxSpeedFor(tired, true);
    expect(vFresh).toBeGreaterThan(8);
    expect(vTired).toBeLessThan(vFresh * 0.85);
  });

  it("sprint lebih cepat dari jogging", () => {
    const p = playerStub(90);
    expect(maxSpeedFor(p, true)).toBeGreaterThan(maxSpeedFor(p, false));
  });
});

describe("resolvePlayerCollisions", () => {
  it("dua pemain bertumpuk didorong terpisah", () => {
    const a = playerStub(90);
    const b = playerStub(90);
    a.x = 50;
    a.y = 34;
    b.x = 50.2;
    b.y = 34;
    resolvePlayerCollisions([a, b]);
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    expect(d).toBeGreaterThanOrEqual(0.89);
  });

  it("pemain berjauhan tidak bergerak", () => {
    const a = playerStub(90);
    const b = playerStub(90);
    a.x = 10;
    a.y = 10;
    b.x = 90;
    b.y = 60;
    resolvePlayerCollisions([a, b]);
    expect(a.x).toBe(10);
    expect(b.x).toBe(90);
  });
});
