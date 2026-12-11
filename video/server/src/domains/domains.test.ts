import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectDomain,
  domainCapabilityMatrix,
  getDomainPlugin,
  listDomainPlugins,
  runDomainPipeline,
} from "./registry.js";
import { mathHelpers } from "./plugins/mathematics.js";
import { physicsHelpers } from "./plugins/physics.js";
import { forwardPass } from "./plugins/computerScience.js";
import { WATER_BOND_ANGLE_DEG } from "./plugins/chemistry.js";
import { defaultMathPlane, sampleFunction, toScreen } from "./primitives/coords.js";
import { domainFrameToLavfi } from "./render/domainLavfi.js";

describe("M4.2 domain registry", () => {
  it("registers all ten domains with honest capabilities", () => {
    const all = listDomainPlugins();
    assert.equal(all.length, 10);
    const matrix = domainCapabilityMatrix();
    assert.ok(matrix.every((m) => ["IMPLEMENTED", "PARTIAL", "EXPERIMENTAL", "UNSUPPORTED"].includes(m.capability)));
    const unsup = matrix.filter((m) => m.capability === "UNSUPPORTED").map((m) => m.domainId);
    assert.deepEqual(unsup.sort(), ["economics", "engineering", "geography"]);
    assert.equal(getDomainPlugin("mathematics")?.capability, "PARTIAL");
    assert.equal(getDomainPlugin("algorithms")?.capability, "IMPLEMENTED");
  });

  it("does not mark geography/economics IMPLEMENTED", () => {
    for (const id of ["geography", "economics", "engineering"] as const) {
      assert.equal(getDomainPlugin(id)?.capability, "UNSUPPORTED");
      assert.equal(getDomainPlugin(id)?.detectConcept("anything"), null);
    }
  });

  it("detects math / physics / bio / chem / astro / cs topics", () => {
    assert.equal(detectDomain("Hàm bậc hai y=x^2-2x-3").domainId, "mathematics");
    assert.equal(detectDomain("Chuyển động ném xiên").domainId, "physics");
    assert.equal(detectDomain("Nhân bản DNA").domainId, "biology");
    assert.equal(detectDomain("Phân tử H2O").domainId, "chemistry");
    assert.equal(detectDomain("Quỹ đạo Trái Đất").domainId, "astronomy");
    assert.equal(detectDomain("Neural network forward pass").domainId, "computer_science");
  });
});

