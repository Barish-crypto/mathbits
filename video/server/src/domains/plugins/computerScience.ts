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

/** Teaching latency order (relative, not absolute ns) — closer = faster. */
const MEMORY_TIERS = [
  { id: "regs", label: "Registers", latency: 1, sizeHint: "rất nhỏ" },
  { id: "l1", label: "L1 cache", latency: 4, sizeHint: "nhỏ" },
  { id: "l2", label: "L2 cache", latency: 12, sizeHint: "vừa" },
  { id: "l3", label: "L3 cache", latency: 40, sizeHint: "lớn hơn" },
  { id: "ram", label: "RAM", latency: 100, sizeHint: "GB" },
  { id: "disk", label: "Disk/SSD", latency: 10000, sizeHint: "chậm nhất" },
] as const;

function detectCsConcept(topic: string): string | null {
  const t = topic.toLowerCase();
  // M8.1 regression guard: Bitcoin / Blockchain / Genetic Algorithm must NEVER be hijacked into neural_forward
  if (/bitcoin|blockchain|proof[\s-]*of[\s-]*work|sha[\s-]*256|chuỗi khối|chuoi khoi|genetic|di truyền|di truyen/i.test(t)) {
    return null;
  }
  if (/neural network learn|how a neural network learns|backprop|lan truyền ngược|học của mạng nơ-?ron|gradient descent.*neural/i.test(t)) {
    return "neural_learning";
  }
  if (/neural|mang noron|mạng nơ-?ron|forward pass|deep learning/i.test(t)) {
    return "neural_forward";
  }
  if (/memory hierarchy|cache|ram|bo nho|bộ nhớ/i.test(t)) return "memory_hierarchy";
  if (/bfs|dfs|sort|algorithm|thuat toan|thuật toán/i.test(t)) return "algorithms_delegate";
  return null;
}

function buildMemoryFrames(states: DomainState[]): DomainSceneFrame[] {
  const cx = 540;
  const topY = 280;
  const gap = 160;
  return states.map((s, index) => {
    const active = Math.min(MEMORY_TIERS.length - 1, Number(s.data.tierIndex) || 0);
    const tier = MEMORY_TIERS[active]!;
    const primitives = [
      ...MEMORY_TIERS.map((t, i) => {
        const w = 200 + i * 90;
        const y = topY + i * gap;
        return {
          id: t.id,
          kind: "panel" as const,
          x: cx - w / 2,
          y,
          w,
          h: 100,
          text: t.label,
          style: { active: i === active, r: i === active ? 1 : 0 },
          a11y: `${t.label} latency~${t.latency}`,
        };
      }),
      {
        id: "legend",
        kind: "legend" as const,
        x: 48,
        y: 100,
        text: `${tier.label} · chậm hơn ↓ · lớn hơn ↓`,
      },
      {
        id: "lat",
        kind: "label" as const,
        x: 48,
        y: 160,
        text: `latency tương đối ×${tier.latency}`,
      },
    ];
    return {
      index,
      stateId: s.id,
      title: "Bộ nhớ: cache và RAM",
      caption:
        active <= 1
          ? "Gần CPU: registers / L1 — nhanh, rất nhỏ"
          : active <= 3
            ? "Cache L2/L3 giữ bản sao nóng từ RAM"
            : active === 4
              ? "RAM = bộ nhớ chính (mất khi tắt máy)"
              : "Disk/SSD: bền nhưng chậm hơn nhiều bậc",
      status: tier.label,
      simplificationNote:
        "Thứ tự latency giáo khoa (tương đối); số × không phải nanosecond máy thật.",
      primitives,
      equationLines: [
        "CPU → L1 → L2 → L3 → RAM → Disk",
        "Gần CPU: nhanh hơn, nhỏ hơn",
        `${tier.label}: ×${tier.latency} (tương đối)`,
        "Cache miss → xuống tầng chậm hơn",
      ],
      highlightEquationLine: Math.min(3, Math.floor(active / 2)),
    };
  });
}

