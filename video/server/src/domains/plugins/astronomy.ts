import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";

/** Circular two-body teaching orbit: fixed central mass, ω constant. */
export const DEFAULT_ORBIT = { radiusAu: 1, periodDays: 365.25 } as const;

export const astronomyPlugin: DomainPlugin = {
  domainId: "astronomy",
  domainName: "Astronomy",
  supportedConcepts: ["circular_orbit", "solar_system_scale", "galaxy"],
  capability: "PARTIAL",
  conceptStatus: {
    circular_orbit: "IMPLEMENTED",
    solar_system_scale: "PARTIAL",
    galaxy: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const t = topic.toLowerCase();
    // Scale / solar system before generic orbit (topics often say "hệ Mặt Trời").
    if (
      /solar.?system|he mat troi|hệ mặt trời|ty le kich thuoc|tỷ lệ kích thước|kich thuoc he|kích thước hệ/i.test(
        t
      )
    ) {
      return "solar_system_scale";
    }
    if (/orbit|quy dao|quỹ đạo|hanh tinh|hành tinh|trai dat|trái đất/i.test(t)) {
      return "circular_orbit";
    }
    return null;
  },
  validateInput(input: Record<string, unknown>): DomainValidationResult {
    const concept = this.detectConcept(String(input.topic || "")) || "circular_orbit";
    if (concept === "solar_system_scale") return { ok: true, issues: [] };
    const r = Number(input.radiusAu ?? DEFAULT_ORBIT.radiusAu);
    const issues = [];
    if (!(r > 0)) issues.push({ severity: "error" as const, code: "ASTRO_R", message: "radiusAu > 0" });
    return { ok: issues.length === 0, issues };
  },
  buildModel(input: Record<string, unknown>): DomainModel {
    const conceptId = this.detectConcept(String(input.topic || "")) || "circular_orbit";
    if (conceptId === "solar_system_scale") {
      return {
        domainId: "astronomy",
        conceptId: "solar_system_scale",
        title: "Tỷ lệ kích thước hệ Mặt Trời (minh họa)",
        assumptions: [
          "Bán kính trên màn hình đã nén log — KHÔNG đúng tỷ lệ thật",
          "Chỉ so sánh tương đối Sun ≫ Earth ≫ Moon-scale body",
          "Không phải mô hình khoảng cách AU trung thực",
        ],
        units: { r: "illustrative_px" },
        parameters: { sunR: 180, earthR: 18, moonR: 5, bodyCount: 3 },
      };
    }
    const radiusAu = Number(input.radiusAu ?? DEFAULT_ORBIT.radiusAu);
    const periodDays = Number(input.periodDays ?? DEFAULT_ORBIT.periodDays);
    return {
      domainId: "astronomy",
      conceptId: "circular_orbit",
      title: "Quỹ đạo tròn hai vật (giáo khoa)",
      assumptions: [
        "Quỹ đạo tròn — không phải ellipse Kepler đầy đủ",
        "Khối tâm ≈ tâm ngôi sao cố định (M_star ≫ m_planet)",
        "Không nhiễu loạn hành tinh khác",
        "Tỷ lệ AU trên màn hình là minh họa, không đúng tỷ lệ hệ Mặt Trời thật",
      ],
      units: { r: "AU", t: "day", omega: "rad/day" },
      parameters: {
        radiusAu,
        periodDays,
        omega: (2 * Math.PI) / periodDays,
      },
    };
  },
  generateStates(model: DomainModel, opts?: { stepCount?: number }): DomainState[] {
    if (model.conceptId === "solar_system_scale") {
      const n = Math.max(6, opts?.stepCount ?? 9);
      return Array.from({ length: n }, (_, i) => ({
        id: `astro-scale-${i}`,
        tSec: i,
        label: i < 3 ? "sun" : i < 6 ? "earth" : "compare",
        data: {
          focus: i < 3 ? 0 : i < 6 ? 1 : 2,
          sunR: Number(model.parameters.sunR),
          earthR: Number(model.parameters.earthR),
          moonR: Number(model.parameters.moonR),
        },
      }));
    }
    const r = Number(model.parameters.radiusAu);
    const omega = Number(model.parameters.omega);
    const period = Number(model.parameters.periodDays);
    const n = Math.max(12, opts?.stepCount ?? 16);
    return Array.from({ length: n }, (_, i) => {
      const t = (i / (n - 1)) * period;
      const theta = omega * t;
      return {
        id: `astro-orb-${i}`,
        tSec: t,
        label: "orbit",
        data: {
          t,
          theta,
          x: r * Math.cos(theta),
          y: r * Math.sin(theta),
          r,
        },
      };
    });
  },
  buildVisualization(model, states): DomainSceneFrame[] {
    if (model.conceptId === "solar_system_scale") {
      const sunR = Number(model.parameters.sunR);
      const earthR = Number(model.parameters.earthR);
      const moonR = Number(model.parameters.moonR);
      return states.map((s, index) => {
        const focus = Number(s.data.focus);
        return {
          index,
          stateId: s.id,
          title: "Tỷ lệ kích thước (nén)",
          caption:
            focus === 0
              ? "Mặt Trời chiếm hầu hết khối lượng hệ"
              : focus === 1
                ? "Trái Đất nhỏ hơn rất nhiều — đã phóng to để nhìn"
                : "Tỷ lệ thật còn khắc nghiệt hơn hình minh họa",
          status: `Sun≅${sunR} · Earth≅${earthR} (px minh họa)`,
          simplificationNote: "Log-compressed sizes — NOT true solar-system scale.",
          primitives: [
            {
              id: "sun",
              kind: "particle" as const,
              x: 320,
              y: 900,
              text: "☉",
              style: { r: sunR, emphasis: focus === 0 },
              a11y: "Sun",
            },
            {
              id: "earth",
              kind: "particle" as const,
              x: 720,
              y: 900,
              text: "⊕",
              style: { r: earthR, emphasis: focus === 1 },
              a11y: "Earth",
            },
            {
              id: "moon",
              kind: "particle" as const,
              x: 820,
              y: 900,
              text: "☾",
              style: { r: moonR },
              a11y: "Moon-scale",
            },
            {
              id: "legend",
              kind: "legend" as const,
              x: 48,
              y: 110,
              text: "Minh họa nén — không đúng tỷ lệ thật",
            },
          ],
          equationLines: [
            "Sun ≫ Earth ≫ Moon (khối lượng/kích thước)",
            "Màn hình đã nén log",
            "Khoảng cách AU không vẽ đúng tỷ lệ",
          ],
          highlightEquationLine: Math.min(2, focus),
        };
      });
    }
    const cx = 540;
    const cy = 700;
    const scale = 220; // px per AU (illustrative)
    const r = Number(model.parameters.radiusAu) * scale;
    const orbitPts = Array.from({ length: 48 }, (_, i) => {
      const th = (i / 48) * Math.PI * 2;
      return { x: cx + r * Math.cos(th), y: cy + r * Math.sin(th) };
    });
    return states.map((s, index) => {
      const x = cx + Number(s.data.x) * scale;
      const y = cy + Number(s.data.y) * scale;
      return {
        index,
        stateId: s.id,
        title: "Quỹ đạo tròn",
        caption: `θ=${((Number(s.data.theta) * 180) / Math.PI).toFixed(0)}° · r=${model.parameters.radiusAu} AU`,
        status: `T=${model.parameters.periodDays} ngày (minh họa)`,
        simplificationNote:
          "Giả sử quỹ đạo tròn + ngôi sao cố định; tỷ lệ khoảng cách không trung thực hệ Mặt Trời.",
        primitives: [
          { id: "star", kind: "particle", x: cx, y: cy, text: "★", style: { r: 28 }, a11y: "Central mass" },
          { id: "path", kind: "orbit", x: cx, y: cy, points: orbitPts, a11y: "Circular path" },
          { id: "planet", kind: "particle", x, y, text: "P", style: { r: 14 }, a11y: "Planet" },
          {
            id: "radius",
            kind: "vector",
            x: cx,
            y: cy,
            points: [
              { x: cx, y: cy },
              { x, y },
            ],
            text: "r",
          },
          { id: "legend", kind: "legend", x: 64, y: 110, text: "2-body circular teaching model" },
        ],
        equationLines: ["x = r cos(ωt)", "y = r sin(ωt)", "ω = 2π / T"],
        highlightEquationLine: 1,
      };
    });
  },
  buildTimeline(model, frames, durationSec): DomainTimeline {
    const states = this.generateStates(model, { stepCount: frames.length });
    const dur = Math.max(8, durationSec);
    if (model.conceptId === "solar_system_scale") {
      return {
        durationSec: dur,
        states: states.map((s, i) => ({
          ...s,
          tSec: (i / Math.max(1, states.length - 1)) * dur,
        })),
        frames,
      };
    }
    const period = Number(model.parameters.periodDays) || 1;
    return {
      durationSec: dur,
      states: states.map((s) => ({
        ...s,
        tSec: (Number(s.data.t) / period) * dur,
      })),
      frames,
    };
  },
  validateScientificConsistency(model, states): DomainValidationResult {
    if (model.conceptId === "solar_system_scale") {
      const sunR = Number(model.parameters.sunR);
      const earthR = Number(model.parameters.earthR);
      const issues = [];
      if (!(sunR > earthR && earthR > Number(model.parameters.moonR))) {
        issues.push({
          severity: "error" as const,
          code: "ASTRO_SCALE_ORDER",
          message: "illustrative radii must satisfy Sun > Earth > Moon",
        });
      }
      return { ok: issues.length === 0, issues };
    }
    const r = Number(model.parameters.radiusAu);
    const omega = Number(model.parameters.omega);
    const issues = [];
    const tol = 1e-9;
    for (const s of states) {
      const t = Number(s.data.t);
      const expX = r * Math.cos(omega * t);
      const expY = r * Math.sin(omega * t);
      if (Math.abs(Number(s.data.x) - expX) > tol || Math.abs(Number(s.data.y) - expY) > tol) {
        issues.push({
          severity: "error" as const,
          code: "ASTRO_POS",
          message: `position mismatch at t=${t}`,
          stateId: s.id,
        });
      }
      if (Math.abs(Math.hypot(Number(s.data.x), Number(s.data.y)) - r) > 1e-6) {
        issues.push({
          severity: "error" as const,
          code: "ASTRO_RCONST",
          message: "radius not conserved",
          stateId: s.id,
        });
      }
    }
    return { ok: issues.length === 0, issues };
  },
};