describe("M4.2 mathematics model", () => {
  it("quadratic y and derivative match closed form", () => {
    const { a, b, c } = mathHelpers.DEFAULT_QUADRATIC;
    const plugin = getDomainPlugin("mathematics")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model, { stepCount: 12 });
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true);
    const v = mathHelpers.vertex(a, b, c);
    assert.equal(v.x, 1);
    assert.equal(v.y, -4);
    const r = mathHelpers.roots(a, b, c);
    assert.deepEqual(r, [-1, 3]);
  });

  it("pipeline produces timeline frames for quadratic", () => {
    const r = runDomainPipeline("Giải thích hàm bậc hai parabola", {}, { durationSec: 55, stepCount: 12 });
    assert.equal(r.ok, true);
    assert.ok(r.timeline && r.timeline.frames.length >= 8);
    assert.ok(r.frames!.some((f) => f.primitives.some((p) => p.kind === "curve")));
  });

  it("detects VN curriculum math topics without stealing astronomy scale", () => {
    assert.equal(detectDomain("Phân số và số thập phân trên đường thẳng số").conceptId, "fractions_decimals");
    assert.equal(detectDomain("Hàm số bậc nhất y = ax + b").conceptId, "linear_function");
    assert.equal(detectDomain("Số phức và mặt phẳng phức").conceptId, "complex_numbers");
    assert.equal(detectDomain("Tỷ lệ kích thước hệ Mặt Trời").domainId, "astronomy");
    const frac = runDomainPipeline("Phân số và số thập phân trên đường thẳng số", {}, { durationSec: 22, stepCount: 10 });
    assert.equal(frac.ok, true);
    assert.equal(frac.hit?.conceptId, "fractions_decimals");
    assert.ok(frac.frames!.some((f) => f.primitives.some((p) => p.kind === "point" || p.kind === "vector")));
    const py = runDomainPipeline("Định lý Pythagore trong tam giác vuông", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(py.ok, true);
    assert.equal(py.hit?.conceptId, "pythagoras");
    assert.ok(py.frames!.some((f) => /a² \+ b²/i.test((f.equationLines || []).join(" "))));
    const pct = runDomainPipeline("Tỉ lệ và phần trăm", {}, { durationSec: 20, stepCount: 8 });
    assert.equal(pct.ok, true);
    assert.equal(pct.hit?.conceptId, "percent_ratio");
    const lin = runDomainPipeline("Phương trình bậc nhất một ẩn", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(lin.ok, true);
    assert.equal(lin.hit?.conceptId, "linear_equation");
    assert.ok(lin.frames!.some((f) => /2x \+ 1 = 5|x = 2/i.test((f.equationLines || []).join(" "))));
    assert.ok(lin.frames!.some((f) => f.primitives.some((p) => p.kind === "point" || p.kind === "vector")));
    const ineq = runDomainPipeline("Bất phương trình bậc nhất một ẩn", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(ineq.ok, true);
    assert.equal(ineq.hit?.conceptId, "linear_inequality");
    assert.ok(ineq.frames!.some((f) => /x > 2|2x − 1 > 3/i.test((f.equationLines || []).join(" "))));
    const sys = runDomainPipeline("Hệ phương trình bậc nhất hai ẩn", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(sys.ok, true);
    assert.equal(sys.hit?.conceptId, "linear_system");
    assert.ok(sys.frames!.some((f) => /\(3,\s*2\)|x = 3/i.test((f.equationLines || []).join(" ") + f.caption)));
    const roots = runDomainPipeline("Căn bậc hai và căn bậc ba", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(roots.ok, true);
    assert.equal(roots.hit?.conceptId, "roots_radicals");
    assert.ok(roots.frames!.some((f) => /√9 = 3|∛8 = 2/i.test((f.equationLines || []).join(" "))));
    const exp = runDomainPipeline("Lũy thừa với số mũ tự nhiên", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(exp.ok, true);
    assert.equal(exp.hit?.conceptId, "exponents");
    assert.ok(exp.frames!.some((f) => /2\^|2¹|aⁿ/i.test((f.equationLines || []).join(" ") + f.caption)));
    const circ = runDomainPipeline("Đường tròn — bán kính và dây cung", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(circ.ok, true);
    assert.equal(circ.hit?.conceptId, "circle_basics");
    assert.ok(circ.frames!.some((f) => f.primitives.some((p) => p.kind === "orbit")));
    assert.ok(circ.frames!.some((f) => /dây cung|bán kính|r²/i.test((f.equationLines || []).join(" ") + f.caption)));
    const ang = runDomainPipeline("Góc và tam giác cơ bản", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(ang.ok, true);
    assert.equal(ang.hit?.conceptId, "angles_triangles");
    assert.ok(ang.frames!.some((f) => /180|50.*60.*70/i.test((f.equationLines || []).join(" "))));
    const rel = runDomainPipeline("Quan hệ trong tam giác — tổng các góc", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(rel.ok, true);
    assert.equal(rel.hit?.conceptId, "triangle_relations");
    assert.ok(rel.frames!.some((f) => /a \+ b > c|3 \+ 4 > 5|ngoài/i.test((f.equationLines || []).join(" ") + f.caption)));
    const poly = runDomainPipeline("Đa thức một biến — cộng trừ nhân", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(poly.ok, true);
    assert.equal(poly.hit?.conceptId, "polynomials");
    assert.ok(poly.frames!.some((f) => /x² \+ 5x \+ 6|\(x\+2\)\(x\+3\)/i.test((f.equationLines || []).join(" "))));
    const par = runDomainPipeline("Đường thẳng song song và góc đồng vị", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(par.ok, true);
    assert.equal(par.hit?.conceptId, "parallel_lines");
    assert.ok(par.frames!.some((f) => /đồng vị|∥/i.test((f.equationLines || []).join(" ") + f.caption)));
    const rat = runDomainPipeline("Số hữu tỉ trên đường thẳng số", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(rat.ok, true);
    assert.equal(rat.hit?.conceptId, "rational_numbers");
    assert.ok(rat.frames!.some((f) => /−3\/2|5\/4|ℚ/i.test((f.equationLines || []).join(" ") + f.caption)));
    const expr = runDomainPipeline("Biểu thức số và thứ tự thực hiện phép tính", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(expr.ok, true);
    assert.equal(expr.hit?.conceptId, "number_expressions");
    assert.ok(expr.frames!.some((f) => /2 \+ 3 × 4|= 14/i.test((f.equationLines || []).join(" "))));
    const nat = runDomainPipeline("Số tự nhiên và phép tính cơ bản", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(nat.ok, true);
    assert.equal(nat.hit?.conceptId, "natural_numbers");
    assert.ok(nat.frames!.some((f) => /3 \+ 2 = 5|ℕ/i.test((f.equationLines || []).join(" "))));
    const data = runDomainPipeline("Thu thập và biểu diễn dữ liệu thống kê", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(data.ok, true);
    assert.equal(data.hit?.conceptId, "data_representation");
    assert.ok(data.frames!.some((f) => /3 \+ 5 \+ 2 = 10|tần số/i.test((f.equationLines || []).join(" ") + f.caption)));
    const seq = runDomainPipeline("Cấp số cộng và cấp số nhân", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(seq.ok, true);
    assert.equal(seq.hit?.conceptId, "sequences");
    assert.ok(seq.frames!.some((f) => /d = |q = |uₙ/i.test((f.equationLines || []).join(" "))));
    const rtt = runDomainPipeline("Hệ thức lượng trong tam giác vuông", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(rtt.ok, true);
    assert.equal(rtt.hit?.conceptId, "right_triangle_trig");
    assert.ok(rtt.frames!.some((f) => /sin A = 3\/5|cos A = 4\/5/i.test((f.equationLines || []).join(" "))));
    const stats = runDomainPipeline("Thống kê mô tả — số trung bình và phương sai", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(stats.ok, true);
    assert.equal(stats.hit?.conceptId, "descriptive_stats");
    assert.ok(stats.frames!.some((f) => /x̄ = .*4|8\/3/i.test((f.equationLines || []).join(" "))));
    const vec = runDomainPipeline("Vectơ trong mặt phẳng", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(vec.ok, true);
    assert.equal(vec.hit?.conceptId, "plane_vectors");
    assert.ok(vec.frames!.some((f) => /u \+ v = \(4, 3\)/i.test((f.equationLines || []).join(" "))));
    const cpx = runDomainPipeline("Số phức và mặt phẳng phức", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(cpx.ok, true);
    assert.equal(cpx.hit?.conceptId, "complex_numbers");
    assert.ok(cpx.frames!.some((f) => /\|z\| = 5|3 \+ 4i/i.test((f.equationLines || []).join(" "))));
    const sets = runDomainPipeline("Mệnh đề logic và tập hợp", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(sets.ok, true);
    assert.equal(sets.hit?.conceptId, "logic_sets");
    assert.ok(sets.frames!.some((f) => /A ∩ B = \{2, 3\}|A ∪ B/i.test((f.equationLines || []).join(" "))));
    const lim = runDomainPipeline("Giới hạn dãy số và hàm số", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(lim.ok, true);
    assert.equal(lim.hit?.conceptId, "limits");
    assert.ok(lim.frames!.some((f) => /lim\(x→2\) f\(x\) = 4|0\/0/i.test((f.equationLines || []).join(" "))));
    const trig = runDomainPipeline("Hàm số lượng giác và đồ thị", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(trig.ok, true);
    assert.equal(trig.hit?.conceptId, "trig_functions");
    assert.ok(trig.frames!.some((f) => f.primitives.some((p) => p.kind === "curve")));
    assert.ok(trig.frames!.some((f) => /sin\(x\)|2π/i.test((f.equationLines || []).join(" "))));
    const prob = runDomainPipeline("Tổ hợp chỉnh hợp và xác suất", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(prob.ok, true);
    assert.equal(prob.hit?.conceptId, "combinatorics_probability");
    assert.ok(prob.frames!.some((f) => /P\(A\) = 3 \/ 6|n\(Ω\) = 6/i.test((f.equationLines || []).join(" "))));
    const cprob = runDomainPipeline("Xác suất có điều kiện", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(cprob.ok, true);
    assert.equal(cprob.hit?.conceptId, "conditional_probability");
    assert.ok(cprob.frames!.some((f) => /P\(A\|B\) = .*2\/3/i.test((f.equationLines || []).join(" "))));
    const qineq = runDomainPipeline("Bất phương trình bậc hai", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(qineq.ok, true);
    assert.equal(qineq.hit?.conceptId, "quadratic_inequality");
    assert.ok(qineq.frames!.some((f) => /\(−2, 2\)|x² − 4 < 0/i.test((f.equationLines || []).join(" "))));
    const tbas = runDomainPipeline("Lượng giác cơ bản trong tam giác", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(tbas.ok, true);
    assert.equal(tbas.hit?.conceptId, "trigonometry_basics");
    assert.ok(tbas.frames!.some((f) => /sin²θ \+ cos²θ = 1/i.test((f.equationLines || []).join(" "))));
    const vol = runDomainPipeline("Thể tích hình hộp chữ nhật và hình trụ", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(vol.ok, true);
    assert.equal(vol.hit?.conceptId, "solid_volume_basic");
    assert.ok(vol.frames!.some((f) => /V = 20π|4 × 3 × 2 = 24/i.test((f.equationLines || []).join(" "))));
    const teq = runDomainPipeline("Phương trình lượng giác cơ bản", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(teq.ok, true);
    assert.equal(teq.hit?.conceptId, "trig_equations");
    assert.ok(teq.frames!.some((f) => /π\/6 \+ k2π|5π\/6/i.test((f.equationLines || []).join(" "))));
    const iapp = runDomainPipeline("Ứng dụng tích phân — diện tích và thể tích", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(iapp.ok, true);
    assert.equal(iapp.hit?.conceptId, "integral_applications");
    assert.ok(iapp.frames!.some((f) => /8\/3|∫₀²/i.test((f.equationLines || []).join(" "))));
    const spc = runDomainPipeline("Phương pháp tọa độ trong không gian", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(spc.ok, true);
    assert.equal(spc.hit?.conceptId, "space_coordinates");
    assert.ok(spc.frames!.some((f) => /√14|M\(2, 3, 1\)/i.test((f.equationLines || []).join(" "))));
    const polyV = runDomainPipeline("Khối đa diện và thể tích khối tròn xoay", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(polyV.ok, true);
    assert.equal(polyV.hit?.conceptId, "polyhedra_volume");
    assert.ok(polyV.frames!.some((f) => /V_chóp = 20|V = 12π/i.test((f.equationLines || []).join(" "))));
    const spPar = runDomainPipeline("Quan hệ song song trong không gian", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(spPar.ok, true);
    assert.equal(spPar.hit?.conceptId, "space_parallel");
    assert.ok(spPar.frames!.some((f) => /\(P\) ∥ \(Q\)|d ∥ \(P\)/i.test((f.equationLines || []).join(" "))));
    const dint = runDomainPipeline("Tích phân xác định trên hàm bậc hai", {}, { durationSec: 22, stepCount: 9 });
    assert.equal(dint.ok, true);
    assert.equal(dint.hit?.conceptId, "definite_integral");
    assert.ok(dint.frames!.some((f) => /27\/3 − 0 = 9|Newton–Leibniz/i.test((f.equationLines || []).join(" "))));
  });
});

describe("M4.2 physics projectile", () => {
  it("Newton F=ma and energy PE+KE boards are not projectile reuse", () => {
    const n = runDomainPipeline("Định luật Newton — lực và gia tốc", {}, { durationSec: 20, stepCount: 10 });
    assert.equal(n.ok, true);
    assert.equal(n.hit?.conceptId, "newtons_laws");
    assert.match(String(n.model?.title || ""), /Newton|F = m a/i);
    const e = runDomainPipeline("Bảo toàn cơ năng", {}, { durationSec: 20, stepCount: 10 });
    assert.equal(e.ok, true);
    assert.equal(e.hit?.conceptId, "energy_conservation");
    assert.ok(e.frames!.some((f) => /PE|KE/i.test((f.equationLines || []).join(" "))));
  });

  it("validates x,y,v,a against vacuum equations", () => {
    const plugin = getDomainPlugin("physics")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model, { stepCount: 16 });
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true, JSON.stringify(science.issues));
    const T = physicsHelpers.flightTime(
      physicsHelpers.DEFAULT_PROJECTILE.v0,
      physicsHelpers.DEFAULT_PROJECTILE.angleDeg,
      physicsHelpers.DEFAULT_PROJECTILE.g
    );
    assert.ok(T > 2 && T < 4);
    const apex = physicsHelpers.projectileAt(
      physicsHelpers.DEFAULT_PROJECTILE.v0,
      physicsHelpers.DEFAULT_PROJECTILE.angleDeg,
      physicsHelpers.DEFAULT_PROJECTILE.g,
      T / 2
    );
    assert.ok(Math.abs(apex.vy) < 1e-6);
  });
});

describe("M4.2 biology / chemistry", () => {
  it("cell structure and solar scale boards are not DNA/orbit reuse", () => {
    const cell = runDomainPipeline("Cấu trúc tế bào cơ bản", {}, { durationSec: 20, stepCount: 8 });
    assert.equal(cell.ok, true);
    assert.equal(cell.hit?.conceptId, "cell_structure");
    assert.match(String(cell.model?.title || ""), /tế bào|cell/i);
    const scale = runDomainPipeline("Tỷ lệ kích thước hệ Mặt Trời", {}, { durationSec: 20, stepCount: 8 });
    assert.equal(scale.ok, true);
    assert.equal(scale.hit?.conceptId, "solar_system_scale");
    assert.ok(scale.frames!.some((f) => /nén|Sun|Earth|minh họa/i.test((f.equationLines || []).join(" ") + f.caption)));
  });

  it("DNA stages end with two daughters and valid separation", () => {
    const plugin = getDomainPlugin("biology")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model);
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true);
    assert.equal(Number(states[states.length - 1]!.data.daughterCount), 2);
  });

  it("Bohr atom and chemical bond boards are not H2O reuse", () => {
    const atom = runDomainPipeline("Cấu trúc nguyên tử Bohr", {}, { durationSec: 20, stepCount: 8 });
    assert.equal(atom.ok, true);
    assert.equal(atom.hit?.conceptId, "atomic_structure");
    assert.match(String(atom.model?.title || ""), /Bohr/i);
    const bond = runDomainPipeline("Liên kết hóa học trong phân tử", {}, { durationSec: 20, stepCount: 8 });
    assert.equal(bond.ok, true);
    assert.equal(bond.hit?.conceptId, "chemical_bond");
    assert.doesNotMatch(String(bond.model?.title || ""), /H₂O|H2O|VSEPR/i);
  });

  it("H2O final angle reaches VSEPR target", () => {
    const plugin = getDomainPlugin("chemistry")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model, { stepCount: 10 });
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true);
    assert.equal(WATER_BOND_ANGLE_DEG, 104.5);
  });
});

describe("M4.2 astronomy / computer science", () => {
  it("circular orbit conserves radius", () => {
    const plugin = getDomainPlugin("astronomy")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model, { stepCount: 16 });
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true, JSON.stringify(science.issues));
  });

  it("REGRESSION job-free-1796782337400: memory hierarchy board is not neural", () => {
    const r = runDomainPipeline("Bộ nhớ máy tính: cache và RAM", {}, { durationSec: 22, stepCount: 12 });
    assert.equal(r.ok, true);
    assert.equal(r.hit?.conceptId, "memory_hierarchy");
    assert.equal(r.model?.conceptId, "memory_hierarchy");
    assert.match(String(r.model?.title || ""), /bộ nhớ|cache|RAM/i);
    assert.doesNotMatch(String(r.model?.title || ""), /nơ-ron|forward|2-2-1/i);
    assert.ok(r.frames!.some((f) => /L1|RAM|Disk/i.test((f.equationLines || []).join(" ") + f.caption)));
  });

  it("neural forward pass is deterministic", () => {
    const a = forwardPass([1, 0.5]);
    const b = forwardPass([1, 0.5]);
    assert.equal(a.a2, b.a2);
    assert.ok(a.a1.every((v) => v >= 0));
    const plugin = getDomainPlugin("computer_science")!;
    const model = plugin.buildModel({ x0: 1, x1: 0.5 });
    const states = plugin.generateStates(model);
    assert.equal(plugin.validateScientificConsistency(model, states, []).ok, true);
  });
});

describe("M4.2 primitives + lavfi", () => {
  it("coordinate plane maps origin and samples finite curve points", () => {
    const plane = defaultMathPlane();
    const o = toScreen(plane, 0, 0);
    assert.ok(Math.abs(o.x - plane.originX) < 1e-6);
    assert.ok(Math.abs(o.y - plane.originY) < 1e-6);
    const pts = sampleFunction((x) => x * x, -2, 2, 20, plane);
    assert.ok(pts.length > 10);
  });

  it("domainFrameToLavfi emits drawbox filters", () => {
    const r = runDomainPipeline("ném xiên", {}, { stepCount: 4 });
    assert.ok(r.ok && r.frames);
    const vf = domainFrameToLavfi(r.frames![0]!);
    assert.match(vf, /drawbox/);
  });

  it("vector polylines draw consecutive edges (not only first→last chord)", () => {
    const chordOnly = domainFrameToLavfi({
      index: 0,
      stateId: "s0",
      title: "chord",
      caption: "",
      status: "",
      primitives: [
        {
          id: "diag",
          kind: "vector",
          x: 0,
          y: 0,
          points: [
            { x: 100, y: 100 },
            { x: 400, y: 400 },
          ],
        },
      ],
    });
    const square = domainFrameToLavfi({
      index: 0,
      stateId: "s0",
      title: "square",
      caption: "",
      status: "",
      primitives: [
        {
          id: "sq",
          kind: "vector",
          x: 100,
          y: 100,
          points: [
            { x: 100, y: 400 },
            { x: 400, y: 400 },
            { x: 400, y: 100 },
            { x: 100, y: 100 },
            { x: 100, y: 400 },
          ],
        },
      ],
    });
    const boxes = (vf: string) => (vf.match(/drawbox=/g) || []).length;
    assert.ok(boxes(square) > boxes(chordOnly) * 2, `square ${boxes(square)} vs chord ${boxes(chordOnly)}`);
  });
});

describe("M4.2 state timeline sync", () => {
  it("timeline duration and state ids align with frames", () => {
    const r = runDomainPipeline("Hàm bậc hai", {}, { durationSec: 50, stepCount: 10 });
    assert.ok(r.ok && r.timeline);
    assert.equal(r.timeline!.durationSec, 50);
    assert.equal(r.timeline!.frames.length, r.timeline!.states.length);
    assert.equal(r.timeline!.frames[0]!.stateId, r.timeline!.states[0]!.id);
  });
});
