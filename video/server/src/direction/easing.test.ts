import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EASINGS, ease, easeExpr, peakVelocityFactor } from "./easing.js";

/** Minimal evaluator for the subset of FFmpeg expr syntax easeExpr emits. */
function evalFfExpr(expr: string, u: number): number {
  const js = expr
    .replace(/if\(/g, "iff(")
    .replace(/\blt\(/g, "lt(")
    .replace(/\bpow\(/g, "Math.pow(");
  const fn = new Function("u", "iff", "lt", `return ${js.replace(/ld\(0\)/g, "u")};`);
  return fn(u, (c: number, a: number, b: number) => (c ? a : b), (a: number, b: number) => (a < b ? 1 : 0));
}

describe("easing", () => {
  it("hits endpoints 0 and 1 for every curve", () => {
    for (const e of EASINGS) {
      assert.equal(ease(e, 0), 0, e);
      assert.ok(Math.abs(ease(e, 1) - 1) < 1e-12, e);
    }
  });

  it("is monotonic non-decreasing and clamps out-of-range input", () => {
    for (const e of EASINGS) {
      let prev = -Infinity;
      for (let i = 0; i <= 1000; i++) {
        const v = ease(e, i / 1000);
        assert.ok(v >= prev - 1e-12, `${e} at ${i}`);
        prev = v;
      }
      assert.equal(ease(e, -3), 0);
      assert.ok(Math.abs(ease(e, 7) - 1) < 1e-12);
      assert.equal(ease(e, Number.NaN), 0);
    }
  });

  it("ease_in_out and smoothstep are symmetric with a gentle start", () => {
    for (const e of ["ease_in_out", "smoothstep"] as const) {
      assert.ok(Math.abs(ease(e, 0.5) - 0.5) < 1e-12);
      assert.ok(Math.abs(ease(e, 0.2) + ease(e, 0.8) - 1) < 1e-12);
      assert.ok(ease(e, 0.05) < 0.05);
    }
    assert.ok(ease("ease_in", 0.5) < 0.5 && ease("ease_out", 0.5) > 0.5);
  });

  it("peak velocity factor matches a numeric derivative", () => {
    for (const e of EASINGS) {
      let peak = 0;
      for (let i = 0; i < 2000; i++) peak = Math.max(peak, (ease(e, (i + 1) / 2000) - ease(e, i / 2000)) * 2000);
      assert.ok(Math.abs(peak - peakVelocityFactor(e)) < 0.01, `${e}: ${peak}`);
    }
  });

  it("FFmpeg expression generator matches the JS curve", () => {
    for (const e of EASINGS) {
      const expr = easeExpr(e, "ld(0)");
      for (let i = 0; i <= 50; i++) {
        const u = i / 50;
        assert.ok(Math.abs(evalFfExpr(expr, u) - ease(e, u)) < 1e-12, `${e} at ${u}: ${expr}`);
      }
    }
  });
});