export const computerSciencePlugin: DomainPlugin = {
  domainId: "computer_science",
  domainName: "Computer Science",
  supportedConcepts: [
    "neural_forward",
    "neural_learning",
    "memory_hierarchy",
    "network_routing",
    "cpu_pipeline",
    "algorithms_delegate",
  ],
  capability: "PARTIAL",
  conceptStatus: {
    neural_forward: "IMPLEMENTED",
    neural_learning: "IMPLEMENTED",
    algorithms_delegate: "IMPLEMENTED",
    memory_hierarchy: "PARTIAL",
    network_routing: "UNSUPPORTED",
    cpu_pipeline: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    return detectCsConcept(topic);
  },
  validateInput(input: Record<string, unknown>): DomainValidationResult {
    const concept = detectCsConcept(String(input.topic || "")) || "neural_forward";
    if (concept === "memory_hierarchy") return { ok: true, issues: [] };
    const x0 = Number(input.x0 ?? 1);
    const x1 = Number(input.x1 ?? 0.5);
    const issues = [];
    if (!Number.isFinite(x0) || !Number.isFinite(x1)) {
      issues.push({ severity: "error" as const, code: "CS_INPUT", message: "inputs must be finite" });
    }
    return { ok: issues.length === 0, issues };
  },
  buildModel(input: Record<string, unknown>): DomainModel {
    const conceptId = detectCsConcept(String(input.topic || "")) || "neural_forward";
    if (conceptId === "memory_hierarchy") {
      return {
        domainId: "computer_science",
        conceptId: "memory_hierarchy",
        title: "Bộ nhớ máy tính: cache và RAM",
        assumptions: [
          "Thứ tự tìm: registers → L1 → L2 → L3 → RAM → disk",
          "Latency tương đối mang tính giáo khoa — không gắn ns CPU cụ thể",
          "Không mô hình hóa multi-core / NUMA / virtual memory đầy đủ",
        ],
        units: { latency: "relative" },
        parameters: {
          tierCount: MEMORY_TIERS.length,
          ramLatency: MEMORY_TIERS[4]!.latency,
          l1Latency: MEMORY_TIERS[1]!.latency,
        },
      };
    }
    if (conceptId === "neural_learning") {
      const lr = Number(input.learningRate ?? 0.35);
      const targetY = Number(input.targetY ?? 0.9);
      const initW = Number(input.initWeight ?? 0.15);
      const x = Number(input.x ?? 1.0);
      return {
        domainId: "computer_science",
        conceptId: "neural_learning",
        title: "Mạng nơ-ron học bằng Lan truyền ngược & Gradient Descent",
        assumptions: [
          "Mô hình giáo khoa: lan truyền xuôi → hàm mất mát MSE L = ½(ŷ - y)² → đạo hàm ngược ∂L/∂w → cập nhật w ← w - η·∂L/∂w",
          "Ví dụ đơn giản hóa với tốc độ học cố định η = 0.35 và dữ liệu mẫu xác định",
          "Không mô phỏng tối ưu hóa Adam / batch normalization / mini-batch GPU quy mô lớn",
        ],
        units: { loss: "MSE", lr: "1" },
        parameters: { x, targetY, initW, lr, epochs: 12 },
      };
    }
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
    if (model.conceptId === "memory_hierarchy") {
      const n = Math.max(MEMORY_TIERS.length, opts?.stepCount ?? MEMORY_TIERS.length);
      return Array.from({ length: n }, (_, i) => {
        const tierIndex = Math.min(MEMORY_TIERS.length - 1, Math.floor((i / Math.max(1, n - 1)) * (MEMORY_TIERS.length - 1)));
        const tier = MEMORY_TIERS[tierIndex]!;
        return {
          id: `cs-mem-${tier.id}-${i}`,
          tSec: i,
          label: tier.id,
          data: {
            tierIndex,
            latency: tier.latency,
            ramLatency: MEMORY_TIERS[4]!.latency,
            l1Latency: MEMORY_TIERS[1]!.latency,
          },
        };
      });
    }
    if (model.conceptId === "neural_learning") {
      const x = Number(model.parameters.x ?? 1.0);
      const targetY = Number(model.parameters.targetY ?? 0.9);
      const lr = Number(model.parameters.lr ?? 0.35);
      const n = Math.max(8, opts?.stepCount ?? 12);
      let w = Number(model.parameters.initW ?? 0.15);
      return Array.from({ length: n }, (_, epoch) => {
        const yHat = 1 / (1 + Math.exp(-(w * x)));
        const err = yHat - targetY;
        const loss = 0.5 * err * err;
        const grad = err * yHat * (1 - yHat) * x;
        const state: DomainState = {
          id: `cs-learn-e${epoch}`,
          tSec: epoch,
          label: `epoch=${epoch}`,
          data: { epoch, w, yHat, targetY, loss, grad, lr },
        };
        w = w - lr * grad;
        return state;
      });
    }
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
  buildVisualization(model, states): DomainSceneFrame[] {
    if (model.conceptId === "memory_hierarchy") return buildMemoryFrames(states);
    if (model.conceptId === "neural_learning") {
      const safeNum = (v: unknown, fallback = 0): number => {
        const n = Number(v);
        return Number.isFinite(n) ? n : fallback;
      };
      const losses = states.map((st) => safeNum(st.data.loss, 0));
      const maxLoss = Math.max(1e-6, ...losses);
      const curvePts = states.map((st, idx) => {
        const u = states.length <= 1 ? 0 : idx / (states.length - 1);
        const lNorm = Math.min(1, Math.max(0, safeNum(st.data.loss, 0) / maxLoss));
        return {
          x: Math.round(140 + u * 800),
          y: Math.round(1080 - lNorm * 280),
        };
      });
      return states.map((s, index) => {
        const epoch = Math.round(safeNum(s.data.epoch, index));
        const w = safeNum(s.data.w, 0);
        const yHat = safeNum(s.data.yHat, 0.5);
        const targetY = safeNum(s.data.targetY, 0.9);
        const loss = safeNum(s.data.loss, 0);
        const grad = safeNum(s.data.grad, 0);
        const lr = safeNum(s.data.lr, 0.35);
        const wNext = w - lr * grad;
        const curPt = curvePts[index] ?? { x: 140, y: 1080 };
        return {
          index,
          stateId: s.id,
          title: "Neural Learning: Backprop & GD",
          caption: `Epoch ${epoch}: L = ${loss.toFixed(5)} · yHat = ${yHat.toFixed(4)} / y = ${targetY.toFixed(2)}`,
          status: `epoch=${epoch} · w=${w.toFixed(3)} · lr=${lr.toFixed(2)}`,
          simplificationNote: "Mô hình 1 trọng số giáo khoa: MSE L = ½(ŷ - y)², η cố định.",
          primitives: [
            {
              id: "node-x",
              kind: "particle" as const,
              x: 200,
              y: 520,
              text: "x",
              style: { r: 28, fill: "#3b82f6" },
            },
            {
              id: "node-w",
              kind: "particle" as const,
              x: 540,
              y: 520,
              text: `w=${w.toFixed(2)}`,
              style: { r: 34, fill: "#8b5cf6" },
            },
            {
              id: "node-yhat",
              kind: "particle" as const,
              x: 860,
              y: 520,
              text: `y=${yHat.toFixed(2)}`,
              style: { r: 32, fill: "#10b981" },
            },
            {
              id: "edge-xw",
              kind: "bond" as const,
              x: 0,
              y: 0,
              points: [
                { x: 232, y: 520 },
                { x: 502, y: 520 },
              ],
            },
            {
              id: "edge-wy",
              kind: "bond" as const,
              x: 0,
              y: 0,
              points: [
                { x: 578, y: 520 },
                { x: 824, y: 520 },
              ],
            },
            {
              id: "loss-curve",
              kind: "curve" as const,
              x: 0,
              y: 0,
              points: curvePts,
            },
            {
              id: "loss-cursor",
              kind: "point" as const,
              x: curPt.x,
              y: curPt.y,
              text: `L=${loss.toFixed(3)}`,
              style: { r: 12, fill: "#f59e0b" },
            },
            {
              id: "legend",
              kind: "legend" as const,
              x: 64,
              y: 250,
              text: `MSE Loss · target=${targetY.toFixed(2)} · lr=${lr.toFixed(2)}`,
            },
          ],
          equationLines: [
            `epoch = ${epoch}, lr = ${lr.toFixed(2)}`,
            `w = ${w.toFixed(4)} -> yHat = ${yHat.toFixed(4)} (target = ${targetY.toFixed(2)})`,
            `loss = 0.5 * (yHat - target)^2 = ${loss.toFixed(5)}`,
            `grad = ${grad.toFixed(5)} -> w_next = ${wNext.toFixed(4)}`,
          ],
          highlightEquationLine: Math.min(4, (index % 4) + 1),
        };
      });
    }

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
            id: "e1_cross",
            kind: "bond" as const,
            x: 0,
            y: 0,
            points: [
              { x: 230, y: 560 },
              { x: 510, y: 760 },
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
            id: "e2_cross",
            kind: "bond" as const,
            x: 0,
            y: 0,
            points: [
              { x: 230, y: 760 },
              { x: 510, y: 560 },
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
    if (model.conceptId === "memory_hierarchy") {
      const issues = [];
      for (let i = 1; i < MEMORY_TIERS.length; i++) {
        if (!(MEMORY_TIERS[i]!.latency > MEMORY_TIERS[i - 1]!.latency)) {
          issues.push({
            severity: "error" as const,
            code: "CS_MEM_ORDER",
            message: `tier ${MEMORY_TIERS[i]!.id} must be slower than ${MEMORY_TIERS[i - 1]!.id}`,
          });
        }
      }
      for (const s of states) {
        const idx = Number(s.data.tierIndex);
        if (!Number.isFinite(idx) || idx < 0 || idx >= MEMORY_TIERS.length) {
          issues.push({
            severity: "error" as const,
            code: "CS_MEM_TIER",
            message: `bad tierIndex ${idx}`,
            stateId: s.id,
          });
        }
      }
      return { ok: issues.length === 0, issues };
    }
    if (model.conceptId === "neural_learning") {
      const issues = [];
      for (let i = 1; i < states.length; i++) {
        const prevLoss = Number(states[i - 1]!.data.loss);
        const curLoss = Number(states[i]!.data.loss);
        if (!Number.isFinite(curLoss) || curLoss > prevLoss + 1e-6) {
          issues.push({
            severity: "error" as const,
            code: "CS_LOSS_MONO",
            message: `Loss failed to decrease at epoch ${i}: ${curLoss} > ${prevLoss}`,
            stateId: states[i]!.id,
          });
        }
      }
      return { ok: issues.length === 0, issues };
    }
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
