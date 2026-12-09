import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";
import { defaultMathPlane, toScreen } from "../primitives/coords.js";

/** Ideal projectile in vacuum: a_x=0, a_y=-g. */
export const DEFAULT_PROJECTILE = {
  v0: 20, // m/s
  angleDeg: 45,
  g: 9.81, // m/s^2
} as const;

function projectileAt(
  v0: number,
  angleDeg: number,
  g: number,
  t: number
): { x: number; y: number; vx: number; vy: number; ax: number; ay: number } {
  const th = (angleDeg * Math.PI) / 180;
  const vx0 = v0 * Math.cos(th);
  const vy0 = v0 * Math.sin(th);
  return {
    x: vx0 * t,
    y: vy0 * t - 0.5 * g * t * t,
    vx: vx0,
    vy: vy0 - g * t,
    ax: 0,
    ay: -g,
  };
}

function flightTime(v0: number, angleDeg: number, g: number): number {
  const th = (angleDeg * Math.PI) / 180;
  const vy0 = v0 * Math.sin(th);
  return (2 * vy0) / g;
}

export const physicsPlugin: DomainPlugin = {
  domainId: "physics",
  domainName: "Physics",
  supportedConcepts: [
    "projectile_motion",
    "newtons_laws",
    "uniform_acceleration",
    "energy_conservation",
    "wave_propagation",
    "electric_circuits",
  ],
  capability: "PARTIAL",
  conceptStatus: {
    projectile_motion: "IMPLEMENTED",
    newtons_laws: "EXPERIMENTAL",
    uniform_acceleration: "PARTIAL",
    energy_conservation: "EXPERIMENTAL",
    wave_propagation: "UNSUPPORTED",
    electric_circuits: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const t = topic.toLowerCase();
    if (/projectile|nem xien|ném xiên|dan dao|đạn đạo|chuyen dong nem/i.test(t)) {
      return "projectile_motion";
    }
    if (/newton|dinh luat newton/i.test(t)) return "newtons_laws";
    if (/wave|song|sóng/i.test(t)) return "wave_propagation";
    return null;
  },
  validateInput(input: Record<string, unknown>): DomainValidationResult {
    const v0 = Number(input.v0 ?? DEFAULT_PROJECTILE.v0);
    const g = Number(input.g ?? DEFAULT_PROJECTILE.g);
    const issues = [];
    if (!(v0 > 0)) issues.push({ severity: "error" as const, code: "PHYS_V0", message: "v0 must be > 0" });
    if (!(g > 0)) issues.push({ severity: "error" as const, code: "PHYS_G", message: "g must be > 0" });
    return { ok: issues.length === 0, issues };
  },
  buildModel(input: Record<string, unknown>): DomainModel {
    const v0 = Number(input.v0 ?? DEFAULT_PROJECTILE.v0);
    const angleDeg = Number(input.angleDeg ?? DEFAULT_PROJECTILE.angleDeg);
    const g = Number(input.g ?? DEFAULT_PROJECTILE.g);
    const T = flightTime(v0, angleDeg, g);
    const mid = projectileAt(v0, angleDeg, g, T / 2);
    return {
      domainId: "physics",
      conceptId: "projectile_motion",
      title: "Chuyển động ném xiên (lý tưởng)",
      assumptions: [
        "Không khí trở lực = 0 (vacuum idealization)",
        "Trọng trường đều g không đổi; mặt đất phẳng y=0",
        "Không quay Trái Đất / Coriolis",
        "Điểm phóng tại gốc (0,0)",
      ],
      units: { x: "m", y: "m", v: "m/s", a: "m/s^2", t: "s", g: "m/s^2" },
      parameters: {
        v0,
        angleDeg,
        g,
        flightTime: T,
        range: mid.x * 2,
        maxHeight: mid.y,
      },
    };
  },
  generateStates(model: DomainModel, opts?: { stepCount?: number }): DomainState[] {
    const v0 = Number(model.parameters.v0);
    const angleDeg = Number(model.parameters.angleDeg);
    const g = Number(model.parameters.g);
    const T = flightTime(v0, angleDeg, g);
    const n = Math.max(10, opts?.stepCount ?? 16);
    const states: DomainState[] = [];
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * T;
      const p = projectileAt(v0, angleDeg, g, t);
      const speed = Math.hypot(p.vx, p.vy);
      states.push({
        id: `phys-p-${i}`,
        tSec: t,
        label: i === 0 ? "launch" : i === n - 1 ? "land" : "flight",
        data: {
          t,
          x: p.x,
          y: Math.max(0, p.y),
          vx: p.vx,
          vy: p.vy,
          ax: p.ax,
          ay: p.ay,
          speed,
          T,
        },
      });
    }
    return states;
  },
  buildVisualization(model: DomainModel, states: DomainState[]): DomainSceneFrame[] {
    const v0 = Number(model.parameters.v0);
    const angleDeg = Number(model.parameters.angleDeg);
    const g = Number(model.parameters.g);
    const T = flightTime(v0, angleDeg, g);
    const range = Number(model.parameters.range);
    const plane = {
      ...defaultMathPlane(),
      xMin: -2,
      xMax: Math.max(25, range * 1.15),
      yMin: -2,
      yMax: Math.max(12, Number(model.parameters.maxHeight) * 1.3),
    };
    // rebuild scales for custom bounds
    const w = 1080;
    const h = 1920;
    const marginX = Math.floor(w * 0.1);
    const marginTop = Math.floor(h * 0.18);
    const marginBottom = Math.floor(h * 0.42);
    const plotW = w - marginX * 2;
    const plotH = h - marginTop - marginBottom;
    plane.scaleX = plotW / (plane.xMax - plane.xMin);
    plane.scaleY = plotH / (plane.yMax - plane.yMin);
    plane.originX = marginX + plotW * ((0 - plane.xMin) / (plane.xMax - plane.xMin));
    plane.originY = marginTop + plotH * (1 - (0 - plane.yMin) / (plane.yMax - plane.yMin));

    const traj: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 24; i++) {
      const t = (i / 24) * T;
      const p = projectileAt(v0, angleDeg, g, t);
      traj.push(toScreen(plane, p.x, Math.max(0, p.y)));
    }

    return states.map((s, index) => {
      const x = Number(s.data.x);
      const y = Number(s.data.y);
      const vx = Number(s.data.vx);
      const vy = Number(s.data.vy);
      const pt = toScreen(plane, x, y);
      const scaleV = 0.35;
      const tip = toScreen(plane, x + vx * scaleV, y + vy * scaleV);
      const tipX = toScreen(plane, x + vx * scaleV, y);
      const tipY = toScreen(plane, x, y + vy * scaleV);
      return {
        index,
        stateId: s.id,
        title: "Ném xiên",
        caption: `t=${Number(s.data.t).toFixed(2)}s · v=(${vx.toFixed(1)}, ${vy.toFixed(1)}) m/s`,
        status: `x=${x.toFixed(1)} m · y=${y.toFixed(1)} m · g=${g}`,
        simplificationNote:
          "Mô hình lý tưởng: không sức cản không khí; g đều; không phải quỹ đạo thực tế đầy đủ.",
        primitives: [
          {
            id: "plane",
            kind: "plane",
            x: plane.originX,
            y: plane.originY,
            style: {
              xMin: plane.xMin,
              xMax: plane.xMax,
              yMin: plane.yMin,
              yMax: plane.yMax,
              scaleX: plane.scaleX,
              scaleY: plane.scaleY,
            },
          },
          { id: "traj", kind: "curve", x: 0, y: 0, points: traj, a11y: "Ideal trajectory" },
          { id: "body", kind: "particle", x: pt.x, y: pt.y, style: { r: 12 }, a11y: "Projectile" },
          {
            id: "v",
            kind: "vector",
            x: pt.x,
            y: pt.y,
            points: [pt, tip],
            text: "v",
            a11y: "Velocity",
          },
          {
            id: "vx",
            kind: "vector",
            x: pt.x,
            y: pt.y,
            points: [pt, tipX],
            text: "vx",
            style: { component: "x" },
          },
          {
            id: "vy",
            kind: "vector",
            x: pt.x,
            y: pt.y,
            points: [pt, tipY],
            text: "vy",
            style: { component: "y" },
          },
          {
            id: "g",
            kind: "vector",
            x: pt.x,
            y: pt.y,
            points: [pt, { x: pt.x, y: pt.y + 40 }],
            text: "g",
            a11y: "Gravity down",
          },
          {
            id: "legend",
            kind: "legend",
            x: 64,
            y: 110,
            text: `v0=${v0} m/s · θ=${angleDeg}° · g=${g}`,
          },
        ],
        equationLines: [
          "x = v0 cosθ · t",
          "y = v0 sinθ · t − ½ g t²",
          "vx = v0 cosθ",
          "vy = v0 sinθ − g t",
          "ax = 0 · ay = −g",
        ],
        highlightEquationLine: Number(s.data.t) < T * 0.2 ? 1 : 2,
      };
    });
  },
  buildTimeline(model, frames, durationSec): DomainTimeline {
    const states = this.generateStates(model, { stepCount: frames.length });
    const dur = Math.max(8, durationSec);
    const T = Number(model.parameters.flightTime) || 1;
    return {
      durationSec: dur,
      states: states.map((s) => ({
        ...s,
        tSec: (Number(s.data.t) / T) * dur,
      })),
      frames,
    };
  },
  validateScientificConsistency(model, states): DomainValidationResult {
    const v0 = Number(model.parameters.v0);
    const angleDeg = Number(model.parameters.angleDeg);
    const g = Number(model.parameters.g);
    const issues = [];
    const tol = 1e-6;
    for (const s of states) {
      const t = Number(s.data.t);
      const exp = projectileAt(v0, angleDeg, g, t);
      if (Math.abs(Number(s.data.x) - exp.x) > tol) {
        issues.push({
          severity: "error" as const,
          code: "PHYS_X",
          message: `x mismatch at t=${t}`,
          stateId: s.id,
        });
      }
      if (Math.abs(Number(s.data.y) - Math.max(0, exp.y)) > 1e-4) {
        issues.push({
          severity: "error" as const,
          code: "PHYS_Y",
          message: `y mismatch at t=${t}`,
          stateId: s.id,
        });
      }
      if (Math.abs(Number(s.data.vx) - exp.vx) > tol || Math.abs(Number(s.data.vy) - exp.vy) > tol) {
        issues.push({
          severity: "error" as const,
          code: "PHYS_V",
          message: `velocity mismatch at t=${t}`,
          stateId: s.id,
        });
      }
      if (Number(s.data.ax) !== 0 || Math.abs(Number(s.data.ay) + g) > tol) {
        issues.push({
          severity: "error" as const,
          code: "PHYS_A",
          message: `acceleration must be (0,-g)`,
          stateId: s.id,
        });
      }
    }
    return { ok: issues.length === 0, issues };
  },
};

export const physicsHelpers = { projectileAt, flightTime, DEFAULT_PROJECTILE };
