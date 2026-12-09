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
    "electromagnetic_induction",
    "spacetime_curvature",
    "wave_propagation",
    "electric_circuits",
  ],
  capability: "PARTIAL",
  conceptStatus: {
    projectile_motion: "IMPLEMENTED",
    newtons_laws: "PARTIAL",
    uniform_acceleration: "PARTIAL",
    energy_conservation: "PARTIAL",
    electromagnetic_induction: "IMPLEMENTED",
    spacetime_curvature: "PARTIAL",
    wave_propagation: "UNSUPPORTED",
    electric_circuits: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const t = topic.toLowerCase();
    if (/electromagnetic induction|faraday|lenz|cảm ứng điện từ|cam ung dien tu|suất điện động cảm ứng|từ thông|tu thong/i.test(t)) {
      return "electromagnetic_induction";
    }
    if (/spacetime|space-time|không-thời gian|khong-thoi gian|einstein|curvature|độ cong|do cong|general relativity|tương đối rộng/i.test(t)) {
      return "spacetime_curvature";
    }
    if (/projectile|nem xien|ném xiên|dan dao|đạn đạo|chuyen dong nem/i.test(t)) {
      return "projectile_motion";
    }
    if (
      !/photosynthesis|chloroplast|calvin|thylakoid|quang hợp|quang hop|chemical energy|hóa năng/i.test(t) &&
      /energy|bao toan|bảo toàn|co nang|cơ năng|co hoc nang|cơ học năng/i.test(t)
    ) {
      return "energy_conservation";
    }
    if (/newton|dinh luat newton|định luật newton|luc va gia toc|lực và gia tốc/i.test(t)) {
      return "newtons_laws";
    }
    if (/uniform.?accel|gia toc deu|gia tốc đều|chuyen dong thang bien doi deu/i.test(t)) {
      return "uniform_acceleration";
    }
    if (/wave|song|sóng/i.test(t)) return "wave_propagation";
    return null;
  },
  validateInput(input: Record<string, unknown>): DomainValidationResult {
    const concept = this.detectConcept(String(input.topic || "")) || "projectile_motion";
    if (concept === "newtons_laws" || concept === "energy_conservation" || concept === "spacetime_curvature" || concept === "electromagnetic_induction") {
      return { ok: true, issues: [] };
    }
    const v0 = Number(input.v0 ?? DEFAULT_PROJECTILE.v0);
    const g = Number(input.g ?? DEFAULT_PROJECTILE.g);
    const issues = [];
    if (!(v0 > 0)) issues.push({ severity: "error" as const, code: "PHYS_V0", message: "v0 must be > 0" });
    if (!(g > 0)) issues.push({ severity: "error" as const, code: "PHYS_G", message: "g must be > 0" });
    return { ok: issues.length === 0, issues };
  },
  buildModel(input: Record<string, unknown>): DomainModel {
    const conceptId = this.detectConcept(String(input.topic || "")) || "projectile_motion";
    if (conceptId === "electromagnetic_induction") {
      const turnsN = Number(input.turnsN ?? 10);
      const phiMax = Number(input.phiMax ?? 0.5);
      const omega = Number(input.omega ?? Math.PI);
      return {
        domainId: "physics",
        conceptId: "electromagnetic_induction",
        title: "Cảm ứng điện từ — Định luật Faraday & Lenz",
        assumptions: [
          "Định luật Faraday: ε = -N · dΦ_B / dt với từ thông biến thiên điều hòa Φ_B(t) = Φ_max · cos(ωt)",
          "Bỏ qua điện cảm tự cảm và điện trở nội của cuộn dây trong mô hình cơ bản",
          "Dấu trừ thể hiện Định luật Lenz: dòng điện cảm ứng chống lại nguyên nhân sinh ra nó",
        ],
        units: { Phi: "Wb", emf: "V", N: "turns", omega: "rad/s" },
        parameters: { turnsN, phiMax, omega, emfMax: turnsN * phiMax * omega },
      };
    }
    if (conceptId === "spacetime_curvature") {
      const massScale = Number(input.massScale ?? 1.0);
      const rs = Number(input.rs ?? 1.2);
      const depthK = Number(input.depthK ?? 4.2);
      return {
        domainId: "physics",
        conceptId: "spacetime_curvature",
        title: "Độ cong không-thời gian Einstein (minh họa nhúng 2D)",
        assumptions: [
          "Phép tương tự nhúng lưới 2D trong 3D (dạng Flamm z(r) = -k / sqrt(r^2 + r_s^2)) chỉ minh họa trực quan độ cong không gian",
          "KHÔNG phải nghiệm đầy đủ của phương trình trường Einstein G_μν = (8πG/c^4) T_μν trên không-thời gian 4D Lorentz",
          "Đường đi vật thử uốn cong theo độ cong hình học thay vì lực kéo tức thời kiểu Newton",
        ],
        units: { r: "r_s", z: "embedding_units", deflectionDeg: "deg" },
        parameters: { massScale, rs, depthK, maxDeflectionDeg: 28 },
      };
    }
    if (conceptId === "newtons_laws") {
      const mass = Number(input.mass ?? 2);
      const force = Number(input.force ?? 10);
      const accel = force / mass;
      return {
        domainId: "physics",
        conceptId: "newtons_laws",
        title: "Định luật II Newton: F = m a",
        assumptions: ["Một lực không đổi trên khối lượng điểm", "Không ma sát", "a = F/m"],
        units: { F: "N", m: "kg", a: "m/s^2" },
        parameters: { mass, force, accel },
      };
    }
    if (conceptId === "energy_conservation") {
      const m = Number(input.mass ?? 1);
      const g = Number(input.g ?? 9.81);
      const h0 = Number(input.h0 ?? 5);
      return {
        domainId: "physics",
        conceptId: "energy_conservation",
        title: "Bảo toàn cơ năng (rơi tự do lý tưởng)",
        assumptions: ["Không ma sát / không trở lực", "E = mgh + ½mv² không đổi", "Bề mặt phẳng tham chiếu h=0"],
        units: { E: "J", h: "m", v: "m/s" },
        parameters: { mass: m, g, h0, E: m * g * h0 },
      };
    }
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
    if (model.conceptId === "electromagnetic_induction") {
      const turnsN = Number(model.parameters.turnsN ?? 10);
      const phiMax = Number(model.parameters.phiMax ?? 0.5);
      const omega = Number(model.parameters.omega ?? Math.PI);
      const n = Math.max(10, opts?.stepCount ?? 12);
      return Array.from({ length: n }, (_, i) => {
        const t = (i / Math.max(1, n - 1)) * 2.0;
        const phi = phiMax * Math.cos(omega * t);
        const dPhiDt = -phiMax * omega * Math.sin(omega * t);
        const emf = -turnsN * dPhiDt;
        return {
          id: `phys-em-${i}`,
          tSec: t,
          label: `t=${t.toFixed(2)}s`,
          data: { t, phi, dPhiDt, emf, turnsN },
        };
      });
    }
    if (model.conceptId === "spacetime_curvature") {
      const rs = Number(model.parameters.rs ?? 1.2);
      const depthK = Number(model.parameters.depthK ?? 4.2);
      const n = Math.max(10, opts?.stepCount ?? 16);
      return Array.from({ length: n }, (_, i) => {
        const u = i / Math.max(1, n - 1);
        const massFactor = Math.min(1, u < 0.25 ? u / 0.25 : 1);
        const x = -6 + u * 12;
        const b = 2.4;
        const r = Math.hypot(x, b);
        const z = -(depthK * massFactor) / Math.sqrt(r * r + rs * rs);
        const deflectionRad = massFactor * (1.25 / Math.max(1.2, r)) * 0.42;
        return {
          id: `phys-st-${i}`,
          tSec: i,
          label: u < 0.25 ? "flat_space" : u < 0.6 ? "mass_warps" : "geodesic_path",
          data: { u, massFactor, x, b, r, z, deflectionRad, rs, depthK },
        };
      });
    }
    if (model.conceptId === "newtons_laws") {
      const mass = Number(model.parameters.mass);
      const force = Number(model.parameters.force);
      const accel = Number(model.parameters.accel);
      const n = Math.max(8, opts?.stepCount ?? 12);
      return Array.from({ length: n }, (_, i) => {
        const t = i / Math.max(1, n - 1);
        const v = accel * t * 2;
        return {
          id: `phys-n-${i}`,
          tSec: i,
          label: i < 3 ? "force" : i < 6 ? "mass" : "accel",
          data: { mass, force, accel, v, phase: i < 3 ? 0 : i < 6 ? 1 : 2 },
        };
      });
    }
    if (model.conceptId === "energy_conservation") {
      const m = Number(model.parameters.mass);
      const g = Number(model.parameters.g);
      const h0 = Number(model.parameters.h0);
      const E = Number(model.parameters.E);
      const n = Math.max(8, opts?.stepCount ?? 12);
      return Array.from({ length: n }, (_, i) => {
        const u = i / Math.max(1, n - 1);
        const h = h0 * (1 - u);
        const pe = m * g * h;
        const ke = Math.max(0, E - pe);
        const v = Math.sqrt((2 * ke) / m);
        return {
          id: `phys-e-${i}`,
          tSec: i,
          label: u < 0.3 ? "high" : u < 0.7 ? "fall" : "low",
          data: { h, pe, ke, E, v, mass: m, g },
        };
      });
    }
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
    if (model.conceptId === "electromagnetic_induction") {
      const phiMax = Math.max(0.05, Number(model.parameters.phiMax ?? 0.5));
      const emfMax = Math.max(0.1, Number(model.parameters.emfMax ?? 15.7));
      const turnsN = Number(model.parameters.turnsN ?? 10);
      const fluxCurve = states.map((st, idx) => {
        const u = idx / Math.max(1, states.length - 1);
        const phiVal = Number(st.data.phi);
        return {
          x: Math.round(140 + u * 800),
          y: Math.round(760 - (phiVal / phiMax) * 140),
        };
      });
      const emfCurve = states.map((st, idx) => {
        const u = idx / Math.max(1, states.length - 1);
        const emfVal = Number(st.data.emf);
        return {
          x: Math.round(140 + u * 800),
          y: Math.round(1180 - (emfVal / emfMax) * 140),
        };
      });
      return states.map((s, index) => {
        const t = Number(s.data.t);
        const phi = Number(s.data.phi);
        const dPhiDt = Number(s.data.dPhiDt);
        const emf = Number(s.data.emf);
        const u = index / Math.max(1, states.length - 1);
        const curX = Math.round(140 + u * 800);
        const fluxY = Math.round(760 - (phi / phiMax) * 140);
        const emfY = Math.round(1180 - (emf / emfMax) * 140);
        const lenzDir = emf >= 0 ? "CCW (opposes decreasing flux)" : "CW (opposes increasing flux)";
        const arrowDx = Math.max(-180, Math.min(180, Math.round((emf / emfMax) * 160)));
        return {
          index,
          stateId: s.id,
          title: "Electromagnetic Induction — Faraday & Lenz Law",
          caption: `t=${t.toFixed(2)}s · Φ_B=${phi.toFixed(3)} Wb · dΦ/dt=${dPhiDt.toFixed(2)} Wb/s · ε=${emf.toFixed(2)} V`,
          status: `N=${turnsN} · Lenz: ${lenzDir}`,
          simplificationNote:
            "Idealized coil model: neglects self-inductance, internal resistance, and spatial field fringe effects; schematic proportions.",
          primitives: [
            { id: "coil", kind: "panel" as const, x: 340, y: 300, w: 400, h: 170, text: `Coil N=${turnsN} turns` },
            {
              id: "flux_wave",
              kind: "curve" as const,
              x: 140,
              y: 760,
              points: fluxCurve,
              text: "Φ_B(t)",
              a11y: "Magnetic flux curve",
            },
            {
              id: "flux_dot",
              kind: "particle" as const,
              x: curX,
              y: fluxY,
              style: { r: 10 },
              text: "Φ",
            },
            {
              id: "emf_wave",
              kind: "curve" as const,
              x: 140,
              y: 1180,
              points: emfCurve,
              text: "ε(t)",
              a11y: "Induced EMF curve",
            },
            {
              id: "emf_dot",
              kind: "particle" as const,
              x: curX,
              y: emfY,
              style: { r: 10 },
              text: "ε",
            },
            {
              id: "lenz_vec",
              kind: "vector" as const,
              x: 540,
              y: 490,
              points: [
                { x: 540, y: 490 },
                { x: 540 + arrowDx, y: 490 },
              ],
              text: `I_ind (${emf >= 0 ? "+" : "-"})`,
              a11y: "Lenz induced current direction",
            },
            {
              id: "legend",
              kind: "legend" as const,
              x: 64,
              y: 110,
              text: `Faraday: ε = -N·dΦ_B/dt · Φ_max=${phiMax} Wb`,
            },
          ],
          equationLines: [
            "Φ_B(t) = Φ_max · cos(ωt)",
            "ε(t) = -N · dΦ_B / dt = N·Φ_max·ω·sin(ωt)",
            `Lenz sign: ${lenzDir}`,
          ],
          highlightEquationLine: Math.abs(emf) > emfMax * 0.5 ? 2 : 1,
        };
      });
    }
    if (model.conceptId === "spacetime_curvature") {
      return states.map((s, index) => {
        const massFactor = Number(s.data.massFactor);
        const r = Number(s.data.r);
        const z = Number(s.data.z);
        return {
          index,
          stateId: s.id,
          title: "Độ cong không-thời gian",
          caption: `Khối lượng M=${(massFactor * 100).toFixed(0)}% · r=${r.toFixed(1)} · độ sâu nhúng z=${z.toFixed(2)}`,
          status: massFactor < 0.2 ? "Không gian phẳng" : "Khối lượng làm cong lưới",
          simplificationNote: "Lưu ý: Lưới 2D nhúng là phép tương tự hình học, không phải toàn bộ không-thời gian 4D Lorentz.",
          primitives: [
            { id: "mass", kind: "particle" as const, x: 540, y: 920, style: { r: 44 }, text: "M" },
            { id: "legend", kind: "legend" as const, x: 64, y: 110, text: "Thuyết tương đối rộng (minh họa nhúng 2D)" },
          ],
          equationLines: [
            "G_μν = (8πG / c⁴) T_μν",
            "Vật chất bảo không-thời gian cách cong",
            "Không-thời gian bảo vật chất cách đi (trắc địa)",
          ],
          highlightEquationLine: massFactor < 0.5 ? 1 : 2,
        };
      });
    }
    if (model.conceptId === "newtons_laws") {
      return states.map((s, index) => {
        const force = Number(s.data.force);
        const mass = Number(s.data.mass);
        const accel = Number(s.data.accel);
        const phase = Number(s.data.phase);
        return {
          index,
          stateId: s.id,
          title: "F = m a",
          caption:
            phase === 0 ? `Lực F = ${force} N` : phase === 1 ? `Khối lượng m = ${mass} kg` : `Gia tốc a = F/m = ${accel.toFixed(2)} m/s²`,
          status: `a=${accel.toFixed(2)}`,
          simplificationNote: "Định luật II lý tưởng — một lực, không ma sát.",
          primitives: [
            {
              id: "block",
              kind: "panel" as const,
              x: 400,
              y: 900,
              w: 280,
              h: 160,
              text: `m=${mass}`,
            },
            {
              id: "force",
              kind: "vector" as const,
              x: 400,
              y: 980,
              points: [
                { x: 400, y: 980 },
                { x: 400 + 40 * force, y: 980 },
              ],
              text: "F",
              a11y: "Force arrow",
            },
            {
              id: "legend",
              kind: "legend" as const,
              x: 64,
              y: 120,
              text: `F=${force} · m=${mass} · a=${accel.toFixed(2)}`,
            },
          ],
          equationLines: ["F = m a", `a = F/m = ${accel.toFixed(2)}`, "ΣF = 0 ⇒ a = 0"],
          highlightEquationLine: phase >= 2 ? 1 : 0,
        };
      });
    }
    if (model.conceptId === "energy_conservation") {
      return states.map((s, index) => {
        const h = Number(s.data.h);
        const pe = Number(s.data.pe);
        const ke = Number(s.data.ke);
        const E = Number(s.data.E);
        const y = 1400 - h * 120;
        return {
          index,
          stateId: s.id,
          title: "PE + KE = E",
          caption: `h=${h.toFixed(2)} m · PE=${pe.toFixed(1)} · KE=${ke.toFixed(1)}`,
          status: `E=${E.toFixed(1)} J`,
          simplificationNote: "Rơi tự do không ma sát; E không đổi.",
          primitives: [
            {
              id: "ground",
              kind: "vector" as const,
              x: 200,
              y: 1400,
              points: [
                { x: 200, y: 1400 },
                { x: 880, y: 1400 },
              ],
            },
            {
              id: "mass",
              kind: "particle" as const,
              x: 540,
              y,
              style: { r: 28 },
              text: "m",
            },
            {
              id: "legend",
              kind: "legend" as const,
              x: 64,
              y: 120,
              text: `PE ${pe.toFixed(0)} + KE ${ke.toFixed(0)} = ${E.toFixed(0)}`,
            },
          ],
          equationLines: [
            "E = mgh + ½mv²",
            `PE = ${pe.toFixed(1)} J`,
            `KE = ${ke.toFixed(1)} J`,
            `|ΔE| ≈ 0 (lý tưởng)`,
          ],
          highlightEquationLine: 0,
        };
      });
    }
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
    const maxRawT =
      model.conceptId === "electromagnetic_induction"
        ? 2.0
        : Number(model.parameters.flightTime) || Math.max(1, states.length - 1);
    return {
      durationSec: dur,
      states: states.map((s, idx) => {
        const rawT = Number.isFinite(Number(s.data.t)) ? Number(s.data.t) : idx;
        return {
          ...s,
          tSec: (rawT / maxRawT) * dur,
        };
      }),
      frames,
    };
  },
  validateScientificConsistency(model, states): DomainValidationResult {
    if (model.conceptId === "spacetime_curvature") {
      const rs = Number(model.parameters.rs ?? 1.2);
      const depthK = Number(model.parameters.depthK ?? 4.2);
      const issues = [];
      for (const s of states) {
        const mf = Number(s.data.massFactor);
        const r = Number(s.data.r);
        const z = Number(s.data.z);
        const expZ = -(depthK * mf) / Math.sqrt(r * r + rs * rs);
        if (!Number.isFinite(z) || Math.abs(z - expZ) > 1e-5) {
          issues.push({ severity: "error" as const, code: "PHYS_ST_Z", message: `embedding z mismatch at ${s.id}`, stateId: s.id });
        }
        if (mf > 0 && z >= 0) {
          issues.push({ severity: "error" as const, code: "PHYS_ST_SIGN", message: `gravity well must depress z<0`, stateId: s.id });
        }
      }
      return { ok: issues.length === 0, issues };
    }
    if (model.conceptId === "newtons_laws") {
      const mass = Number(model.parameters.mass);
      const force = Number(model.parameters.force);
      const accel = Number(model.parameters.accel);
      const issues = [];
      if (Math.abs(accel - force / mass) > 1e-9) {
        issues.push({ severity: "error" as const, code: "PHYS_NEWTON", message: "a ≠ F/m" });
      }
      return { ok: issues.length === 0, issues };
    }
    if (model.conceptId === "electromagnetic_induction") {
      const issues = [];
      const N = Number(model.parameters.turnsN ?? 10);
      for (const s of states) {
        const expected = -N * Number(s.data.dPhiDt);
        if (Math.abs(Number(s.data.emf) - expected) > 1e-4) {
          issues.push({
            severity: "error" as const,
            code: "PHYS_FARADAY",
            message: `Faraday EMF mismatch emf=${s.data.emf} != -N*dPhi/dt=${expected}`,
            stateId: s.id,
          });
        }
      }
      return { ok: issues.length === 0, issues };
    }
    if (model.conceptId === "energy_conservation") {
      const issues = [];
      const E = Number(model.parameters.E);
      for (const s of states) {
        const sum = Number(s.data.pe) + Number(s.data.ke);
        if (Math.abs(sum - E) > 1e-6) {
          issues.push({
            severity: "error" as const,
            code: "PHYS_ENERGY",
            message: `PE+KE=${sum} ≠ E=${E}`,
            stateId: s.id,
          });
        }
      }
      return { ok: issues.length === 0, issues };
    }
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
