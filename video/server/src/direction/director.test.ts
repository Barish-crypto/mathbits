import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  HOOK_MAX_SEC,
  cameraFor,
  directSequence,
  finalizeAfterAssets,
  maxShotsPerConcept,
  persistableSequence,
  reviewSequence,
  reviseFromQa,
  sequenceSummary,
  storyboardShotType,
} from "./director.js";
import { summarizeShotList, validateShotSpecs } from "./shotSpec.js";
import type { CreativeBrief, DirectedSequence, ShotAssetRef, ShotSpec } from "./types.js";

const CAFE_TEXT =
  "Nghe xàm nha — nhưng cafe mang đi rẻ đang phá ngày bạn theo cách này. Cafe mang đi mỗi ngày trông rẻ, nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích. Save lại trước khi gọi ly cafe tiếp theo.";

const CAFE_PHRASES = [
  { text: "Nghe xàm nha —", startSec: 0, endSec: 1.1 },
  { text: "nhưng cafe mang đi rẻ đang phá ngày bạn theo cách này.", startSec: 1.2, endSec: 4.4 },
  { text: "Cafe mang đi mỗi ngày trông rẻ,", startSec: 4.6, endSec: 6.6 },
  { text: "nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích.", startSec: 6.7, endSec: 11.2 },
  { text: "Save lại trước khi gọi ly cafe tiếp theo.", startSec: 11.5, endSec: 15.2 },
];

/** Evenly spaced fake word timings inside each phrase, 40 ms gaps between words. */
function wordsFromPhrases(phrases: typeof CAFE_PHRASES): NonNullable<CreativeBrief["words"]> {
  return phrases.flatMap((p) => {
    const ws = p.text.split(/\s+/).filter((w) => w && !/^[—–-]+$/.test(w));
    const step = (p.endSec - p.startSec) / ws.length;
    return ws.map((w, k) => ({ text: w, startSec: p.startSec + k * step, endSec: p.startSec + (k + 1) * step - 0.04 }));
  });
}

function cafeBrief(extra: Partial<CreativeBrief> = {}): CreativeBrief {
  return {
    topic: "cafe mang đi rẻ",
    language: "vi",
    brandId: "xam-nhung-co-tam",
    durationSec: 15.2,
    spokenText: CAFE_TEXT,
    phrases: CAFE_PHRASES,
    ...extra,
  };
}

const SALARY_TEXT =
  "Chia lương kiểu không hoàn hảo nhưng giữ được tiền. Nhận lương xong, chuyển ngay hai mươi phần trăm vào tài khoản tiết kiệm. " +
  "Năm mươi phần trăm cho tiền nhà, ăn uống và đi lại. Ba mươi phần trăm còn lại để tiêu cho bản thân mà không thấy tội lỗi. " +
  "Đừng đợi cuối tháng mới tính. Ghi lại từng khoản chi trong một tuần, bạn sẽ thấy tiền đi đâu. " +
  "Lưu lại để tháng sau thử chia lương theo cách này.";

function salaryBrief(): CreativeBrief {
  return { topic: "chia lương", language: "vi", durationSec: 50, spokenText: SALARY_TEXT };
}

function assertTiles(seq: DirectedSequence): void {
  const shots = seq.shots;
  assert.equal(shots[0]!.startSec, 0);
  for (let i = 1; i < shots.length; i++) {
    assert.ok(Math.abs(shots[i]!.startSec - (shots[i - 1]!.startSec + shots[i - 1]!.durationSec)) < 1e-6, `gap before ${shots[i]!.shotId}`);
  }
  const last = shots[shots.length - 1]!;
  assert.ok(Math.abs(last.startSec + last.durationSec - seq.totalSec) < 1e-6, "end equals totalSec");
}

function assertNoRun(shots: ShotSpec[], field: "shotType" | "cameraMovement", maxRun: number): void {
  let run = 1;
  for (let i = 1; i < shots.length; i++) {
    run = shots[i]![field] === shots[i - 1]![field] ? run + 1 : 1;
    assert.ok(run <= maxRun, `${field} "${shots[i]![field]}" repeated ${run}x at ${shots[i]!.shotId}`);
  }
}

