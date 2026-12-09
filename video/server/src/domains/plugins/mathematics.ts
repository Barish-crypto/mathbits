import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";
import { defaultMathPlane, sampleFunction, toScreen } from "../primitives/coords.js";

/** y = a x^2 + b x + c — deterministic teaching quadratic. */
export const DEFAULT_QUADRATIC = { a: 1, b: -2, c: -3 } as const; // (x-3)(x+1)=x^2-2x-3

function quad(a: number, b: number, c: number, x: number): number {
  return a * x * x + b * x + c;
}

function vertex(a: number, b: number, c: number): { x: number; y: number } {
  const x = -b / (2 * a);
  return { x, y: quad(a, b, c, x) };
}

function roots(a: number, b: number, c: number): number[] {
  const d = b * b - 4 * a * c;
  if (d < 0) return [];
  if (d === 0) return [-b / (2 * a)];
  const s = Math.sqrt(d);
  return [(-b - s) / (2 * a), (-b + s) / (2 * a)].sort((u, v) => u - v);
}

function derivative(a: number, b: number, _c: number, x: number): number {
  return 2 * a * x + b;
}

export const mathematicsPlugin: DomainPlugin = {
  domainId: "mathematics",
  domainName: "Mathematics",
  supportedConcepts: [
    "quadratic_function",
    "derivative_tangent",
    "definite_integral",
    "probability_distribution",
  ],
  capability: "PARTIAL",
  conceptStatus: {
    quadratic_function: "IMPLEMENTED",
    derivative_tangent: "IMPLEMENTED",
    definite_integral: "EXPERIMENTAL",
    probability_distribution: "UNSUPPORTED",
    linear_function: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const t = topic.toLowerCase();
    if (/quadratic|bac hai|bậc hai|parabola|ham so bac 2|hàm số bậc 2|y\s*=\s*x\^?2/i.test(t)) {
      return "quadratic_function";
    }
    if (/derivative|dao ham|đạo hàm|tiep tuyen|tiếp tuyến/i.test(t)) return "derivative_tangent";
    if (/integral|tich phan|tích phân/i.test(t)) return "definite_integral";
    return null;
  },
  validateInput(input: Record<string, unknown>): DomainValidationResult {
    const a = Number(input.a ?? DEFAULT_QUADRATIC.a);
    const issues = [];
    if (!Number.isFinite(a) || a === 0) {
      issues.push({
        severity: "error" as const,
        code: "MATH_A_ZERO",
        message: "Quadratic requires finite a ≠ 0",
      });
    }
    return { ok: issues.length === 0, issues };
  },
  buildModel(input: Record<string, unknown>): DomainModel {
    const a = Number(input.a ?? DEFAULT_QUADRATIC.a);
    const b = Number(input.b ?? DEFAULT_QUADRATIC.b);
    const c = Number(input.c ?? DEFAULT_QUADRATIC.c);
    const v = vertex(a, b, c);
    const r = roots(a, b, c);
    return {
      domainId: "mathematics",
      conceptId: "quadratic_function",
      title: "Hàm bậc hai y = ax² + bx + c",
      assumptions: [
        "Real coefficients; Cartesian plane",
        "Tangent uses analytic derivative y' = 2ax + b",
        "No numerical approximation noise in roots (closed form)",
      ],
      units: { x: "1", y: "1" },
      parameters: { a, b, c, vertexX: v.x, vertexY: v.y, root0: r[0] ?? NaN, root1: r[1] ?? NaN },
    };
  },
  generateStates(model: DomainModel, opts?: { stepCount?: number }): DomainState[] {
    const a = Number(model.parameters.a);
    const b = Number(model.parameters.b);
    const c = Number(model.parameters.c);
    const n = Math.max(8, opts?.stepCount ?? 12);
    const v = vertex(a, b, c);
    const r = roots(a, b, c);
    const xs = [-3.5, -2.5, ...(r.length ? r : []), v.x, 0, 2.5, 3.5];
    const uniq = [...new Set(xs.map((x) => Math.round(x * 1000) / 1000))];
    const states: DomainState[] = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const x = -3.5 + 7 * u;
      const y = quad(a, b, c, x);
      const yp = derivative(a, b, c, x);
      states.push({
        id: `math-q-${i}`,
        tSec: i,
        label: i === 0 ? "plane" : i < 3 ? "curve" : i < 6 ? "roots_vertex" : "tangent",
        data: {
          x,
          y,
          yp,
          a,
          b,
          c,
          vertexX: v.x,
          vertexY: v.y,
          root0: r[0] ?? 0,
          root1: r[1] ?? 0,
          phase: i < 3 ? 0 : i < 6 ? 1 : 2,
          sampleIndex: i,
          uniqCount: uniq.length,
        },
      });
    }
    return states;
  },
  buildVisualization(model: DomainModel, states: DomainState[]): DomainSceneFrame[] {
    const a = Number(model.parameters.a);
    const b = Number(model.parameters.b);
    const c = Number(model.parameters.c);
    const plane = defaultMathPlane();
    const curve = sampleFunction((x) => quad(a, b, c, x), plane.xMin, plane.xMax, 24, plane);
    const v = vertex(a, b, c);
    const r = roots(a, b, c);
    const vPt = toScreen(plane, v.x, v.y);
    return states.map((s, index) => {
      const x = Number(s.data.x);
      const y = Number(s.data.y);
      const yp = Number(s.data.yp);
      const pt = toScreen(plane, x, y);
      const phase = Number(s.data.phase);
      // Tangent line segment around x
      const t0 = toScreen(plane, x - 1.2, y - 1.2 * yp);
      const t1 = toScreen(plane, x + 1.2, y + 1.2 * yp);
      const primitives = [
        {
          id: "plane",
          kind: "plane" as const,
          x: plane.originX,
          y: plane.originY,
          w: plane.scaleX,
          h: plane.scaleY,
          style: { xMin: plane.xMin, xMax: plane.xMax, yMin: plane.yMin, yMax: plane.yMax },
          a11y: "Cartesian plane",
        },
        {
          id: "curve",
          kind: "curve" as const,
          x: 0,
          y: 0,
          points: curve,
          a11y: "Quadratic curve",
        },
        {
          id: "tracer",
          kind: "point" as const,
          x: pt.x,
          y: pt.y,
          style: { r: 10 },
          a11y: `Point (${x.toFixed(2)}, ${y.toFixed(2)})`,
        },
        {
          id: "vertex",
          kind: "point" as const,
          x: vPt.x,
          y: vPt.y,
          style: { r: 8, emphasis: true },
          text: "V",
          a11y: `Vertex (${v.x}, ${v.y})`,
        },
        ...r.map((rx, i) => {
          const p = toScreen(plane, rx, 0);
          return {
            id: `root-${i}`,
            kind: "point" as const,
            x: p.x,
            y: p.y,
            style: { r: 7 },
            text: `r${i + 1}`,
            a11y: `Root x=${rx}`,
          };
        }),
        ...(phase >= 2
          ? [
              {
                id: "tangent",
                kind: "vector" as const,
                x: t0.x,
                y: t0.y,
                points: [t0, t1],
                a11y: `Tangent slope ${yp.toFixed(2)}`,
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: `y = ${a}x² + (${b})x + (${c})`,
        },
      ];
      return {
        index,
        stateId: s.id,
        title: "Hàm bậc hai",
        caption:
          phase < 1
            ? "Hệ trục tọa độ Descartes"
            : phase < 2
              ? `Đỉnh V(${v.x}, ${v.y}) · nghiệm ${r.map((z) => z.toFixed(0)).join(", ")}`
              : `Tiếp tuyến: y' = ${yp.toFixed(2)} tại x = ${x.toFixed(2)}`,
        status: `x=${x.toFixed(2)} · y=${y.toFixed(2)}`,
        simplificationNote: "Mô hình đại số trên R; không gắn đơn vị vật lý.",
        primitives,
        equationLines: [
          `y = ${a}x² + (${b})x + (${c})`,
          `y' = ${2 * a}x + (${b})`,
          `Đỉnh: (${v.x}, ${v.y})`,
          r.length ? `Nghiệm: ${r.join(", ")}` : "Nghiệm: phức (Δ<0)",
        ],
        highlightEquationLine: phase >= 2 ? 2 : 1,
      };
    });
  },
  buildTimeline(model, frames, durationSec): DomainTimeline {
    const states = this.generateStates(model, { stepCount: frames.length });
    const dur = Math.max(8, durationSec);
    return {
      durationSec: dur,
      states: states.map((s, i) => ({
        ...s,
        tSec: (i / Math.max(1, states.length - 1)) * dur,
      })),
      frames,
    };
  },
  validateScientificConsistency(model, states): DomainValidationResult {
    const a = Number(model.parameters.a);
    const b = Number(model.parameters.b);
    const c = Number(model.parameters.c);
    const issues = [];
    for (const s of states) {
      const x = Number(s.data.x);
      const y = Number(s.data.y);
      const expect = quad(a, b, c, x);
      if (Math.abs(y - expect) > 1e-9) {
        issues.push({
          severity: "error" as const,
          code: "MATH_Y_MISMATCH",
          message: `state ${s.id}: y=${y} ≠ ${expect}`,
          stateId: s.id,
        });
      }
      const yp = Number(s.data.yp);
      const dExpect = derivative(a, b, c, x);
      if (Math.abs(yp - dExpect) > 1e-9) {
        issues.push({
          severity: "error" as const,
          code: "MATH_DY_MISMATCH",
          message: `state ${s.id}: y'=${yp} ≠ ${dExpect}`,
          stateId: s.id,
        });
      }
    }
    const v = vertex(a, b, c);
    if (Math.abs(Number(model.parameters.vertexX) - v.x) > 1e-9) {
      issues.push({
        severity: "error" as const,
        code: "MATH_VERTEX",
        message: "vertex X mismatch",
      });
    }
    return { ok: issues.length === 0, issues };
  },
};

export const mathHelpers = { quad, vertex, roots, derivative, DEFAULT_QUADRATIC };
