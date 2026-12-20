/**
 * Audit QA làn C — băng nổi m811_job_1797657993175_f57e29 + Vacuum
 * m811_job_1797658541185_d4131d. Cả hai artifact 90s/15 scene có thoại,
 * QA artifact repair (84 / 93→84), validation proceed.
 *
 * Bệnh ghim (đọc từ design_plan.json/subtitles.srt của artifact; data/
 * bị gitignore nên fixture brief + bề mặt thoại/caption embed tại đây):
 * 1. Kéo giãn đuôi payoff: scene 13 chạy 40→87s (47s) ở cả hai job —
 *    băng nổi một câu đếm mật độ 0,917/1,000 g/cm³, Vacuum 4 câu ngắn
 *    (m triệt tiêu / a=g / Apollo 15); payoff tại 40s/36,83s nên
 *    ~50s cuối là giữ khung payoff + comment generic 87→90s.
 * 2. Vòng lặp lấp thời lượng trước payoff: băng nổi scene 6-12 là
 *    "Kiểm chứng lại 1/2" xoay lại cùng 5 ý/thoại của scene 1-5.
 * 3. Caption vỡ cụm (băng nổi): "Với mật độ", "Của nước lỏng.",
 *    "Nên băng" lặp theo vòng; QA artifact bắt BOTTOM_CAPTION_FRAGMENT
 *    x3 nhưng validator proceed, builder hiện tại vẫn sinh cue vỡ.
 * 4. Caption/comment generic: "Chọn A hay B nhé" + "Comment lựa chọn
 *    nhé" (cả hai), captionPost comment prompt thiếu chủ đề — QA bắt
 *    POST_PACKAGE_COMMENT_PROMPT_MISSING_TOPIC + BOTTOM_CAPTION_
 *    GENERIC_TOPIC nhưng không mã nào gọi tên bệnh kéo giãn (1)(2),
 *    DURATION_FORMAT_MISMATCH chỉ nổ khi không thoại.
 *
 * Chặn tái phát: cổng mới longFormStretchGate (file mới; qaReport.ts
 * đang có làn khác sửa nên chưa nối dây — integrator nối blocked vào
 * publishable). Test assert cổng chặn cả plan builder hiện tại 90s/15
 * lẫn bề mặt artifact, và không chặn plan 42s đã sửa comment prompt.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import { buildQaReport } from "./qaReport.js";
import {
  evaluateLongFormStretchGate,
  isStretchedCaptionFragment,
} from "./longFormStretchGate.js";

function briefFixture(input: {
  jobId: string;
  topic: string;
  domain: string;
  subdomain: string;
  learningObjective: string;
  claims: string[];
  misconceptions: string[];
}): any {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: input.jobId,
    rawTopic: input.topic,
    normalizedTopic: input.topic,
    language: "vi",
    intent: "quiz",
    domain: input.domain,
    subdomain: input.subdomain,
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective: input.learningObjective,
    coreIdea: input.claims[0],
    claims: input.claims.map((text, i) => ({
      claimId: `claim_${i + 1}`,
      text,
      kind: i % 2 === 0 ? "quantity" : "mechanism",
      verifiability: "canonical",
      evidenceRef: "research_checks:curated_stem_verified",
      confidence: 0.84,
      mustShowOnScreen: i === 0,
    })),
    misconceptions: input.misconceptions,
    excludedConcepts: [],
    ambiguities: [],
    representationCandidates: [
      { kind: "concept_explainer", feasibility: 0.6, reason: "Explainer thoại + caption" },
    ],
    coverage: {
      mode: "canonical_semantic",
      confidence: 0.82,
      downgrade: "explainer_only",
      downgradeReason: "Chỉ explainer dựa trên claim canonical đã qua domain check.",
    },
    provenance: [],
    createdAt: "2026-12-19T00:00:00.000Z",
  };
}

const ICE_CLAIMS = [
  "ρ_băng ≈ 0.917 g/cm³ < ρ_nước ≈ 1.000 g/cm³; Mạng liên kết hydro mở rộng thể tích khi đông đặc.",
  "Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi. (Trực giác: rắn thường đặc hơn lỏng → chìm; Nhưng đá viên nổi — mâu thuẫn?).",
  "Khi đông, phân tử H₂O xếp thành mạng liên kết hydro dạng mở — cùng khối lượng chiếm thể tích lớn hơn → mật độ thấp hơn. (ρ_băng ≈ 0.917 g/cm³ < ρ_nước lỏng ≈ 1.0; Mạng H-bond dạng mở → thể tích tăng khi đông).",
  "Lớp băng nổi cách nhiệt giúp nước dưới còn lỏng — sinh thái mùa đông phụ thuộc ngoại lệ này. (Băng mặt hồ = lớp cách nhiệt tự nhiên; Nước đặc nhất quanh ≈ 4°C chìm xuống đáy).",
];

const VACUUM_CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

const JOBS = [
  {
    jobId: "m811_job_1797657993175_f57e29",
    brief: () =>
      briefFixture({
        jobId: "m811_job_1797657993175_f57e29",
        topic: "Ice Floats Why Quiz",
        domain: "chemistry",
        subdomain: "ice_floats_quiz",
        learningObjective:
          "1. Thử thách 2 giây: Vì sao cục đá nổi trên nước?: Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi.",
        claims: ICE_CLAIMS,
        misconceptions: ["Vì sao băng nổi?"],
      }),
    hook: "Vì sao băng nổi?",
    // Thoại scene 13 (40→87s) của artifact f57e29.
    stretchedNarration:
      "Băng nhẹ hơn nước lỏng: mật độ băng 0,917 g/cm³ nhỏ hơn nước 1,000 g/cm³ nên băng nổi trên mặt nước.",
  },
  {
    jobId: "m811_job_1797658541185_d4131d",
    brief: () =>
      briefFixture({
        jobId: "m811_job_1797658541185_d4131d",
        topic: "Vacuum Fall Feather vs Hammer Quiz",
        domain: "physics",
        subdomain: "vacuum_fall_quiz",
        learningObjective:
          "1. Thử thách 2 giây: Bi sắt 10 kg hay lông vũ rơi trước?: Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí.",
        claims: VACUUM_CLAIMS,
        misconceptions: ["Bi sắt & lông vũ trong chân không:"],
      }),
    hook: "Bi sắt hay lông rơi trước?",
    stretchedNarration:
      "Hai chữ m triệt tiêu. Gia tốc a bằng g. Apollo 15 thả hai vật. Mặt Trăng không khí quyển.",
  },
];

function plan90(job: (typeof JOBS)[number]): { brief: any; plan: any } {
  const brief = job.brief();
  const plan = buildDesignPlan({
    brief,
    durationTargetSec: 90,
    formatOverride: "B_hook_board",
    sceneCount: 15,
    scriptHook: job.hook,
    audioMode: "voice_and_music",
  } as any);
  assert.ok(plan, `buildDesignPlan phải trả plan 90s cho ${job.jobId}`);
  return { brief, plan };
}

const gateCodes = (plan: any): string[] =>
  evaluateLongFormStretchGate(plan).issues.map((i) => i.code);

describe("audit QA làn C băng nổi f57e29 + Vacuum d4131d (90s/15 scene)", () => {
  it("builder 90s/15 còn sinh scene 47s + đuôi payoff ~50s: cổng mới chặn cả hai job", () => {
    for (const job of JOBS) {
      const { brief, plan } = plan90(job);
      assert.equal(plan.scenes.length, 15, job.jobId);
      const stretched = plan.scenes[13];
      assert.equal(stretched.startSec, 40, job.jobId);
      assert.equal(stretched.endSec, 87, job.jobId);
      assert.ok(plan.durationTargetSec - plan.payoff.atSec >= 50, job.jobId);
      // Validator hiện tại vẫn proceed — bệnh không bị chặn ở tầng plan.
      assert.equal(validateDesignPlan(plan, brief).gate, "proceed", job.jobId);
      const gate = evaluateLongFormStretchGate(plan);
      assert.equal(gate.blocked, true, job.jobId);
      for (const code of [
        "SCENE_DURATION_STRETCHED",
        "PAYOFF_TAIL_STRETCHED",
        "COMMENT_PROMPT_GENERIC",
      ]) {
        assert.ok(gateCodes(plan).includes(code), `${job.jobId} thiếu ${code}: ${gateCodes(plan).join(",")}`);
      }
    }
  });

  it("thoại artifact scene 47s mật độ <1 từ/s: NARRATION_DENSITY_LOW cả hai job", () => {
    for (const job of JOBS) {
      const { plan } = plan90(job);
      const withNarration = structuredClone(plan);
      withNarration.scenes[13].narration = job.stretchedNarration;
      const issue = evaluateLongFormStretchGate(withNarration).issues.find(
        (i) => i.code === "NARRATION_DENSITY_LOW"
      );
      assert.ok(issue, `${job.jobId}: ${gateCodes(withNarration).join(",")}`);
      assert.match(issue.detail, /scene 13/);
    }
  });

  it("băng nổi vòng lặp Kiểm chứng lại + caption vỡ cụm bị cổng bắt", () => {
    const { plan } = plan90(JOBS[0]!);
    assert.ok(
      plan.scenes.filter((s: any) => /^Kiểm chứng lại/.test(s.objective)).length >= 5,
      plan.scenes.map((s: any) => s.objective).join(" | ")
    );
    assert.ok(gateCodes(plan).includes("CONTENT_CYCLE_REPEATED"), gateCodes(plan).join(","));
    // Cue vỡ cụm quan sát trên subtitles.srt artifact f57e29.
    for (const cue of ["Với mật độ", "Của nước lỏng.", "Nên băng"]) {
      assert.equal(isStretchedCaptionFragment(cue), true, cue);
    }
    for (const cue of ["Băng thì nổi", "Cá sống dưới lớp băng", "Vì sao băng nổi?"]) {
      assert.equal(isStretchedCaptionFragment(cue), false, cue);
    }
    const withArtifactCues = structuredClone(plan);
    withArtifactCues.scenes[1].captionCues = [
      { text: "So mật độ của băng" },
      { text: "Với mật độ" },
      { text: "Của nước lỏng." },
    ];
    assert.ok(
      gateCodes(withArtifactCues).includes("CAPTION_CUE_FRAGMENT"),
      gateCodes(withArtifactCues).join(",")
    );
  });

  it("QA hiện tại không publishable nhưng thiếu mã kéo giãn (lý do thêm cổng)", () => {
    for (const job of JOBS) {
      const { brief, plan } = plan90(job);
      const qa = buildQaReport({
        jobId: job.jobId,
        topicBrief: brief,
        designPlan: plan,
        designPlanValidation: validateDesignPlan(plan, brief),
        durationSec: 90,
        targetDurationSec: 90,
        audioStatus: { voiceUsed: true },
      } as any);
      assert.notEqual(qa.decision, "publishable", job.jobId);
      const codes = qa.issues.map((i: any) => i.code);
      assert.ok(codes.length > 0, `${job.jobId}: ${codes.join(",")}`); // comment prompt đã sửa ở builder nên mã này có thể vắng
      assert.ok(
        codes.some((c: string) => c.includes("BOTTOM_CAPTION_GENERIC_TOPIC")),
        `${job.jobId}: ${codes.join(",")}`
      );
      // GAP đã ghim: QA không gọi tên scene/đuôi kéo giãn hay vòng lặp.
      for (const code of ["SCENE_DURATION_STRETCHED", "PAYOFF_TAIL_STRETCHED", "CONTENT_CYCLE_REPEATED"]) {
        assert.ok(!codes.includes(code), `${job.jobId} QA đã có ${code} — nối cổng xong thì lật assert này`);
      }
    }
  });

  it("không chặn oan: plan 42s/8 scene + comment prompt gọi tên chủ đề thì qua cổng", () => {
    for (const job of JOBS) {
      const brief = job.brief();
      const plan: any = buildDesignPlan({
        brief,
        durationTargetSec: 42,
        formatOverride: "B_hook_board",
        sceneCount: 8,
        scriptHook: job.hook,
        audioMode: "voice_and_music",
      } as any);
      assert.ok(plan, job.jobId);
      const fixed = structuredClone(plan);
      const last = fixed.scenes[fixed.scenes.length - 1];
      last.captionCues = [
        { text: job.hook },
        { text: "Comment đáp án của bạn nhé" },
      ];
      fixed.captionPost = {
        ...fixed.captionPost,
        text: `${job.hook} Comment đáp án của bạn nhé!`,
      };
      const gate = evaluateLongFormStretchGate(fixed);
      assert.deepEqual(gate.issues, [], `${job.jobId}: ${JSON.stringify(gate.issues)}`);
      assert.equal(gate.blocked, false, job.jobId);
    }
  });
});