function assertReframesOnly(seq: DirectedSequence): void {
  seq.shots.forEach((s, i) => {
    for (const ref of s.continuityReferences) {
      const j = seq.shots.findIndex((x) => x.shotId === ref);
      assert.ok(j >= 0 && j < i, `${s.shotId} references earlier shot`);
      const r = seq.shots[j]!;
      assert.equal(r.segmentId, s.segmentId, "reframe stays in its narration segment");
      assert.equal(r.visualConcept?.key, s.visualConcept?.key, "reframe reuses the same concept");
      assert.ok(s.focalLengthMm > r.focalLengthMm, "reframe is tighter");
      assert.ok(s.renderingInstructions?.includes(`reframe_of:${ref}`));
    }
  });
}

function photo(id: string, extra: Partial<ShotAssetRef> = {}): ShotAssetRef {
  return { assetId: id, localPath: `C:/tmp/${id}.jpg`, provider: "pexels", kind: "photo", metadataText: "coffee", width: 1600, height: 1067, ...extra };
}

function withAssets(seq: DirectedSequence): DirectedSequence {
  const copy = structuredClone(seq);
  copy.shots = copy.shots.map((s, i) => ({
    ...s,
    visualAssets: [photo(`pexels:${100 + i}`, { dHash: (i % 16).toString(16).repeat(16) })],
    alignment: { score: 0.7, method: "lexical_metadata", matchedTerms: ["coffee"], contradictions: [], confidence: "high" },
  }));
  return copy;
}

describe("director: cafe 15s brand script", () => {
  const seq = directSequence(cafeBrief(), { jobId: "job-cafe" });

  it("plans ≥5 shots that validate with no errors and tile the duration exactly", () => {
    assert.ok(seq.shots.length >= 5, `got ${seq.shots.length} shots`);
    assert.ok(seq.shots.length <= Math.ceil(15.2 / 1.6));
    const errors = validateShotSpecs(seq.shots, { totalSec: 15.2 }).filter((x) => x.severity === "error");
    assert.deepEqual(errors, []);
    assertTiles(seq);
    assert.equal(seq.version, "m30.1");
    assert.equal(seq.jobId, "job-cafe");
    assert.equal(seq.approved, false);
  });

  it("varies shot types and movements (never 3 in a row; not even 2 in a row)", () => {
    assertNoRun(seq.shots, "shotType", 1);
    assertNoRun(seq.shots, "cameraMovement", 1);
    assert.ok(new Set(seq.shots.map((s) => s.shotType)).size >= 4);
    assert.ok(new Set(seq.shots.map((s) => s.cameraMovement)).size >= 4);
  });

  it("keeps the hook tight and ends on payoff/cta", () => {
    assert.equal(seq.shots[0]!.narrativePurpose, "hook");
    assert.ok(seq.shots[0]!.durationSec <= HOOK_MAX_SEC, `hook ${seq.shots[0]!.durationSec}s`);
    assert.notEqual(seq.shots[0]!.cameraMovement, "static");
    assert.ok(seq.shots.some((s) => s.narrativePurpose === "payoff"));
    assert.equal(seq.shots[seq.shots.length - 1]!.narrativePurpose, "cta");
    for (const s of seq.shots.filter((x) => x.narrativePurpose === "payoff")) assert.ok(s.durationSec >= 1.2);
  });

  it("uses continuityReferences only on deliberate reframes", () => {
    assertReframesOnly(seq);
  });

  it("gives every shot an honest 2D camera path and the reel style", () => {
    for (const s of seq.shots) {
      assert.ok(s.camera, `${s.shotId} camera`);
      assert.notEqual(s.camera!.motionClass, "true_3d");
      assert.equal(s.camera!.movement, s.cameraMovement);
      assert.ok(s.camera!.keyframes.length >= 2);
      assert.equal(s.lighting, seq.style.id);
      assert.deepEqual(s.colorPalette, seq.style.palette);
      assert.equal(s.productionMode, "2d_composition");
      assert.ok(s.visualConcept, `${s.shotId} concept`);
      assert.equal(s.subject, s.visualConcept!.subject);
    }
  });

  it("records the style rule in the approach and leaves no unresolved hook/hold notes", () => {
    assert.match(seq.approach, /spending_cafe/);
    const open = seq.notes.filter((n) => !n.message.startsWith("auto-fixed"));
    assert.ok(!open.some((n) => n.kind === "flat_hook" || n.kind === "repeated_camera" || n.kind === "repeated_composition"), JSON.stringify(open));
    const summary = summarizeShotList(seq.shots);
    assert.equal(summary.split("\n").length, seq.shots.length);
  });

  it("snaps cuts to word gaps when word timings are present and stays valid", () => {
    const withWords = directSequence(cafeBrief({ words: wordsFromPhrases(CAFE_PHRASES) }));
    assert.deepEqual(validateShotSpecs(withWords.shots, { totalSec: 15.2 }).filter((x) => x.severity === "error"), []);
    assertTiles(withWords);
    assert.ok(withWords.shots[0]!.durationSec <= HOOK_MAX_SEC);
  });

  it("respects maxShots", () => {
    const small = directSequence(cafeBrief(), { maxShots: 4 });
    assert.ok(small.shots.length <= 4 && small.shots.length >= 1);
    assertTiles(small);
  });

  it("rejects an empty brief with a clear message", () => {
    assert.throws(() => directSequence(cafeBrief({ durationSec: 0 })), /durationSec/);
    assert.throws(() => directSequence(cafeBrief({ spokenText: " " })), /spokenText/);
  });
});

