import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  auditNarrationSegments,
  buildNarrationSegments,
  isPadSentence,
  narrationTextFromSegments,
  ScriptTooShortError,
  type NarrationClaimInput,
} from "./narrationScript.js";

/** Fixture kiểu gói GHI/COFER: claim verified đủ chữ cho 32s/5 cảnh. */
const COFER_CLAIMS: NarrationClaimInput[] = [
  {
    claimId: "claim_1",
    kind: "quantity",
    verifiability: "sourced",
    text: "Theo COFER của IMF, đô la Mỹ chiếm 56,70% dự trữ ngoại hối toàn cầu vào quý hai năm 2026.",
  },
  {
    claimId: "claim_2",
    kind: "comparison",
    verifiability: "sourced",
    text: "Euro đứng thứ hai với 20,60%, thấp hơn đô la tới hơn ba mươi sáu điểm phần trăm.",
  },
  {
    claimId: "claim_3",
    kind: "mechanism",
    verifiability: "sourced",
    text: "Tỷ trọng đô la giảm chậm vì ngân hàng trung ương đa dạng hóa sang vàng và các đồng tiền nhỏ hơn.",
  },
  {
    claimId: "claim_4",
    kind: "causal",
    verifiability: "sourced",
    text: "Hiệu ứng tỷ giá làm tỷ trọng thay đổi ngay cả khi lượng dự trữ nắm giữ không đổi.",
  },
  {
    claimId: "claim_5",
    kind: "quantity",
    verifiability: "sourced",
    text: "Vàng mua ròng của ngân hàng trung ương tăng mạnh trong ba năm liên tiếp gần đây.",
  },
];

describe("Scriptwriter narration thật từ TopicBrief.claims (issue #5)", () => {
  it("xuất narrationSegments[{sceneId,text,claimIds,estSec}] đạt 3 tiêu chí nghiệm thu", () => {
    const { segments, metrics } = buildNarrationSegments({
      claims: COFER_CLAIMS,
      durationTargetSec: 32,
      sceneCount: 5,
      language: "vi",
    });
    assert.equal(segments.length, 5);
    for (const [i, segment] of segments.entries()) {
      assert.equal(segment.sceneId, `scene_${i + 1}`);
      assert.ok(segment.text.length > 0, `scene ${i + 1} phải có lời`);
      assert.ok(segment.claimIds.length > 0, `scene ${i + 1} phải map claim`);
      assert.ok(segment.estSec > 0);
    }
    // Nghiệm thu đo được của issue #5.
    assert.ok(metrics.mappedRatio >= 0.9, `mappedRatio=${metrics.mappedRatio}`);
    assert.equal(metrics.padSentenceCount, 0);
    assert.ok(
      metrics.estDeviationRatio <= 0.1,
      `est=${metrics.estSec}s target=${metrics.targetSec}s lệch=${metrics.estDeviationRatio}`
    );
    // SRT/caption lấy từ đúng segments này nên cũng 0 câu pad.
    const srtText = narrationTextFromSegments(segments);
    assert.ok(!isPadSentence(srtText));
    assert.match(srtText, /56,70%/);
  });

  it("thiếu claim thì fail SCRIPT_TOO_SHORT, không pad self-help/meta", () => {
    assert.throws(
      () =>
        buildNarrationSegments({
          claims: [COFER_CLAIMS[0]!],
          durationTargetSec: 90,
          sceneCount: 15,
          language: "vi",
        }),
      (err: unknown) => {
        assert.ok(err instanceof ScriptTooShortError);
        assert.equal((err as ScriptTooShortError).code, "SCRIPT_TOO_SHORT");
        assert.equal((err as ScriptTooShortError).metrics.padSentenceCount, 0);
        return true;
      }
    );
  });

  it("claim unverifiable không lên lời thoại; câu pad trong claim bị loại", () => {
    const claims: NarrationClaimInput[] = [
      ...COFER_CLAIMS,
      {
        claimId: "claim_bad",
        verifiability: "unverifiable",
        text: "Đô la sẽ biến mất hoàn toàn vào năm sau theo tin đồn chưa kiểm chứng.",
      },
      {
        claimId: "claim_pad",
        verifiability: "sourced",
        text: "Tiếp theo, áp dụng ngay một bước nhỏ liên quan chủ đề này trong năm phút.",
      },
    ];
    const { segments, metrics } = buildNarrationSegments({
      claims,
      durationTargetSec: 32,
      sceneCount: 5,
      language: "vi",
    });
    const text = narrationTextFromSegments(segments);
    assert.ok(!text.includes("tin đồn"));
    assert.ok(!segments.some((s) => s.claimIds.includes("claim_bad")));
    assert.equal(metrics.padSentenceCount, 0);
  });

  it("audit bắt được segments pad/không map claim do caller khác đưa vào", () => {
    const metrics = auditNarrationSegments(
      [
        { sceneId: "scene_1", text: "Đô la chiếm 56,70% dự trữ.", claimIds: ["claim_1"], estSec: 2 },
        {
          sceneId: "scene_2",
          text: "Ghi lại kết quả, so sánh với cách cũ, rồi lặp lại ngày mai để tạo đà.",
          claimIds: [],
          estSec: 5,
        },
      ],
      32
    );
    assert.equal(metrics.padSentenceCount, 1);
    assert.ok(metrics.mappedRatio < 0.9);
    assert.equal(metrics.tooShort, true);
  });

  it("câu khung hook/payoff chỉ dùng khi gắn claimId verified", () => {
    const { segments } = buildNarrationSegments({
      claims: COFER_CLAIMS,
      durationTargetSec: 32,
      sceneCount: 5,
      language: "vi",
      framedSentences: [
        { text: "Vì sao đô la vẫn chiếm hơn một nửa dự trữ?", claimIds: ["claim_1"], position: "open" },
        { text: "Câu không nguồn này không được lên lời.", claimIds: ["claim_x"], position: "close" },
      ],
    });
    const text = narrationTextFromSegments(segments);
    assert.ok(text.startsWith("Vì sao đô la"));
    assert.ok(!text.includes("Câu không nguồn"));
  });
});
