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

function detectChemConcept(topic: string): string | null {
  const t = topic.toLowerCase();
  if (/h2o|nuoc|nước|water molecule|phan tu nuoc/i.test(t)) return "water_molecule";
  if (/atom|nguyen tu|nguyên tử|bohr/i.test(t)) return "atomic_structure";
  if (/bond|lien ket|liên kết/i.test(t)) return "chemical_bond";
  return null;
}

export const chemistryPlugin: DomainPlugin = {
  domainId: "chemistry",
  domainName: "Chemistry",
  supportedConcepts: ["water_molecule", "atomic_structure", "chemical_bond", "balanced_reaction"],
  capability: "PARTIAL",
  conceptStatus: {
    water_molecule: "IMPLEMENTED",
    atomic_structure: "PARTIAL",
    chemical_bond: "PARTIAL",
    balanced_reaction: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    return detectChemConcept(topic);
  },
  validateInput(input: Record<string, unknown> = {}): DomainValidationResult {
    const concept = detectChemConcept(String(input.topic || "")) || "water_molecule";
    if (concept === "atomic_structure" || concept === "chemical_bond") {
      return { ok: true, issues: [] };
    }
    return { ok: true, issues: [] };
  },
  buildModel(input: Record<string, unknown> = {}): DomainModel {
    const conceptId = detectChemConcept(String(input.topic || "")) || "water_molecule";
    if (conceptId === "atomic_structure") {
      return {
        domainId: "chemistry",
        conceptId: "atomic_structure",
        title: "Mô hình Bohr (giáo khoa)",
        assumptions: [
          "Quỹ đạo tròn cố định — không phải quỹ đạo lượng tử hiện đại",
          "Minh họa proton/neutron trong nhân + electron trên vỏ",
          "Không tính phổ / mức năng lượng chính xác nguyên tố cụ thể",
        ],
        units: {},
        parameters: { protons: 1, neutrons: 0, electrons: 1, shells: 1 },
      };
    }
    if (conceptId === "chemical_bond") {
      return {
        domainId: "chemistry",
        conceptId: "chemical_bond",
        title: "Liên kết cộng hóa trị (minh họa H–H)",
        assumptions: [
          "Hai nguyên tử H dùng chung cặp electron — sơ đồ Lewis giáo khoa",
          "Không mô phỏng orbital phân tử / mật độ điện tử",
        ],
        units: {},
        parameters: { atoms: 2, sharedPairs: 1 },
      };
    }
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
  generateStates(model, opts?: { stepCount?: number }): DomainState[] {
    if (model.conceptId === "atomic_structure") {
      const n = Math.max(8, opts?.stepCount ?? 10);
      return Array.from({ length: n }, (_, i) => {
        const u = i / Math.max(1, n - 1);
        const theta = u * Math.PI * 2;
        return {
          id: `chem-bohr-${i}`,
          tSec: i,
          label: i < 3 ? "nucleus" : "electron",
          data: { theta, phase: i < 3 ? 0 : 1, r: 160 },
        };
      });
    }
    if (model.conceptId === "chemical_bond") {
      const n = Math.max(8, opts?.stepCount ?? 10);
      return Array.from({ length: n }, (_, i) => {
        const u = i / Math.max(1, n - 1);
        return {
          id: `chem-bond-${i}`,
          tSec: i,
          label: u < 0.4 ? "approach" : u < 0.7 ? "share" : "molecule",
          data: { sep: 220 - u * 80, shared: u >= 0.4 ? 1 : 0, phase: u < 0.4 ? 0 : u < 0.7 ? 1 : 2 },
        };
      });
    }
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
  buildVisualization(model, states): DomainSceneFrame[] {
    if (model.conceptId === "atomic_structure") {
      const cx = 540;
      const cy = 960;
      return states.map((s, index) => {
        const th = Number(s.data.theta);
        const r = Number(s.data.r);
        const ex = cx + r * Math.cos(th);
        const ey = cy + r * Math.sin(th);
        const shell = Array.from({ length: 48 }, (_, i) => {
          const a = (i / 48) * Math.PI * 2;
          return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
        });
        return {
          index,
          stateId: s.id,
          title: "Bohr (giáo khoa)",
          caption: Number(s.data.phase) === 0 ? "Nhân: proton (+)" : "Electron trên quỹ đạo minh họa",
          status: "H (Z=1) — sơ đồ",
          simplificationNote: "Bohr teaching model — not modern QM orbitals.",
          primitives: [
            {
              id: "shell",
              kind: "orbit" as const,
              x: cx,
              y: cy,
              points: shell,
              a11y: "Electron shell",
            },
            {
              id: "nucleus",
              kind: "particle" as const,
              x: cx,
              y: cy,
              text: "+",
              style: { r: 36, emphasis: true },
              a11y: "Nucleus",
            },
            {
              id: "e",
              kind: "particle" as const,
              x: ex,
              y: ey,
              text: "e−",
              style: { r: 18 },
              a11y: "Electron",
            },
            {
              id: "legend",
              kind: "legend" as const,
              x: 48,
              y: 110,
              text: "Nhân (+) · electron (−) · quỹ đạo cố định",
            },
          ],
          equationLines: ["Z = số proton", "Electron trên vỏ (minh họa)", "Không phải orbital QM"],
          highlightEquationLine: Number(s.data.phase),
        };
      });
    }
    if (model.conceptId === "chemical_bond") {
      return states.map((s, index) => {
        const sep = Number(s.data.sep);
        const mid = 540;
        const y = 960;
        const shared = Number(s.data.shared) === 1;
        return {
          index,
          stateId: s.id,
          title: "Liên kết H–H",
          caption: shared ? "Dùng chung cặp electron" : "Hai nguyên tử tiến lại",
          status: shared ? "covalent pair" : "approach",
          simplificationNote: "Lewis sketch — not MO theory.",
          primitives: [
            {
              id: "h1",
              kind: "molecule" as const,
              x: mid - sep / 2,
              y,
              text: "H",
              style: { r: 32, fill: "#e2e8f0" },
            },
            {
              id: "h2",
              kind: "molecule" as const,
              x: mid + sep / 2,
              y,
              text: "H",
              style: { r: 32, fill: "#e2e8f0" },
            },
            ...(shared
              ? [
                  {
                    id: "pair",
                    kind: "bond" as const,
                    x: mid - 20,
                    y,
                    points: [
                      { x: mid - 20, y },
                      { x: mid + 20, y },
                    ],
                    a11y: "Shared pair",
                  },
                ]
              : []),
            {
              id: "legend",
              kind: "legend" as const,
              x: 48,
              y: 110,
              text: shared ? "H:H → H–H" : "Hai H tách rời",
            },
          ],
          equationLines: ["Cộng hóa trị: dùng chung e−", "H· + ·H → H–H", "Sơ đồ Lewis"],
          highlightEquationLine: shared ? 1 : 0,
        };
      });
    }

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
    if (model.conceptId === "atomic_structure") {
      const issues = [];
      for (const s of states) {
        if (!Number.isFinite(Number(s.data.theta))) {
          issues.push({
            severity: "error" as const,
            code: "CHEM_BOHR_THETA",
            message: "theta must be finite",
            stateId: s.id,
          });
        }
      }
      return { ok: issues.length === 0, issues };
    }
    if (model.conceptId === "chemical_bond") {
      return { ok: true, issues: [] };
    }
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