describe("director: 50s salary-split script", () => {
  const seq = directSequence(salaryBrief());

  it("picks budgeting concepts, never chia seeds", () => {
    const subjects = seq.shots.map((s) => `${s.subject} ${s.visualConcept?.key}`.toLowerCase());
    assert.ok(subjects.every((s) => !/chia|seed/.test(s)), subjects.join(" | "));
    const budgeting = subjects.filter((s) => /salary|budget|saving|cash|money|bank|chart|paycheck|expense|notes|calculator|save/.test(s));
    assert.ok(budgeting.length >= Math.ceil(seq.shots.length / 2), subjects.join(" | "));
  });

  it("stays valid, capped at 16 shots, with deliberate reframes for single-concept long beats", () => {
    assert.ok(seq.shots.length <= 16 && seq.shots.length >= 12);
    assert.deepEqual(validateShotSpecs(seq.shots, { totalSec: 50 }).filter((x) => x.severity === "error"), []);
    assertTiles(seq);
    assertNoRun(seq.shots, "shotType", 2);
    assertNoRun(seq.shots, "cameraMovement", 2);
    assertReframesOnly(seq);
    assert.ok(seq.shots.some((s) => s.continuityReferences.length === 1), "at least one deliberate reframe");
    assert.equal(seq.style.id, "documentary");
  });
});

