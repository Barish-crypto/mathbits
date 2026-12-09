import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";

/** Tiny 2→2→1 network forward pass — deterministic weights. */
const W1 = [
  [0.5, -0.3],
  [0.2, 0.8],
] as const;
const B1 = [0.1, -0.2] as const;
const W2 = [0.4, -0.6] as const;
const B2 = 0.05;

function relu(x: number): number {
  return Math.max(0, x);
}

export function forwardPass(input: [number, number]): {
  z1: number[];
  a1: number[];
  z2: number;
  a2: number;
} {
  const z1 = [
    W1[0][0] * input[0] + W1[0][1] * input[1] + B1[0],
    W1[1][0] * input[0] + W1[1][1] * input[1] + B1[1],
  ];
  const a1 = z1.map(relu);
  const z2 = W2[0] * a1[0]! + W2[1] * a1[1]! + B2;
  const a2 = 1 / (1 + Math.exp(-z2)); // sigmoid output
  return { z1, a1, z2, a2 };
}

export const computerSciencePlugin: DomainPlugin = {
  domainId: "computer_science",
  domainName: "Computer Science",
  supportedConcepts: [
    "neural_forward",
    "memory_hierarchy",
    "network_routing",
    "cpu_pipeline",
    "algorithms_delegate",
  ],
  capability: "PARTIAL",
  conceptStatus: {
    neural_forward: "IMPLEMENTED",
    algorithms_delegate: "IMPLEMENTED",
    memory_hierarchy: "EXPERIMENTAL",
    network_routing: "UNSUPPORTED",
    cpu_pipeline: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const t = topic.toLowerCase();
    if (/neural|mang noron|mạng nơ-?ron|forward pass|deep learning/i.test(t)) {
      return "neural_forward";
    }
    if (/memory hierarchy|cache|ram|bo nho/i.test(t)) return "memory_hierarchy";
    if (/bfs|dfs|sort|algorithm|thuat toan|thuật toán/i.test(t)) return "algorithms_delegate";
    return null;
  },
  validateInput(input: Record<string, unknown>): DomainValidationResult {
    const x0 = Number(input.x0 ?? 1);
    const x1 = Number(input.x1 ?? 0.5);
    const issues = [];
    if (!Number.isFinite(x0) || !Number.isFinite(x1)) {
      issues.push({ severity: "error" as const, code: "CS_INPUT", message: "inputs must be finite" });
    }
    return { ok: issues.length === 0, issues };
  },
  buildModel(input: Record<string, unknown>): DomainModel {
    const x0 = Number(input.x0 ?? 1);
    const x1 = Number(input.x1 ?? 0.5);
    const out = forwardPass([x0, x1]);
    return {
      domainId: "computer_science",
      conceptId: "neural_forward",
      title: "Lan truyền xuôi mạng 2-2-1",
      assumptions: [
        "Trọng số cố định minh họa — không huấn luyện",
        "ReLU ẩn + sigmoid đầu ra",
        "Không phải kiến trúc production",
      ],
      units: {},
      parameters: {
        x0,
        x1,
        a2: out.a2,
        z2: out.z2,
      },
    };
  },
  generateStates(model: DomainModel, opts?: { stepCount?: number }): DomainState[] {
    const x0 = Number(model.parameters.x0);
    const x1 = Number(model.parameters.x1);
    const out = forwardPass([x0, x1]);
    const phases = ["input", "z1", "a1", "z2", "a2"] as const;
    const n = Math.max(phases.length, opts?.stepCount ?? phases.length);
    return Array.from({ length: n }, (_, i) => {
      const phase = phases[Math.min(i, phases.length - 1)]!;
      return {
        id: `cs-nn-${phase}`,
        tSec: i,
        label: phase,
        data: {
          phaseIndex: Math.min(i, phases.length - 1),
          x0,
          x1,
          z10: out.z1[0]!,
          z11: out.z1[1]!,
          a10: out.a1[0]!,
          a11: out.a1[1]!,
          z2: out.z2,
          a2: out.a2,
        },
      };
    });
  },
  buildVisualization(_model, states): DomainSceneFrame[] {
    const nodes = [
      { id: "in0", x: 200, y: 560 },
      { id: "in1", x: 200, y: 760 },
      { id: "h0", x: 540, y: 560 },
      { id: "h1", x: 540, y: 760 },
      { id: "out", x: 860, y: 660 },
    ];
    return states.map((s, index) => {
      const pi = Number(s.data.phaseIndex);
      return {
        index,
        stateId: s.id,
        title: "Forward pass",
        caption: `a2 (sigmoid) = ${Number(s.data.a2).toFixed(4)}`,
        status: ["Input", "z¹", "a¹=ReLU(z¹)", "z²", "a²=σ(z²)"][pi],
        simplificationNote: "Đồ thị tính toán cố định — không training / không batch norm.",
        primitives: [
          ...nodes.map((n) => ({
            id: n.id,
            kind: "particle" as const,
            x: n.x,
            y: n.y,
            text: n.id,
            style: { r: 28, active: pi >= (n.id.startsWith("in") ? 0 : n.id.startsWith("h") ? 1 : 3) },
          })),
          {
            id: "e1",
            kind: "bond" as const,
            x: 0,
            y: 0,
            points: [
              { x: 230, y: 560 },
              { x: 510, y: 560 },
            ],
          },
          {
            id: "e2",
            kind: "bond" as const,
            x: 0,
            y: 0,
            points: [
              { x: 230, y: 760 },
              { x: 510, y: 760 },
            ],
          },
          {
            id: "e3",
            kind: "bond" as const,
            x: 0,
            y: 0,
            points: [
              { x: 570, y: 560 },
              { x: 830, y: 660 },
            ],
          },
          {
            id: "e4",
            kind: "bond" as const,
            x: 0,
            y: 0,
            points: [
              { x: 570, y: 760 },
              { x: 830, y: 660 },
            ],
          },
          {
            id: "legend",
            kind: "legend" as const,
            x: 64,
            y: 110,
            text: "2-2-1 · ReLU · sigmoid",
          },
        ],
        equationLines: [
          `x = [${Number(s.data.x0)}, ${Number(s.data.x1)}]`,
          `z¹ = [${Number(s.data.z10).toFixed(3)}, ${Number(s.data.z11).toFixed(3)}]`,
          `a¹ = [${Number(s.data.a10).toFixed(3)}, ${Number(s.data.a11).toFixed(3)}]`,
          `a² = ${Number(s.data.a2).toFixed(4)}`,
        ],
        highlightEquationLine: Math.min(4, pi + 1),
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
    const out = forwardPass([Number(model.parameters.x0), Number(model.parameters.x1)]);
    const issues = [];
    const last = states[states.length - 1]!;
    if (Math.abs(Number(last.data.a2) - out.a2) > 1e-12) {
      issues.push({
        severity: "error" as const,
        code: "CS_A2",
        message: "output activation mismatch",
        stateId: last.id,
      });
    }
    for (const s of states) {
      if (Number(s.data.a10) < 0 || Number(s.data.a11) < 0) {
        issues.push({
          severity: "error" as const,
          code: "CS_RELU",
          message: "ReLU activations must be ≥ 0",
          stateId: s.id,
        });
      }
    }
    return { ok: issues.length === 0, issues };
  },
};
