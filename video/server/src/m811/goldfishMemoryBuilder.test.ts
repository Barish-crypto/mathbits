/**
 * Vòng đẹp Goldfish, làn B builder/text: fixture đúng TopicBrief của
 * job m811_job_1797645963461_74f882 (claim tiếng Anh Crossref văn học
 * "Protagonist's memories"/"Initial discussion" lên màn hình, element
 * mảnh "lấy thức/học hành/thẳng mạn tính", caption variant mảnh
 * "Cá Vàng Chỉ Nhớ 3", STEP_LABEL_TEMPLATE_REPEATED, payoff cụt
 * "chứng minh cá vàng có trí nhớ"). Builder họ goldfish-memory phải
 * localize mọi claim/objective, element cụm danh từ trọn, step label
 * mệnh đề riêng, caption variant trọn nghĩa, headline một ý ngắn,
 * payoff trả lời hook và validator proceed.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  chunkCaption,
  deriveSceneMechanism,
  displayClaims,
  isForeignClaim,
  isForeignMechanismElement,
  isGoldfishMemoryBrief,
  isNonPhysicalMechanismElement,
  isPayoffProposition,
  payoffPropositionIssues,
  validateDesignPlan,
} from "./designPlan.js";
import {
  GOLDFISH_MEMORY_ROLES,
  isForeignGraphLabel,
  isGenericGraphLabel,
  isGoldfishMemoryRelevant,
  validateSceneGraph,
} from "./sceneGraph.js";
import {
  auditCaptionCueFragments,
  auditVietnameseSubtitleCues,
  localizeTopicTitle,
  splitKaraokeCaptionChunks,
} from "../m89/videoLocalization.js";
import { buildCaptionVariants } from "./postPackage.js";

const CLAIMS = [
  "Học liên kết có điều kiện => Ghi nhớ không gian & màu sắc nhiều tháng.",
  "Các thí nghiệm sinh học hành vi chứng minh cá vàng có trí nhớ dài hạn kéo dài nhiều tháng. (Lầm tưởng phổ biến: não cá nhỏ nên chỉ nhớ được 3 giây; Thí nghiệm cần gạt: cá tự ấn đúng giờ cố định để lấy thức ăn).",
  "Cá vàng có vùng não tương đương hồi hải mã giúp định vị không gian và học liên kết. (Vùng não trước của cá xử lý định vị không gian & học liên kết; Cá phân biệt được màu sắc, hình khối và thậm chí khuôn mặt người nuôi).",
  "Vì có trí nhớ và cảm nhận không gian, cá vàng cần bể rộng và môi trường phong phú. (Căng thẳng mạn tính xảy ra khi cá bị nhốt trong bình quá nhỏ; Môi trường có vật cản giúp kích thích trí nhớ không gian của cá).",
  "Discussion of Seconds in the memory of the viewer and the relevance of the protagonist’s memories and the consequences of his failure to suppress them.",
  "Initial discussion of The Manchurian Candidate and Seven Days in May in relation to memory.",
];

function goldfishBrief(): any {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "m811_job_1797645963461_74f882",
    rawTopic: "Goldfish Memory 3 Seconds Myth",
    normalizedTopic: "Goldfish Memory 3 Seconds Myth",
    language: "vi",
    intent: "myth_bust",
    domain: "biology",
    subdomain: "goldfish_memory_myth",
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective:
      "1. Lầm tưởng: Cá vàng bơi một vòng là quên sạch?: Các thí nghiệm sinh học hành vi chứng minh cá vàng có trí nhớ dài hạn kéo dài nhiều tháng.",
    coreIdea: CLAIMS[0],
    claims: CLAIMS.map((text, i) => ({
      claimId: `claim_${i + 1}`,
      text,
      kind: i === 1 ? "quantity" : "mechanism",
      verifiability: i < 4 ? "canonical" : "sourced",
      evidenceRef: i < 4
        ? "research_checks:curated_stem_goldfish_memory_myth_verified"
        : "crossref:10.3828/liverpool/9781800859289.003.0003",
      confidence: i < 4 ? 0.84 : 0.687,
      mustShowOnScreen: i === 0,
    })),
    misconceptions: ["Cá vàng chỉ nhớ 3 giây? SAI!"],
    excludedConcepts: ["bitcoin", "projectile motion"],
    ambiguities: [],
    representationCandidates: [
      { kind: "concept_explainer", feasibility: 0.6, reason: "Explainer thoại + caption" },
    ],
    coverage: {
      mode: "canonical_semantic",
      confidence: 0.82,
      downgrade: "explainer_only",
      downgradeReason:
        "Ngoài curated/thuật toán executable: chỉ làm explainer dựa trên claim canonical đã qua domain check, không khẳng định số liệu ngoài bằng chứng.",
    },
    provenance: [],
    createdAt: "2026-12-19T02:00:00.000Z",
  };
}

const FRAGMENT_ELEMENTS = [
  "lấy thức",
  "học hành",
  "thẳng mạn tính",
  "vùng não tương đương",
  "điều kiện",
  "ghi nhớ",
  "màu sắc",
  "cảm nhận",
];
const FOREIGN_ELEMENTS = [
  "protagonist’s memories",
  "initial discussion",
  "manchurian Candidate",
  "seven Days",
  "his failure",
  "suppress them",
];

describe("goldfish-memory builder (làn B)", () => {
  it("claim ngoại ngữ bị loại khỏi vòng hiển thị, mảnh/ngoại ngữ bị blocklist", () => {
    const brief = goldfishBrief();
    assert.ok(isGoldfishMemoryBrief(brief));
    assert.ok(isGoldfishMemoryRelevant("ca vang nho 3 giay thi nghiem can gat"));
    assert.ok(isGoldfishMemoryRelevant("goldfish memory 3 seconds myth"));
    assert.ok(!isGoldfishMemoryRelevant("protagonist memories initial discussion"));
    assert.deepEqual(
      displayClaims(brief).map((c: any) => c.claimId),
      ["claim_1", "claim_2", "claim_3", "claim_4"]
    );
    assert.ok(isForeignClaim(brief.claims[4], brief));
    assert.ok(isForeignClaim(brief.claims[5], brief));
    assert.ok(!isForeignClaim(brief.claims[0], brief));
    for (const fragment of ["lấy thức", "thẳng mạn tính", "vùng não tương đương"]) {
      assert.ok(isNonPhysicalMechanismElement(fragment), fragment);
      assert.ok(isGenericGraphLabel(fragment), fragment);
    }
    for (const foreign of FOREIGN_ELEMENTS) {
      assert.ok(isForeignMechanismElement(foreign), foreign);
      assert.ok(isNonPhysicalMechanismElement(foreign), foreign);
      assert.ok(isForeignGraphLabel(foreign), foreign);
      assert.ok(isGenericGraphLabel(foreign), foreign);
    }
    // Tên thuật toán quen thuộc không bị chặn oan.
    assert.ok(!isForeignMechanismElement("Binary Search"));
    assert.ok(!isForeignGraphLabel("Merge Sort"));
    for (const real of ["cá vàng", "bể cá", "thức ăn", "lịch thí nghiệm", "cần gạt thức ăn", "vùng não ghi nhớ", "hồi hải mã", "môi trường phong phú"]) {
      assert.ok(!isNonPhysicalMechanismElement(real), real);
      assert.ok(!isGenericGraphLabel(real), real);
    }
  });

  it("payoff mệnh đề trả lời hook, payoff cụt cũ bị chặn", () => {
    const payoff =
      "Cá vàng nhớ lịch ăn và màu sắc suốt nhiều tháng, không phải chỉ ba giây.";
    assert.deepEqual(payoffPropositionIssues(payoff, CLAIMS[0]), []);
    assert.ok(isPayoffProposition(payoff, CLAIMS[0]));
    assert.ok(
      payoffPropositionIssues(
        "Các thí nghiệm sinh học hành vi chứng minh cá vàng có trí nhớ.",
        CLAIMS[0]
      ).length > 0,
      "payoff cụt của job bệnh phải bị chặn"
    );
  });

  it("họ goldfish: element cụm danh từ trọn + graph vai riêng theo trọng tâm", () => {
    const objectives = [
      "Hiểu lầm thường gặp: Nhớ màu sắc nhiều tháng",
      "Cơ chế nhân quả: Ấn cần gạt đúng giờ",
      "Biến đổi tiếp theo: Vùng não nhớ không gian",
      "Ví dụ cụ thể: Cá vàng cần bể rộng",
    ];
    for (let sceneIndex = 0; sceneIndex < 4; sceneIndex++) {
      const claimText = CLAIMS[sceneIndex]!;
      const mech = deriveSceneMechanism({
        claimText,
        objective: objectives[sceneIndex]!,
        grammar: "comparison",
        claimId: `claim_${sceneIndex + 1}`,
        boardLines: [],
        sceneIndex,
      });
      assert.equal(mech.primitive, "goldfish_memory");
      assert.ok(mech.elements.includes("cá vàng"), mech.elements.join(","));
      assert.ok(
        mech.elements.every((e) => !FRAGMENT_ELEMENTS.includes(e.toLowerCase())),
        mech.elements.join(",")
      );
      assert.ok(
        mech.elements.every((e) => !isNonPhysicalMechanismElement(e)),
        mech.elements.join(",")
      );
      assert.ok(!/protagonist|initial discussion|manchurian/i.test(mech.process), mech.process);
      const graph = mech.graph!;
      assert.ok(
        graph.nodes.some((n) =>
          (GOLDFISH_MEMORY_ROLES as readonly string[]).includes(n.role ?? "")
        ),
        graph.nodes.map((n) => `${n.kind}/${n.role}:${n.label}`).join(" | ")
      );
      assert.ok(
        graph.nodes.every((n) => !isGenericGraphLabel(n.label)),
        graph.nodes.map((n) => n.label).join(" | ")
      );
      assert.deepEqual(
        validateSceneGraph(graph, mech.elements, {
          claimText,
          objective: objectives[sceneIndex],
          process: mech.process,
        }),
        []
      );
    }
  });

  it("caption chunk trọn cụm nghĩa goldfish, không tách cá|vàng/thức|ăn", () => {
    const payoffChunks = chunkCaption(
      "Cá vàng nhớ lịch ăn và màu sắc suốt nhiều tháng, không phải chỉ ba giây."
    );
    assert.ok(
      payoffChunks.every((c) => !/^(vàng|ăn|nghiệm|hạn|mã|phú|tính)\b/i.test(c)),
      payoffChunks.join(" | ")
    );
    assert.deepEqual(
      auditVietnameseSubtitleCues(payoffChunks.map((text) => ({ text }))).splitPairs,
      [],
      payoffChunks.join(" | ")
    );
    const karaoke = splitKaraokeCaptionChunks(
      "Cá vàng ấn cần gạt đúng giờ để lấy thức ăn theo lịch thí nghiệm và nhớ màu sắc trong bể cá suốt nhiều tháng."
    );
    assert.deepEqual(
      auditVietnameseSubtitleCues(karaoke.map((text) => ({ text }))).splitPairs,
      [],
      karaoke.join(" | ")
    );
    assert.deepEqual(
      auditCaptionCueFragments(karaoke.map((text) => ({ text }))),
      [],
      karaoke.join(" | ")
    );
  });

  it("caption variant trọn nghĩa: title goldfish không cắt mất đơn vị giây", () => {
    const title = localizeTopicTitle(
      "Lầm tưởng: Cá Vàng Chỉ Nhớ 3 Giây?",
      "Goldfish Memory 3 Seconds Myth",
      "vi"
    );
    assert.equal(title, "Cá vàng chỉ nhớ 3 giây?");
    const { variants } = buildCaptionVariants({
      hook: "Cá vàng chỉ nhớ 3 giây?",
      topic: title,
      commentPrompt: "Bạn từng tin điều ngược lại không?",
      coverTitle: "Cá vàng nhớ bao lâu?",
      payoffText:
        "Cá vàng nhớ lịch ăn và màu sắc suốt nhiều tháng, không phải chỉ ba giây.",
    });
    assert.ok(variants.length >= 2, JSON.stringify(variants));
    for (const variant of variants) {
      assert.ok(
        !/chỉ nhớ 3(?!\s*giây)/i.test(variant.text),
        `caption variant mảnh: ${variant.text}`
      );
      assert.ok(!/protagonist|initial discussion/i.test(variant.text), variant.text);
    }
  });

  it("fixture Goldfish: validator proceed, không claim/chữ Anh, headline/payoff/cover trọn nghĩa", () => {
    const brief = goldfishBrief();
    for (const formatOverride of ["B_hook_board", "C_explainer_voice"] as const) {
      const plan = buildDesignPlan({
        brief,
        durationTargetSec: 45,
        formatOverride,
      } as any);
      assert.ok(plan, formatOverride);
      const v = validateDesignPlan(plan!, brief);
      assert.equal(v.gate, "proceed", `${formatOverride}: ${v.errors.join("; ")}`);
      assert.equal(plan!.hook.text, "Cá vàng chỉ nhớ 3 giây?");
      assert.equal(
        plan!.payoff.text,
        "Cá vàng nhớ lịch ăn và màu sắc suốt nhiều tháng, không phải chỉ ba giây."
      );
      assert.equal(plan!.payoffEarly?.text, plan!.payoff.text);
      assert.equal(plan!.cover.title, "Cá vàng nhớ bao lâu?");
      assert.equal(plan!.cover.subtitle, "Thí nghiệm cần gạt và lịch ăn");
      assert.ok(
        !/protagonist|initial discussion|manchurian|seven days/i.test(
          JSON.stringify(plan)
        ),
        "plan còn chữ tiếng Anh lạc họ"
      );
      assert.ok(
        !(plan!.milestones ?? []).some((m) => /^3\s*giây$/i.test(m.text)),
        "badge lầm tưởng 3 giây không được thành milestone"
      );
      const allElements = plan!.scenes.flatMap(
        (s) => s.visual.mechanism!.elements
      );
      for (const real of ["cá vàng", "bể cá", "thức ăn", "lịch thí nghiệm", "cần gạt thức ăn", "vùng não ghi nhớ", "hồi hải mã", "môi trường phong phú"]) {
        assert.ok(allElements.includes(real), `thiếu element ${real}: ${allElements.join(",")}`);
      }
      const eventLabels: string[] = [];
      for (const scene of plan!.scenes) {
        assert.ok(
          scene.claimIds.every((id) => ["claim_1", "claim_2", "claim_3", "claim_4"].includes(id)),
          `scene ${scene.sceneIndex} claimIds=${scene.claimIds.join(",")}`
        );
        const mech = scene.visual.mechanism!;
        assert.ok(
          mech.elements.every((e) => !FRAGMENT_ELEMENTS.includes(e.toLowerCase()) &&
            !FOREIGN_ELEMENTS.includes(e.toLowerCase())),
          `scene ${scene.sceneIndex}: ${mech.elements.join(",")}`
        );
        assert.ok(
          (mech.graph?.nodes ?? []).every((n) => !isGenericGraphLabel(n.label)),
          `scene ${scene.sceneIndex}: ${(mech.graph?.nodes ?? []).map((n) => n.label).join(" | ")}`
        );
        const headline = scene.objective.includes(": ")
          ? scene.objective.slice(scene.objective.indexOf(": ") + 2)
          : scene.objective;
        assert.ok(
          headline.split(/\s+/).length <= 7 ||
            scene.sceneIndex === plan!.scenes.length - 1,
          `scene ${scene.sceneIndex} headline "${headline}"`
        );
        assert.ok(
          !/(học liên kết có điều kiện|các thí nghiệm sinh học hành vi|vì có trí nhớ và cảm nhận)$/i.test(headline.trim()),
          `scene ${scene.sceneIndex} headline cắt claim "${headline}"`
        );
        const cues = scene.captionCues.map((c) => c.text);
        assert.deepEqual(
          auditVietnameseSubtitleCues(scene.captionCues).splitPairs,
          [],
          `scene ${scene.sceneIndex} captions=${cues.join(" | ")}`
        );
        assert.ok(
          cues.every((c) => !/protagonist|initial discussion/i.test(c)),
          `scene ${scene.sceneIndex} captions=${cues.join(" | ")}`
        );
        eventLabels.push(...(scene.visual.events ?? []).map((e) => e.label));
      }
      // Step label mệnh đề riêng: lõi bỏ tiền tố pha không lặp >=4,
      // không lõi template "cơ chế đang diễn ra".
      const cores = eventLabels.map((label) =>
        label
          .replace(/^(lúc bắt đầu|khi biến đổi tiếp diễn|khi trạng thái rõ dần|ở điểm cân bằng|khi đối chiếu kết quả|ở trạng thái cuối|khi kiểm chứng lại|ở mốc tiếp theo):\s*/i, "")
          .toLowerCase()
      );
      const coreCounts = new Map<string, number>();
      for (const core of cores) coreCounts.set(core, (coreCounts.get(core) ?? 0) + 1);
      assert.ok(
        [...coreCounts.values()].every((n) => n < 4),
        [...coreCounts.entries()].map(([c, n]) => `${c} x${n}`).join("; ")
      );
      assert.ok(
        !cores.some((c) => c.includes("cơ chế đang diễn ra")),
        cores.join(" | ")
      );
    }
  });

  it("validator chặn plan bệnh cũ: claim Anh + element mảnh/ngoại ngữ + step template", () => {
    const brief = goldfishBrief();
    const plan = buildDesignPlan({
      brief,
      durationTargetSec: 45,
      formatOverride: "B_hook_board",
    } as any)!;
    const sick = structuredClone(plan);
    const scene = sick.scenes[2]!;
    scene.claimIds = ["claim_5"];
    scene.objective = "Con số có nguồn: Protagonist’s memories";
    scene.captionCues = [{
      startSec: scene.startSec,
      endSec: scene.endSec,
      text: "Protagonist’s memories",
    }];
    scene.visual.mechanism!.claimId = "claim_5";
    scene.visual.mechanism!.elements = ["lấy thức", "protagonist’s memories"];
    scene.visual.mechanism!.process =
      "discussion of Seconds in the memory of the viewer";
    scene.visual.events = [
      "cơ chế đang diễn ra trên hình",
      "Khi biến đổi tiếp diễn: cơ chế đang diễn ra trên hình",
      "Khi trạng thái rõ dần: cơ chế đang diễn ra trên hình",
      "Khi đối chiếu kết quả: cơ chế đang diễn ra trên hình",
    ].map((label, i) => ({
      atSec: 0.2 + i,
      kind: "reveal" as const,
      label,
    }));
    const v = validateDesignPlan(sick, brief);
    assert.equal(v.gate, "blocked");
    const joined = v.errors.join("; ");
    assert.ok(joined.includes("FOREIGN_CLAIM_ON_SCREEN"), joined);
    assert.ok(joined.includes("FOREIGN_ELEMENT_ON_SCREEN"), joined);
    assert.ok(joined.includes("STEP_LABEL_TEMPLATE_REPEATED"), joined);
  });
});