describe("director: concept variety (job-free-1796649203215)", () => {
  const RULE24_PHRASES = [
    { text: "Câu hỏi nhanh: bạn đang dùng Rule 24 sai chỗ nào?", startSec: 0, endSec: 3.4 },
    { text: "Hãy thử áp dụng Quy tắc 24 giờ trước", startSec: 3.5, endSec: 6 },
    { text: "khi mua bất cứ thứ gì bạn nghĩ là cần gấp.", startSec: 6.1, endSec: 8.8 },
    { text: "Khi có nhu cầu mua sắm, hãy đợi 24 giờ và xem xét lại.", startSec: 8.9, endSec: 12.6 },
    { text: "Hãy thử ngay và kiểm soát chi tiêu của bạn!", startSec: 12.7, endSec: 15.6 },
  ];
  const seq = directSequence({
    topic: "Rule 24 giờ trước khi mua đồ cần gấp",
    language: "vi",
    durationSec: 15.6,
    spokenText: RULE24_PHRASES.map((p) => p.text).join(" "),
    phrases: RULE24_PHRASES,
  });

  it(`never pulls more than ${maxShotsPerConcept(7)} new photos of one concept in a short reel`, () => {
    const fresh = seq.shots.filter((s) => s.continuityReferences.length === 0);
    const counts = new Map<string, number>();
    for (const s of fresh) counts.set(s.visualConcept?.key ?? "", (counts.get(s.visualConcept?.key ?? "") ?? 0) + 1);
    const cap = maxShotsPerConcept(seq.shots.length);
    for (const [key, n] of counts) assert.ok(n <= cap, `${key} used ${n}× (cap ${cap}): ${seq.shots.map((s) => s.visualConcept?.key).join(",")}`);
    assertReframesOnly(seq);
    assertTiles(seq);
  });

  it("a split hook beat leads with its literal concept (clock), not 'question'", () => {
    assert.equal(seq.shots[0]!.visualConcept?.key, "wait_24h");
  });

  it("a symbolic-only hook opens on the topic's literal subject, not a stock 'curious person'", () => {
    const hook = directSequence({
      topic: "Rule 24 giờ trước khi mua đồ cần gấp",
      language: "vi",
      durationSec: 15,
      spokenText: "Câu hỏi nhanh: bạn đang sai chỗ nào? Khi có nhu cầu mua sắm, hãy đợi một ngày. Lưu lại nhé.",
    });
    const first = hook.shots[0]!.visualConcept!;
    assert.equal(first.literal, true, `${first.key} ${first.subject}`);
    assert.notEqual(first.key, "question");
  });

  it("the closing shot keeps moving into its last frame (no eased stop → dead tail)", () => {
    const last = seq.shots[seq.shots.length - 1]!;
    assert.notEqual(last.cameraMovement, "static");
    assert.equal(last.camera!.keyframes.at(-1)!.easing, "linear");
    assert.ok(seq.shots.slice(0, -1).every((s) => s.camera!.keyframes.at(-1)!.easing !== "linear" || s.cameraMovement === "static"));
    const still = { ...last, cameraMovement: "static" as const };
    assert.deepEqual(cameraFor(still, true).keyframes, cameraFor(still, false).keyframes);
  });

  it("maxShotsPerConcept scales with reel length", () => {
    assert.equal(maxShotsPerConcept(7), 2);
    assert.equal(maxShotsPerConcept(16), 4);
  });
});

describe("storyboard hints", () => {
  it("maps StoryboardAgent shot strings", () => {
    assert.equal(storyboardShotType("Close-up"), "close_up");
    assert.equal(storyboardShotType("ECU"), "extreme_close_up");
    assert.equal(storyboardShotType("wide shot"), "wide");
    assert.equal(storyboardShotType("medium_close_up"), "medium_close_up");
    assert.equal(storyboardShotType("dutch tilt"), undefined);
    assert.equal(storyboardShotType(undefined), undefined);
  });

  it("only breaks ties between the purpose's candidate types", () => {
    const plain = directSequence(cafeBrief());
    const ctxShot = plain.shots.find((s) => s.narrativePurpose === "context")!;
    assert.equal(ctxShot.shotType, "establishing");
    const hinted = directSequence(cafeBrief({ storyboard: [{ sceneNumber: 2, shotType: "wide" }] }));
    assert.equal(hinted.shots.find((s) => s.narrativePurpose === "context")!.shotType, "wide");
    const ignored = directSequence(cafeBrief({ storyboard: [{ sceneNumber: 2, shotType: "macro" }] }));
    assert.equal(ignored.shots.find((s) => s.narrativePurpose === "context")!.shotType, "establishing");
  });
});

