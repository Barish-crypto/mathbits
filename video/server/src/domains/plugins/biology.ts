import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";

/** Conceptual DNA replication stages — not a molecular dynamics simulation. */
const STAGES = [
  { id: "helix", title: "DNA xoắn kép", note: "Hai mạch bổ sung A-T, C-G" },
  { id: "unwind", title: "Tháo xoắn", note: "Helicase (khái niệm) tách đôi" },
  { id: "primer", title: "Primer", note: "RNA primer khởi đầu tổng hợp" },
  { id: "synthesis", title: "Tổng hợp", note: "Polymerase thêm nucleotide" },
  { id: "two_helices", title: "Hai phân tử con", note: "Bán bảo toàn (semi-conservative)" },
] as const;

export const biologyPlugin: DomainPlugin = {
  domainId: "biology",
  domainName: "Biology",
  supportedConcepts: ["dna_replication", "cell_structure", "evolution", "ecosystem"],
  capability: "PARTIAL",
  conceptStatus: {
    dna_replication: "IMPLEMENTED",
    cell_structure: "EXPERIMENTAL",
    evolution: "UNSUPPORTED",
    ecosystem: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const t = topic.toLowerCase();
    if (/dna|nhan ban|nhân bản|replication|xoắn kép|xoan kep/i.test(t)) return "dna_replication";
    if (/cell|te bao|tế bào|organelle/i.test(t)) return "cell_structure";
    return null;
  },
  validateInput(): DomainValidationResult {
    return { ok: true, issues: [] };
  },
  buildModel(): DomainModel {
    return {
      domainId: "biology",
      conceptId: "dna_replication",
      title: "Nhân bản DNA (mô hình khái niệm)",
      assumptions: [
        "Sơ đồ giáo khoa bán bảo toàn — không mô phỏng động lực phân tử",
        "Không mô tả Okazaki fragments chi tiết trên leading/lagging cùng lúc",
        "Base pairing A-T / C-G như quan hệ bổ sung tiêu chuẩn",
      ],
      units: {},
      parameters: { stageCount: STAGES.length },
    };
  },
  generateStates(_model, opts?: { stepCount?: number }): DomainState[] {
    const n = Math.max(STAGES.length, opts?.stepCount ?? STAGES.length);
    return Array.from({ length: n }, (_, i) => {
      const stage = STAGES[Math.min(i, STAGES.length - 1)]!;
      return {
        id: `bio-dna-${stage.id}`,
        tSec: i,
        label: stage.id,
        data: {
          stageIndex: Math.min(i, STAGES.length - 1),
          strandSeparation: Math.min(1, i / (STAGES.length - 1)),
          daughterCount: i >= STAGES.length - 1 ? 2 : 1,
        },
      };
    });
  },
  buildVisualization(_model, states): DomainSceneFrame[] {
    return states.map((s, index) => {
      const si = Number(s.data.stageIndex);
      const stage = STAGES[si]!;
      const sep = Number(s.data.strandSeparation);
      const y0 = 520;
      const leftX = 420 - sep * 80;
      const rightX = 660 + sep * 80;
      const bases = ["A", "T", "G", "C", "A"];
      const complements = ["T", "A", "C", "G", "T"];
      const primitives = [
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 110,
          text: "DNA — mô hình khái niệm",
        },
        ...bases.map((b, i) => ({
          id: `L${i}`,
          kind: "label" as const,
          x: leftX,
          y: y0 + i * 70,
          text: b,
          style: { r: 22 },
        })),
        ...complements.map((b, i) => ({
          id: `R${i}`,
          kind: "label" as const,
          x: rightX,
          y: y0 + i * 70,
          text: b,
          style: { r: 22 },
        })),
        ...bases.map((_, i) => ({
          id: `bond${i}`,
          kind: "bond" as const,
          x: leftX,
          y: y0 + i * 70,
          points: [
            { x: leftX + 30, y: y0 + i * 70 },
            { x: rightX - 30, y: y0 + i * 70 },
          ],
          style: { opacity: 1 - sep * 0.7 },
        })),
      ];
      if (Number(s.data.daughterCount) >= 2) {
        primitives.push({
          id: "daughter",
          kind: "label",
          x: 540,
          y: 980,
          text: "2× DNA con",
          style: { r: 10 },
        });
      }
      return {
        index,
        stateId: s.id,
        title: stage.title,
        caption: stage.note,
        status: `Giai đoạn ${si + 1}/${STAGES.length}`,
        simplificationNote:
          "Đây là trực quan khái niệm — không phải mô phỏng thí nghiệm / MD.",
        primitives,
        equationLines: [
          "A ↔ T",
          "C ↔ G",
          "Semi-conservative replication",
          stage.title,
        ],
        highlightEquationLine: Math.min(4, si + 1),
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
  validateScientificConsistency(_model, states): DomainValidationResult {
    const issues = [];
    for (const s of states) {
      const sep = Number(s.data.strandSeparation);
      if (!(sep >= 0 && sep <= 1)) {
        issues.push({
          severity: "error" as const,
          code: "BIO_SEP",
          message: "strandSeparation must be in [0,1]",
          stateId: s.id,
        });
      }
    }
    const last = states[states.length - 1];
    if (last && Number(last.data.daughterCount) !== 2) {
      issues.push({
        severity: "warning" as const,
        code: "BIO_DAUGHTER",
        message: "Final stage should show two daughter helices",
      });
    }
    return { ok: issues.filter((i) => i.severity === "error").length === 0, issues };
  },
};
