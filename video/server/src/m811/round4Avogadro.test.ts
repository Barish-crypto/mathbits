/**
 * M8.11 vòng 4 phần C: job "Human Body 7e27 Atoms".
 * Payoff placeholder "N ≈ · giá trị a", nhãn vai/generic "trạng thái
 * của giá trị", graph lặp scene 0/3/9, repair vòng 1 không hết,
 * low-motion 32/90 giây — fixture khóa cả bốn bệnh + họ cơ chế
 * số mũ/Avogadro (cơ thể người + trường hạt + thang lũy thừa mười).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  buildDesignPlan,
  validateDesignPlan,
  payoffPropositionIssues,
  derivePayoffProposition,
  isGenericMechanismLabel,
  isGenericRoleLabel,
  hasMaskedStatPlaceholder,
  humanizeVariableLabels,
  labeledNumbers,
  sceneGraphSignature,
} from "./designPlan.js";
import { buildTopicBrief } from "./topicBrief.js";
import {
  buildQaReport,
  planRepairActions,
  applyRepairActions,
} from "./qaReport.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

const TOPIC = "Cơ thể người chứa bao nhiêu nguyên tử?";
const FACTS = [
  "KEY: N ≈ (m / M) · N_A  |  ≈ 7×10²⁷ atom (người ≈70 kg, chủ yếu H₂O)",
  "N = n · N_A với n = m/M; nước 18 g/mol và N_A ≈ 6.022×10²³ cho ra thang 10²⁷ khi nhân cả cơ thể.",
  "Ước lượng bậc độ lớn: phần lớn khối lượng là nước và hợp chất hữu cơ — số hạt nguyên tử khoảng 10²⁷–10²⁸.",
  "Trao đổi khí và ăn uống liên tục thay nguyên tử; sau năm bạn không còn cùng một tập hợp atom như lúc sinh.",
];

function avogadroBrief() {
  const selection: M811TopicSelectionRecord = {
    selectedTopic: TOPIC,
    normalizedTopic: TOPIC,
    domain: "physics",
    language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE",
    configuredBrandId: "mathbits",
    configuredNicheId: null,
    rationale: "round4 fixture",
    rotationUsed: false,
    trendingClaimed: false,
    candidatesEvaluated: [],
    selectedAt: new Date().toISOString(),
  };
  const semantic: M810SemanticTruth = {
    originalTopic: TOPIC,
    normalizedTopic: TOPIC,
    language: "vi",
    domain: "physics",
    subdomain: "physics",
    coreConcepts: [TOPIC],
    relatedConcepts: [],
    conceptDependencies: [],
    learningObjectives: ["Hiểu vì sao cơ thể người chứa khoảng 7×10²⁷ nguyên tử"],
    relevantAlgorithms: [],
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "round4-fixture",
  };
  const research: M811ResearchRecord = {
    topic: TOPIC,
    domain: "physics",
    establishedFacts: FACTS,
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [
      { sourceId: "src_round4", kind: "canonical_semantic_model", label: "fixture", consulted: true },
    ],
    domainVerificationChecks: [
      { checkId: "round4_check", domain: "physics", statement: "fixture", passed: true, basis: "fixture" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
  return buildTopicBrief({
    jobId: "job_round4_avogadro",
    selection,
    research,
    semanticTruth: semantic,
    p1Semantic: null,
    p1SemanticValid: false,
    language: "vi",
  });
}

function avogadroPlan() {
  const brief = avogadroBrief();
  const plan = buildDesignPlan({
    brief,
    durationTargetSec: 90,
    audioMode: "voice_and_music",
  })!;
  assert.ok(plan);
  return { brief, plan };
}

const ROLE_LABELS = [
  "Hiểu lầm thường gặp", "Kiểm chứng lại", "Trường hợp ngược",
  "Ứng dụng thực tế", "Cơ chế nhân quả", "Ví dụ cụ thể",
];

describe("Vòng 4 phần C: payoff mệnh đề + họ Avogadro", () => {
  it("payoff là mệnh đề trọn có số liệu thật, validator chặn placeholder/biến/mảnh công thức", () => {
    const { brief, plan } = avogadroPlan();
    assert.equal(plan.payoff.text, "Cơ thể 70 kg chứa khoảng 7×10²⁷ nguyên tử.");
    assert.deepEqual(payoffPropositionIssues(plan.payoff.text, FACTS.join(" ")), []);
    assert.equal(derivePayoffProposition(brief), plan.payoff.text);
    assert.ok(!/70|7×10/.test(plan.hook.text), plan.hook.text);

    for (const bad of [
      "N ≈ · giá trị a.",
      "Cơ thể chứa khoảng ?×?²⁷ nguyên tử.",
      "N ≈ (m / M) · N_A",
      "giá trị a",
      "Hiểu lầm thường gặp",
      "7×10²⁷",
    ]) {
      assert.ok(
        payoffPropositionIssues(bad, FACTS.join(" ")).length > 0,
        `payoff hỏng phải bị chặn: ${bad}`
      );
      const corrupted = structuredClone(plan);
      corrupted.payoff.text = bad;
      const v = validateDesignPlan(corrupted, brief);
      assert.ok(
        v.errors.some((e) => e.startsWith("PAYOFF_NOT_PROPOSITION")),
        `${bad}: ${v.errors.join("; ")}`
      );
    }
    const v = validateDesignPlan(plan, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
  });

  it("humanize biến + nhãn số lũy thừa vi-VN trọn đơn vị", () => {
    assert.ok(humanizeVariableLabels("N_A ≈ 6.022×10²³").includes("số Avogadro"));
    assert.ok(!humanizeVariableLabels("N = n · N_A").includes("giá trị"));
    const labels = labeledNumbers(FACTS[1]!);
    assert.ok(labels.some((l) => l.includes("6,022×10²³")), labels.join(", "));
    assert.ok(!labels.some((l) => l.includes("6.022")), labels.join(", "));
    assert.ok(labels.some((l) => l.includes("18 g/mol")), labels.join(", "));
    // Badge/milestone không số trần "6.022" không đơn vị.
    const { plan } = avogadroPlan();
    for (const m of plan.milestones ?? []) {
      assert.ok(/[a-zà-ỹ]/i.test(m.text), m.text);
      assert.ok(!/^\d[\d.,]*$/.test(m.text.trim()), m.text);
    }
    const allLabels = plan.scenes.flatMap((sc) => sc.visual.labels);
    assert.ok(allLabels.some((l) => l.includes("6,022×10²³")), allLabels.join(", "));
    assert.ok(!allLabels.some((l) => /6\.022/.test(l)), allLabels.join(", "));
  });

  it("regression Bayes: % trần không thành nhãn/milestone, validator vẫn chặn badge trần + nhãn generic", () => {
    // Claim Bayes thật của job custom-topic: số % đứng trước danh từ
    // tiếng Anh, không neo được entity tiếng Việt nào. Trước sửa,
    // labeledNumbers phát "1%"/"99%" trần -> deriveMilestones nhận ->
    // validator MILESTONE_WITHOUT_UNIT chặn -> job FAILED
    // DESIGN_PLAN_BLOCKED dù plan hợp lệ.
    const bayesClaim =
      "Ignoring a low prior (base rate fallacy) causes dramatic overestimation: " +
      "for a 1% disease prevalence with 99% sensitivity and 95% specificity, " +
      "a positive test yields only P(Disease|+) ≈ 16.7%.";
    const labels = labeledNumbers(bayesClaim);
    assert.ok(
      !labels.some((l) => /^\d[\d.,]*\s*%$/.test(l.trim())),
      `nhãn % trần lọt: ${labels.join(", ")}`
    );
    // % có đối tượng trọn vẫn là nhãn hợp lệ.
    assert.ok(
      labeledNumbers("Đô la chiếm 56,70% dự trữ ngoại hối toàn cầu ở 2026Q2.")
        .some((l) => l.includes("56,70%"))
    );
    // Validator không nới: milestone badge trần / nhãn generic "giá trị"
    // chèn tay vào plan vẫn bị chặn.
    const { brief, plan } = avogadroPlan();
    for (const bad of ["1%", "99%", "giá trị"]) {
      const corrupted = structuredClone(plan);
      corrupted.milestones = [
        ...(corrupted.milestones ?? []),
        { text: bad, claimId: corrupted.payoff.claimId, atSec: corrupted.payoff.atSec, durationSec: 2 },
      ];
      const v = validateDesignPlan(corrupted, brief);
      assert.ok(
        v.errors.some((e) => e.includes("MILESTONE_WITHOUT_UNIT")),
        `milestone "${bad}" phải bị chặn: ${v.errors.join("; ")}`
      );
    }
  });

  it("builder: element thật họ exponent, không nhãn vai/generic/mảnh, graph không lặp >=3", () => {
    const { plan } = avogadroPlan();
    const roles = new Set<string>();
    const signatures = new Map<string, number>();
    for (const sc of plan.scenes) {
      const mech = sc.visual.mechanism!;
      assert.equal(mech.primitive, "exponent_scale", `scene ${sc.sceneIndex}`);
      for (const el of mech.elements) {
        assert.ok(!isGenericMechanismLabel(el), `element generic: ${el}`);
        assert.ok(el !== "giá trị" && el !== "khái niệm đang xét", el);
      }
      assert.ok(mech.graph, `scene ${sc.sceneIndex} thiếu graph`);
      const sig = sceneGraphSignature(mech.graph!);
      signatures.set(sig, (signatures.get(sig) ?? 0) + 1);
      for (const node of mech.graph!.nodes) {
        if (node.role) roles.add(node.role);
        assert.ok(!isGenericMechanismLabel(node.label), `node generic: ${node.label}`);
        assert.ok(!hasMaskedStatPlaceholder(node.label), node.label);
      }
      const surfaces = [
        ...(sc.visual.events ?? []).map((e) => e.label),
        ...sc.visual.labels,
        ...(sc.visual.textAnchors ?? []).map((a) => a.text),
      ];
      for (const label of surfaces) {
        assert.ok(!ROLE_LABELS.includes(label.trim()), `nhãn vai trần: ${label}`);
        assert.ok(!isGenericRoleLabel(label), `nhãn vai: ${label}`);
        assert.ok(!isGenericMechanismLabel(label), `nhãn generic: ${label}`);
        assert.ok(!hasMaskedStatPlaceholder(label), `placeholder: ${label}`);
        assert.ok(!/^(uống liên tục|hook số|lớn phụ thuộc|ước lượng bậc|giá trị)$/i.test(label.trim()), label);
        assert.ok(!/của giá trị|là nơi cơ chế diễn ra/.test(label), label);
      }
    }
    for (const [sig, count] of signatures) {
      assert.ok(count < 3, `graph lặp ${count} scene: ${sig}`);
    }
    for (const role of [
      "human_body", "atom_field", "exponent_ladder", "mole_bridge",
      "avogadro_constant", "water_molecule", "element_atom", "atom_exchange",
    ]) {
      assert.ok(roles.has(role), `thiếu role ${role}: ${[...roles].join(",")}`);
    }
    // Template generic bị nhận diện, nhãn thật không bị bắt oan.
    for (const generic of [
      "trạng thái của giá trị", "liên kết của giá trị",
      "cột tỉ lệ của giá trị", "trục số của giá trị",
      "giá trị là nơi cơ chế diễn ra", "giá trị a",
    ]) {
      assert.equal(isGenericMechanismLabel(generic), true, generic);
    }
    for (const real of [
      "cơ thể người", "nguyên tử trong cơ thể", "thang lũy thừa mười",
      "hằng số Avogadro", "phân tử nước", "cột tỉ lệ của trao đổi khí",
    ]) {
      assert.equal(isGenericMechanismLabel(real), false, real);
    }
  });

  it("QA sạch hai error gốc; repair plan hỏng sửa hết payoff/nhãn vai/graph lặp trong 1 vòng", () => {
    const { brief, plan } = avogadroPlan();
    const qaOf = (p: typeof plan) =>
      buildQaReport({ jobId: plan.jobId, topicBrief: brief, designPlan: p });
    const cleanCodes = qaOf(plan).issues.map((i) => i.code);
    for (const code of [
      "STEP_LABEL_REPEATED", "VISUAL_REPEATED_ACROSS_CLAIMS",
      "GENERIC_MECHANISM_LABEL", "PAYOFF_NOT_PROPOSITION",
    ]) {
      assert.ok(!cleanCodes.includes(code), `plan sạch còn ${code}`);
    }

    // Mô phỏng job hỏng vòng 4: payoff placeholder, nhãn vai lặp,
    // graph lặp nguyên trạng scene 0/3/9, nhãn generic "giá trị".
    const bad = structuredClone(plan);
    bad.payoff.text = "N ≈ · giá trị a.";
    for (const idx of [0, 3, 9]) {
      bad.scenes[idx]!.visual.mechanism = structuredClone(plan.scenes[0]!.visual.mechanism);
    }
    bad.scenes.forEach((sc, i) => {
      sc.visual.events = (sc.visual.events ?? []).map((ev, k) => ({
        ...ev,
        label: k === 0 ? ROLE_LABELS[i % ROLE_LABELS.length]! : "trạng thái của giá trị",
      }));
      sc.visual.labels = ["trạng thái của giá trị", "giá trị là nơi cơ chế diễn ra"];
    });
    const badQa = qaOf(bad);
    const badCodes = badQa.issues.map((i) => i.code);
    for (const code of [
      "STEP_LABEL_REPEATED", "VISUAL_REPEATED_ACROSS_CLAIMS",
      "GENERIC_MECHANISM_LABEL", "PAYOFF_NOT_PROPOSITION",
    ]) {
      assert.ok(badCodes.includes(code), `plan hỏng phải báo ${code}: ${badCodes.join(",")}`);
    }

    const planned = planRepairActions(badQa, bad, brief);
    const { plan: repaired, rejected } = applyRepairActions(bad, planned.actions, brief);
    assert.deepEqual(rejected, [], JSON.stringify(rejected));
    assert.equal(repaired.payoff.text, "Cơ thể 70 kg chứa khoảng 7×10²⁷ nguyên tử.");
    const repairedCodes = qaOf(repaired).issues.map((i) => i.code);
    for (const code of [
      "STEP_LABEL_REPEATED", "VISUAL_REPEATED_ACROSS_CLAIMS",
      "GENERIC_MECHANISM_LABEL", "PAYOFF_NOT_PROPOSITION",
    ]) {
      assert.ok(!repairedCodes.includes(code), `sau repair còn ${code}`);
    }
    const signatures = new Map<string, number>();
    for (const sc of repaired.scenes) {
      const sig = sceneGraphSignature(sc.visual.mechanism!.graph!);
      signatures.set(sig, (signatures.get(sig) ?? 0) + 1);
      for (const ev of sc.visual.events ?? []) {
        assert.ok(!ROLE_LABELS.includes(ev.label.trim()), ev.label);
        assert.ok(!isGenericMechanismLabel(ev.label), ev.label);
      }
    }
    for (const count of signatures.values()) assert.ok(count < 3);
  });

  it("renderer: pictogram người/giọt nước, số thanh vi-VN, chuyển động liên tục (low-motion)", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    import scene_graph_renderer as sg",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "assert sg.icon_for_element('cơ thể người') == 'person'",
      "assert sg.icon_for_element('phân tử nước') == 'drop'",
      "assert sg.icon_for_element('nguyên tử hydro') == 'atom'",
      "assert sg.icon_for_element('mọi người xem') is None",
      "# Số thanh: 18 không thành 18,000 khi đi cùng 6,022; mật độ pad chung.",
      "assert sg._fmt_bar_value(18, 3) == '18'",
      "assert sg._fmt_bar_value(10, 3) == '10'",
      "assert sg._fmt_bar_value(6.022, 3) == '6,022'",
      "assert sg._fmt_bar_value(0.917, 3) == '0,917'",
      "assert sg._fmt_bar_value(1.0, 3) == '1,000'",
      "fonts = v.build_fonts(1.0)",
      "graph = {'version':'scene-graph.v1','seed':7,'nodes':[",
      " {'id':'body','kind':'concept_node','label':'cơ thể người','role':'human_body','state':{'tone':'accent','ratio':0.85}},",
      " {'id':'field','kind':'particle_field','label':'nguyên tử trong cơ thể','role':'atom_field','state':{'tone':'accent','ratio':0.95}},",
      " {'id':'ladder','kind':'number_line','label':'thang lũy thừa mười','role':'exponent_ladder','values':[0,3,6,9,12,15,18,21,24,27],'state':{'tone':'positive','value':27,'ratio':1.0}}],",
      " 'edges':[{'from':'field','to':'body','relation':'inside'},",
      "          {'from':'body','to':'ladder','relation':'beside','label':'đếm theo bậc mười'},",
      "          {'from':'field','to':'ladder','relation':'causes','label':'số hạt quyết định bậc thang'}]}",
      "frames = []",
      "for tt in (3.0, 4.0, 5.0, 6.0):",
      "    im = Image.new('RGB',(1080,1920),(8,12,24)); dr = ImageDraw.Draw(im)",
      "    w = sg.draw_scene_graph(dr,(64,300,1016,1500),tt,0.92,fonts,graph,title='Cơ thể người chứa bao nhiêu nguyên tử')",
      "    assert w == [], w",
      "    frames.append(im.resize((270,480)))",
      "deltas = []",
      "for a, b in zip(frames, frames[1:]):",
      "    pa, pb = list(a.getdata()), list(b.getdata())",
      "    deltas.append(sum(abs(x[0]-y[0])+abs(x[1]-y[1])+abs(x[2]-y[2]) for x,y in zip(pa,pb))/(len(pa)*3))",
      "print(json.dumps({'deltas':[round(d,3) for d in deltas]}))",
      "# Cuối scene (t_norm bão hòa) vẫn chuyển động trên ngưỡng low-motion 1.0.",
      "assert all(d >= 1.0 for d in deltas), deltas",
    ].join("\n");
    let out: string;
    try {
      out = execFileSync("python3", ["-c", py], { encoding: "utf8", timeout: 120_000 });
    } catch (err) {
      const e = err as { stdout?: string; stderr?: string };
      assert.fail(`python renderer fail: ${e.stdout ?? ""} ${e.stderr ?? ""}`);
    }
    if (out.startsWith("SKIP:")) {
      t.skip(out.trim());
      return;
    }
    const parsed = JSON.parse(out.trim().split("\n").pop()!) as { deltas: number[] };
    assert.ok(parsed.deltas.every((d) => d >= 1.0), JSON.stringify(parsed));
  });
});