describe("reviewSequence", () => {
  const seq = directSequence(cafeBrief());

  it("detects injected repeated shot types and camera moves", () => {
    const bad = structuredClone(seq);
    bad.shots[3] = { ...bad.shots[3]!, shotType: bad.shots[2]!.shotType, cameraMovement: bad.shots[2]!.cameraMovement };
    const notes = reviewSequence(bad);
    assert.ok(notes.some((n) => n.kind === "repeated_composition" && n.shotId === bad.shots[3]!.shotId && n.action === "change_shot_type"));
    assert.ok(notes.some((n) => n.kind === "repeated_camera" && n.shotId === bad.shots[3]!.shotId && n.action === "change_camera"));
  });

  it("detects a flat hook, long holds, style drift and a missing payoff", () => {
    const bad = structuredClone(seq);
    bad.shots[0] = { ...bad.shots[0]!, cameraMovement: "static", durationSec: 3.6 };
    bad.shots[2] = { ...bad.shots[2]!, lighting: "low_key" };
    bad.shots = bad.shots.map((s) => ({ ...s, narrativePurpose: s.narrativePurpose === "payoff" || s.narrativePurpose === "cta" ? "explanation" : s.narrativePurpose }));
    const notes = reviewSequence(bad);
    const kinds = notes.map((n) => `${n.kind}:${n.action}`);
    assert.ok(kinds.includes("flat_hook:split_shot"));
    assert.ok(kinds.includes("flat_hook:change_camera"));
    assert.ok(kinds.includes("too_long_hold:split_shot"));
    assert.ok(notes.some((n) => n.kind === "style_drift" && n.shotId === bad.shots[2]!.shotId));
    assert.ok(kinds.includes("weak_payoff:none"));
  });

  it("detects monotone rhythm", () => {
    const flat = structuredClone(seq);
    const d = flat.totalSec / flat.shots.length;
    flat.shots = flat.shots.map((s, i) => ({ ...s, startSec: i * d, durationSec: d }));
    assert.ok(reviewSequence(flat).some((n) => n.kind === "monotone_rhythm"));
  });

  it("only checks alignment/diversity after assets, and flags unintended reuse", () => {
    assert.ok(!reviewSequence(seq).some((n) => n.kind === "weak_alignment" || n.kind === "repeated_asset"));
    const assets = withAssets(seq);
    assert.ok(!reviewSequence(assets).some((n) => n.kind === "weak_alignment" || n.kind === "repeated_asset"));
    assets.shots[4]!.visualAssets = [{ ...assets.shots[1]!.visualAssets[0]! }];
    const notes = reviewSequence(assets);
    assert.ok(notes.some((n) => n.kind === "repeated_asset" && n.shotId === assets.shots[4]!.shotId && n.action === "replace_asset"));
  });
});

describe("finalizeAfterAssets", () => {
  const seq = directSequence(cafeBrief());

  it("assigns production modes, approves clean sequences and does not mutate the input", () => {
    const before = JSON.stringify(seq);
    const final = finalizeAfterAssets(withAssets(seq), { hasStock: true, proceduralAvailable: false });
    assert.equal(JSON.stringify(seq), before);
    assert.notEqual(final, seq);
    assert.equal(final.approved, true);
    assert.ok(final.notes.some((n) => n.kind === "approved"));
    for (const s of final.shots) {
      const close = ["close_up", "extreme_close_up", "macro"].includes(s.shotType);
      const layered = ["extreme_wide", "wide", "establishing", "medium", "tracking"].includes(s.shotType);
      assert.equal(s.productionMode, close ? "2d_composition" : layered ? "2_5d_layered" : "2d_composition", s.shotId);
      assert.deepEqual(s.camera, seq.shots.find((x) => x.shotId === s.shotId)!.camera, "camera unchanged");
    }
  });

  it("blocks approval on contradicted assets and uses procedural when available", () => {
    const assets = withAssets(seq);
    assets.shots[2]!.alignment = { score: 0.1, method: "lexical_metadata", matchedTerms: [], contradictions: ["chia seeds"], confidence: "uncertain" };
    const final = finalizeAfterAssets(assets, { hasStock: true, proceduralAvailable: true });
    assert.equal(final.approved, false);
    assert.equal(final.shots[2]!.productionMode, "procedural_3d");
    assert.ok(final.notes.some((n) => n.kind === "weak_alignment" && n.shotId === assets.shots[2]!.shotId && n.action === "replace_asset"));
    assert.ok(final.notes.some((n) => /lexical metadata/.test(n.message)));
  });

  it("falls back to 2d_composition for shots without assets", () => {
    const final = finalizeAfterAssets(seq, { hasStock: false, proceduralAvailable: false });
    assert.ok(final.shots.every((s) => s.productionMode === "2d_composition"));
  });
});

