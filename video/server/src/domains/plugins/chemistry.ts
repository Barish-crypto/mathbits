import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";

/** Water molecule — VSEPR bent geometry (~104.5°). Conceptual, not QM. */
export const WATER_BOND_ANGLE_DEG = 104.5;

export const chemistryPlugin: DomainPlugin = {
  domainId: "chemistry",
  domainName: "Chemistry",
  supportedConcepts: ["water_molecule", "atomic_structure", "chemical_bond", "balanced_reaction"],
  capability: "PARTIAL",
  conceptStatus: {
    water_molecule: "IMPLEMENTED",
    atomic_structure: "EXPERIMENTAL",
    chemical_bond: "PARTIAL",
    balanced_reaction: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const t = topic.toLowerCase();
    if (/h2o|nuoc|nước|water molecule|phan tu nuoc/i.test(t)) return "water_molecule";
    if (/atom|nguyen tu|nguyên tử|bohr/i.test(t)) return "atomic_structure";
    if (/bond|lien ket|liên kết/i.test(t)) return "chemical_bond";
    return null;
  },
  validateInput(): DomainValidationResult {
    return { ok: true, issues: [] };
  },
  buildModel(): DomainModel {
    return {
      domainId: "chemistry",
      conceptId: "water_molecule",
      title: "Phân tử H₂O (hình học VSEPR)",
      assumptions: [
        "Góc liên kết ~104.5° (thực nghiệm gần đúng; mô hình VSEPR giáo khoa)",
        "Không tính quỹ đạo phân tử / mật độ điện tử QM",
        "Tỷ lệ khoảng cách O–H mang tính minh họa tỉ lệ",
      ],
      units: { angle: "deg" },
      parameters: { bondAngleDeg: WATER_BOND_ANGLE_DEG, atoms: 3 },
    };
  },
  generateStates(_model, opts?: { stepCount?: number }): DomainState[] {
    const n = Math.max(8, opts?.stepCount ?? 10);
    return Array.from({ length: n }, (_, i) => {
      const u = i / (n - 1);
      const angle = 180 - u * (180 - WATER_BOND_ANGLE_DEG); // animate from linear to bent
      return {
        id: `chem-h2o-${i}`,
        tSec: i,
        label: u < 0.3 ? "atoms" : u < 0.7 ? "bonds" : "bent",
        data: {
          angleDeg: angle,
          showLonePairs: u > 0.5 ? 1 : 0,
          polarity: u,
        },
      };
    });
  },
  buildVisualization(_model, states): DomainSceneFrame[] {
    const ox = 540;
    const oy = 720;
    const bondLen = 160;
    return states.map((s, index) => {
      const ang = Number(s.data.angleDeg);
      const half = (ang * Math.PI) / 180 / 2;
      const h1 = { x: ox - bondLen * Math.sin(half), y: oy + bondLen * Math.cos(half) };
      const h2 = { x: ox + bondLen * Math.sin(half), y: oy + bondLen * Math.cos(half) };
      return {
        index,
        stateId: s.id,
        title: "H₂O",
        caption: `Góc H–O–H ≈ ${ang.toFixed(1)}° (mục tiêu ${WATER_BOND_ANGLE_DEG}°)`,
        status: Number(s.data.showLonePairs) ? "Cặp electron tự do → góc < 109.5°" : "Tạo liên kết O–H",
        simplificationNote: "VSEPR giáo khoa — không phải tính toán lượng tử.",
        primitives: [
          { id: "O", kind: "molecule", x: ox, y: oy, text: "O", style: { r: 36, fill: "#38bdf8" } },
          { id: "H1", kind: "molecule", x: h1.x, y: h1.y, text: "H", style: { r: 24, fill: "#e2e8f0" } },
          { id: "H2", kind: "molecule", x: h2.x, y: h2.y, text: "H", style: { r: 24, fill: "#e2e8f0" } },
          {
            id: "b1",
            kind: "bond",
            x: ox,
            y: oy,
            points: [
              { x: ox, y: oy },
              { x: h1.x, y: h1.y },
            ],
          },
          {
            id: "b2",
            kind: "bond",
            x: ox,
            y: oy,
            points: [
              { x: ox, y: oy },
              { x: h2.x, y: h2.y },
            ],
          },
          {
            id: "legend",
            kind: "legend",
            x: 64,
            y: 110,
            text: "VSEPR · H₂O bent",
          },
        ],
        equationLines: ["H₂O", `∠HOH → ${WATER_BOND_ANGLE_DEG}°`, "δ− trên O · δ+ trên H"],
        highlightEquationLine: 2,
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
    const target = Number(model.parameters.bondAngleDeg);
    const last = states[states.length - 1]!;
    const issues = [];
    if (Math.abs(Number(last.data.angleDeg) - target) > 0.05) {
      issues.push({
        severity: "error" as const,
        code: "CHEM_ANGLE",
        message: `Final angle ${last.data.angleDeg} ≠ ${target}`,
        stateId: last.id,
      });
    }
    return { ok: issues.length === 0, issues };
  },
};