describe("reviseFromQa", () => {
  const seq = finalizeAfterAssets(withAssets(directSequence(cafeBrief())), { hasStock: true, proceduralAvailable: false });
  const req = (shotId: string, action: "replace_asset" | "change_camera" | "regrade" | "rerender" | "retime" | "change_transition") =>
    ({ shotId, action, component: "camera" as const, reason: "test", findingIds: [`f:${shotId}`] });

  it("changes only the requested shots for camera/regrade/asset/rerender", () => {
    const before = JSON.stringify(seq);
    const ids = seq.shots.map((s) => s.shotId);
    const { sequence, changedShotIds, assetReplacements } = reviseFromQa(seq, [
      req(ids[1]!, "change_camera"),
      req(ids[3]!, "regrade"),
      req(ids[4]!, "replace_asset"),
      req(ids[5]!, "rerender"),
    ]);
    assert.equal(JSON.stringify(seq), before, "input not mutated");
    assert.deepEqual(changedShotIds, [ids[1], ids[3], ids[4], ids[5]]);
    assert.deepEqual(assetReplacements, [ids[4]]);
    assert.equal(sequence.revisions, seq.revisions + 1);
    assert.equal(sequence.approved, false);

    const s1 = sequence.shots[1]!;
    assert.notEqual(s1.cameraMovement, seq.shots[1]!.cameraMovement);
    assert.notEqual(s1.cameraMovement, "static");
    assert.notEqual(s1.cameraMovement, seq.shots[0]!.cameraMovement);
    assert.notEqual(s1.cameraMovement, seq.shots[2]!.cameraMovement);
    assert.equal(s1.camera!.movement, s1.cameraMovement);
    assert.ok(sequence.shots[3]!.renderingInstructions!.includes("grade_intensity:0.8"));
    const s4 = sequence.shots[4]!;
    assert.deepEqual(s4.visualAssets, []);
    assert.ok(s4.renderingInstructions!.includes(`exclude_asset:${seq.shots[4]!.visualAssets[0]!.assetId}`));
    assert.deepEqual(sequence.shots[5], seq.shots[5]);

    const untouched = [0, 2, 5, 6].filter((i) => i < ids.length);
    for (const i of untouched) assert.deepEqual(sequence.shots[i], seq.shots[i], ids[i]);
    assertTiles(sequence);
  });

  it("retime shortens by ≤20%, gives time to neighbours only and keeps totals exact", () => {
    const k = 3;
    const target = seq.shots[k]!;
    const { sequence, changedShotIds } = reviseFromQa(seq, [req(target.shotId, "retime")]);
    const after = sequence.shots[k]!;
    assert.ok(after.durationSec < target.durationSec);
    assert.ok(after.durationSec >= target.durationSec * 0.8 - 1e-6);
    assertTiles(sequence);
    assert.deepEqual(changedShotIds, [seq.shots[k - 1]!.shotId, target.shotId, seq.shots[k + 1]!.shotId]);
    sequence.shots.forEach((s, i) => {
      if (Math.abs(i - k) > 1) assert.deepEqual(s, seq.shots[i]);
    });
    assert.ok(Math.abs(sequence.shots.reduce((a, s) => a + s.durationSec, 0) - seq.totalSec) < 1e-6);
  });

  it("global rerender marks every shot without changing specs", () => {
    const { sequence, changedShotIds } = reviseFromQa(seq, [req("*", "rerender")]);
    assert.equal(changedShotIds.length, seq.shots.length);
    assert.deepEqual(sequence.shots, seq.shots);
  });
});

describe("persistence and summary", () => {
  const seq = directSequence(cafeBrief());

  it("persistableSequence round-trips through JSON", () => {
    const p = persistableSequence(seq);
    assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
    assert.equal(p.shots.length, seq.shots.length);
  });

  it("sequenceSummary counts motion classes, modes and transitions", () => {
    const sum = sequenceSummary(seq);
    assert.equal(sum.shots, seq.shots.length);
    assert.equal(sum.segments, seq.segments.length);
    assert.equal(sum.style, seq.style.id);
    assert.equal(sum.approach, seq.approach);
    assert.equal(sum.motionClassCounts.true_3d, undefined);
    assert.equal(Object.values(sum.motionClassCounts).reduce((a, b) => a + (b ?? 0), 0), seq.shots.length);
    assert.equal(sum.productionModeCounts["2d_composition"], seq.shots.length);
    assert.equal(Object.values(sum.transitions).reduce((a, b) => a + (b ?? 0), 0), seq.shots.length - 1);
    assert.ok(Array.isArray(sum.notes));
  });
});
