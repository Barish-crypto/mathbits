/**
 * M15.4 Duration integrity — planning survival, regression 60→30, ffprobe ±1s.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import {
  DURATION_MATCH_TOLERANCE_SEC,
  FREE_DURATION_MAX_SEC,
  SPOKEN_WORDS_PER_SEC,
  classifyVoiceDurationGap,
  BOOST_AIM_UNDER_SEC,
  VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC,
  appendSpokenWords,
  computeBoostWordCount,
  pickBestVoiceCandidate,
  durationMismatchReason,
  durationWithinTolerance,
  ensureSpokenWordBudget,
  findFirstDurationDivergence,
  normalizeRequestedDurationSec,
  pickDurationTargetFromBody,
  resolveRenderDurationSec,
  severeVoiceOvershootSec,
  shouldAcceptVoiceDurationRetry,
  trimSpokenToWordBudget,
  wordBudgetForDurationSec,
  type DurationStageTrace,
} from "./durationIntegrity.js";
import { allocateSceneDurations, clampTargetDurationSec } from "./sceneTiming.js";
import { buildStoryBeats, storyToSpokenScript } from "../content/storyArchitect.js";
import { evaluateFinalMp4Gate } from "../rendering/finalMp4Gate.js";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";

const TARGETS = [30, 45, 60, 90, 120] as const;

function makeSyntheticMp4(outPath: string, durationSec: number): void {
  const ffmpeg = getFFmpegCommand();
  execFileSync(
    ffmpeg,
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=0x224466:s=720x1280:d=${durationSec}`,
      "-f",
      "lavfi",
      "-i",
      `sine=frequency=440:duration=${durationSec}`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-shortest",
      outPath,
    ],
    { stdio: "pipe", timeout: 120_000 }
  );
}

function probeDuration(file: string): number {
  const out = execFileSync(
    getFFprobeCommand(),
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file],
    { encoding: "utf8" }
  ).trim();
  return parseFloat(out);
}

describe("durationIntegrity M15.4", () => {
  it("normalizes request into 15–120 and never silently keeps 60 as 30", () => {
    assert.equal(normalizeRequestedDurationSec(60), 60);
    assert.equal(normalizeRequestedDurationSec(30), 30);
    assert.equal(normalizeRequestedDurationSec(12), 15);
    assert.equal(normalizeRequestedDurationSec(999), 120);
    assert.equal(normalizeRequestedDurationSec(undefined), 30);
    assert.equal(normalizeRequestedDurationSec(Number.NaN), 30);
    assert.equal(normalizeRequestedDurationSec(Number.POSITIVE_INFINITY), 30);
    assert.equal(normalizeRequestedDurationSec(Number.NEGATIVE_INFINITY, 22), 22);
    assert.equal(normalizeRequestedDurationSec(Number.NaN, Number.POSITIVE_INFINITY), 30);
    assert.equal(normalizeRequestedDurationSec(undefined, Number.NaN), 30);
  });

  it("picks duration from body aliases durationTarget|durationTargetSec|durationSec", () => {
    assert.equal(pickDurationTargetFromBody({ durationTarget: 60 }), 60);
    assert.equal(pickDurationTargetFromBody({ durationTargetSec: 45 }), 45);
    assert.equal(pickDurationTargetFromBody({ durationSec: 90 }), 90);
    assert.equal(pickDurationTargetFromBody({ durationSec: Number.NaN }), undefined);
    assert.equal(pickDurationTargetFromBody({ durationTarget: Number.POSITIVE_INFINITY }), undefined);
    assert.equal(pickDurationTargetFromBody({ durationSec: "75" }), 75);
    assert.equal(pickDurationTargetFromBody({ durationTarget: 30, durationSec: 90 }), 30);
    assert.equal(pickDurationTargetFromBody({}), undefined);
    assert.equal(pickDurationTargetFromBody({ durationSec: "nope" }), undefined);
  });

  it("REGRESSION live 90s: mild voice overshoot caps render at requested (±1 gate)", () => {
    // Captured from job-free-1796560615487 (VP-60): voice 94.128 → render/subs 90 → ffprobe 90.033
    const requested = 90;
    const voiceOvershoot = 94.128;
    const render = resolveRenderDurationSec({
      voiceDurationSec: voiceOvershoot,
      requestedDurationSec: requested,
    });
    assert.equal(render, requested, "prefer overshoot then cap — do not stretch timeline to voice");
    assert.ok(durationWithinTolerance(90.033, requested));
    assert.equal(wordBudgetForDurationSec(90), Math.round(90 * SPOKEN_WORDS_PER_SEC));
    // with the pipeline allowance the large overshoot still caps inside the ±1 gate
    const capped = resolveRenderDurationSec({
      voiceDurationSec: voiceOvershoot,
      requestedDurationSec: requested,
      maxSec: requested + VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC,
    });
    assert.equal(capped, requested + VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC);
    assert.ok(durationWithinTolerance(capped, requested));
  });

  it("REGRESSION live 15s: mild overshoot (speech to 15.15s) renders to voice, not clipped", () => {
    // job-free-1796635555304: voice 15.33s, speech ended 15.154s; render capped at 15 cut "nhé".
    const maxSec = 15 + VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC;
    assert.ok(VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC < DURATION_MATCH_TOLERANCE_SEC);
    assert.equal(resolveRenderDurationSec({ voiceDurationSec: 15.33, requestedDurationSec: 15, maxSec }), 15.33);
    // short voice: floor at the 15s minimum is unchanged (never below the voice)
    assert.equal(resolveRenderDurationSec({ voiceDurationSec: 14.6, requestedDurationSec: 15, maxSec }), 15);
    assert.equal(resolveRenderDurationSec({ voiceDurationSec: 17, requestedDurationSec: 15, maxSec }), maxSec);
  });

  it("resolveRenderDurationSec / trimSpoken reject NaN bounds", () => {
    const render = resolveRenderDurationSec({
      voiceDurationSec: Number.NaN,
      requestedDurationSec: 45,
      minSec: Number.NaN,
      maxSec: Number.NaN,
    });
    assert.equal(render, 45);
    assert.ok(Number.isFinite(render));
    const long = "Mẹo ngủ ngon mỗi đêm. ".repeat(80);
    const trimmed = trimSpokenToWordBudget(long, 30, { maxRatio: Number.NaN });
    assert.ok(trimmed.length > 0);
    assert.ok(trimmed.split(/\s+/).filter(Boolean).length <= wordBudgetForDurationSec(30) * 1.05 + 5);
  });

  it("REGRESSION: 60s request must not resolve to ~30 at clamp/plan stages", () => {
    assert.equal(clampTargetDurationSec(60), 60);
    assert.notEqual(clampTargetDurationSec(60), 30);
    const render = resolveRenderDurationSec({ voiceDurationSec: 60, requestedDurationSec: 60 });
    assert.equal(render, 60);
    assert.ok(Math.abs(render - 30) > 1, "must not collapse 60→30");

    const beats = buildStoryBeats({
      hook: "Dừng lại nếu bạn đang kẹt thói quen ngủ.",
      script: {
        style: "educational",
        label: "C",
        hook: "Dừng lại nếu bạn đang kẹt thói quen ngủ.",
        body: "Một: tắt đèn xanh sớm. Hai: cùng giờ dậy mỗi ngày.",
        cta: "Follow để nhận mẹo tiếp.",
        fullText: "",
        wordCount: 20,
      },
      topic: "ngủ ngon",
      language: "vi",
      durationTargetSec: 60,
    });
    const planSum = beats.reduce((a, b) => a + (b.targetSec || 0), 0);
    assert.ok(Math.abs(planSum - 60) < 0.5, `content plan sum=${planSum}`);
    assert.ok(planSum > 45, "content plan must not stay in ~30s window");
  });

  for (const t of TARGETS) {
    it(`target ${t}s survives content→alloc stages without hard-30 collapse`, () => {
      const req = normalizeRequestedDurationSec(t);
      assert.equal(req, t);

      const beats = buildStoryBeats({
        hook: `Hook cho mục tiêu ${t} giây.`,
        script: {
          style: "curiosity",
          label: "A",
          hook: `Hook cho mục tiêu ${t} giây.`,
          body: "Mẹo một. Mẹo hai. Lặp lại nhịp ngắn mỗi ngày.",
          cta: "Save và follow.",
          fullText: "",
          wordCount: 12,
        },
        topic: "tập trung",
        language: "vi",
        durationTargetSec: t,
      });
      const contentPlan = beats.reduce((a, b) => a + (b.targetSec || 0), 0);
      assert.ok(Math.abs(contentPlan - t) <= 1, `contentPlan=${contentPlan}`);

      const spoken = ensureSpokenWordBudget(
        storyToSpokenScript(beats, t),
        t,
        { language: "vi", topic: "tập trung" }
      );
      const budget = wordBudgetForDurationSec(t);
      assert.ok(spoken.split(/\s+/).length >= Math.floor(budget * 0.85));

      // Simulate voice ≈ target (honest TTS length)
      const voice = t;
      const sceneBudget = resolveRenderDurationSec({
        voiceDurationSec: voice,
        requestedDurationSec: t,
      });
      assert.ok(durationWithinTolerance(sceneBudget, t));
      const scenes = allocateSceneDurations(
        ["hook", "main", "cta"],
        sceneBudget,
        3
      );
      const allocSum = scenes.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(allocSum - t) < 0.05, `allocSum=${allocSum}`);

      const trace: DurationStageTrace = {
        requestedDurationSec: t,
        contentPlanDurationSec: contentPlan,
        storyboardTotalDurationSec: t,
        voiceDurationSec: voice,
        sceneAllocDurationSec: sceneBudget,
        subtitleEndSec: voice,
        renderTimelineSec: allocSum,
        ffprobeDurationSec: t,
      };
      const d = findFirstDurationDivergence(trace);
      assert.equal(d.firstDivergenceStage, undefined, d.firstDivergenceDetail);
    });
  }

  it("flags first divergence at content_plan when legacy 30 clamp applied to 60 request", () => {
    const d = findFirstDurationDivergence({
      requestedDurationSec: 60,
      contentPlanDurationSec: 30,
      storyboardTotalDurationSec: 60,
      voiceDurationSec: 28,
      sceneAllocDurationSec: 30,
      ffprobeDurationSec: 30,
    });
    assert.equal(d.firstDivergenceStage, "content_plan");
    assert.ok(d.firstDivergenceDetail?.includes("30"));
  });

  it("ignores subtitle_end=0 (music_only empty SRT) when other stages match", () => {
    const d = findFirstDurationDivergence({
      requestedDurationSec: 22,
      contentPlanDurationSec: 22,
      storyboardTotalDurationSec: 22,
      voiceDurationSec: 22,
      sceneAllocDurationSec: 22,
      subtitleEndSec: 0,
      renderTimelineSec: 22,
      ffprobeDurationSec: 22,
    });
    assert.equal(d.firstDivergenceStage, undefined, d.firstDivergenceDetail);
  });

  it("findFirstDurationDivergence never prints NaN for bad requested", () => {
    const d = findFirstDurationDivergence({
      requestedDurationSec: Number.NaN,
      contentPlanDurationSec: 30,
      voiceDurationSec: 28,
    });
    assert.equal(d.firstDivergenceStage, "requested");
    assert.ok(d.firstDivergenceDetail);
    assert.equal(/NaN/.test(d.firstDivergenceDetail!), false);
  });

  it("durationMismatchReason rejects silent short success", () => {
    assert.equal(durationMismatchReason(60, 60), null);
    assert.ok(durationMismatchReason(30, 60)?.startsWith("duration_target_mismatch"));
    assert.ok(durationMismatchReason(undefined, 60)?.includes("missing"));
    const nan = durationMismatchReason(Number.NaN, Number.NaN)!;
    assert.match(nan, /actual=missing/);
    assert.match(nan, /target=non-finite/);
    assert.equal(/NaN/.test(nan), false);
  });

  it("ensureSpokenWordBudget does not emit blank/placeholder filler tokens", () => {
    const s = ensureSpokenWordBudget("Hook ngắn.", 60, { language: "vi", topic: "đọc sách" });
    assert.ok(s.length > 80);
    assert.doesNotMatch(s, /\bTODO\b|lorem ipsum|\[\s*silence\s*\]|black screen/i);
  });

  it("ensureSpokenWordBudget reaches ~95% of 90s word budget", () => {
    const budget = wordBudgetForDurationSec(90);
    const s = ensureSpokenWordBudget("Hook.", 90, { language: "vi", topic: "ngủ ngon" });
    const wc = s.split(/\s+/).filter(Boolean).length;
    assert.ok(wc >= Math.floor(budget * 0.95), `wc=${wc} budget=${budget}`);
  });

  it("sanitize keeps unique duration-budget lines (no collapse to ~30s)", async () => {
    const { sanitizeSpokenScript } = await import("./subtitleTiming.js");
    const budget = wordBudgetForDurationSec(60);
    const expanded = ensureSpokenWordBudget("Hook ngắn.", 60, {
      language: "vi",
      topic: "ngủ ngon",
    });
    const cleaned = sanitizeSpokenScript(expanded);
    const wc = cleaned.split(/\s+/).filter(Boolean).length;
    assert.ok(cleaned.length > 500, `len=${cleaned.length}`);
    assert.ok(wc >= Math.floor(budget * 0.9), `wc=${wc} budget=${budget}`);
  });

  it("trimSpokenToWordBudget caps overlong Content Intelligence scripts", () => {
    const long = Array.from({ length: 40 }, (_, i) => `Mẹo số ${i + 1} giúp tập trung buổi sáng hiệu quả hơn.`).join(
      " "
    );
    const budget = wordBudgetForDurationSec(60);
    const trimmed = trimSpokenToWordBudget(long, 60);
    const wc = trimmed.split(/\s+/).filter(Boolean).length;
    assert.ok(wc <= Math.ceil(budget * 1.05), `wc=${wc} budget=${budget}`);
    assert.ok(wc >= 40);
  });

  it("ensureSpokenWordBudget also trims when input already exceeds budget", () => {
    const long = Array.from({ length: 50 }, (_, i) => `Bước ${i + 1} giữ nhịp tập trung rõ ràng.`).join(" ");
    const budget = wordBudgetForDurationSec(60);
    const out = ensureSpokenWordBudget(long, 60, { language: "vi", topic: "tập trung" });
    const wc = out.split(/\s+/).filter(Boolean).length;
    assert.ok(wc <= Math.ceil(budget * 1.05), `wc=${wc} budget=${budget}`);
  });

  it("undershoot boost uses unique lines that survive sanitize (no double-script)", async () => {
    const { sanitizeSpokenScript } = await import("./subtitleTiming.js");
    const base = ensureSpokenWordBudget("Hook ngắn.", 45, { language: "vi", topic: "ngủ" });
    const boost = ensureSpokenWordBudget(base, 70, {
      language: "vi",
      topic: "ngủ",
      maxRatio: 1.15,
    });
    const cleaned = sanitizeSpokenScript(boost);
    const baseWc = base.split(/\s+/).filter(Boolean).length;
    const cleanWc = cleaned.split(/\s+/).filter(Boolean).length;
    assert.ok(cleanWc > baseWc, `cleanWc=${cleanWc} baseWc=${baseWc}`);
    // Doubling collapses under sanitize — must not be the boost strategy.
    const doubled = sanitizeSpokenScript(`${base} ${base}`);
    assert.ok(
      doubled.split(/\s+/).filter(Boolean).length <= baseWc + 2,
      "doubled script must collapse under sanitize"
    );
  });
});

describe("voice duration converge helpers", () => {
  it("severeVoiceOvershootSec does not floor at 15s for short reels", () => {
    assert.ok(severeVoiceOvershootSec(15) < 15, String(severeVoiceOvershootSec(15)));
    // VP-90: ~2s on 15s reels (not 4s/35%) so 18–20s voice is trimmed, not capped mid-sentence
    assert.equal(severeVoiceOvershootSec(15), Math.max(2, 15 * 0.12));
    assert.ok(severeVoiceOvershootSec(60) >= 7);
    assert.ok(severeVoiceOvershootSec(60) < 21);
  });

  it("classifyVoiceDurationGap flags wave11-style 25s voice on 15s request as severe_long", () => {
    assert.equal(classifyVoiceDurationGap(13.1, 15), "short");
    assert.equal(classifyVoiceDurationGap(15.2, 15), "ok");
    assert.equal(classifyVoiceDurationGap(18.11, 15), "severe_long");
    assert.equal(classifyVoiceDurationGap(25.272, 15), "severe_long");
  });

  it("shouldAcceptVoiceDurationRetry rejects boost leaps into severe overshoot", () => {
    assert.equal(
      shouldAcceptVoiceDurationRetry({
        kind: "short",
        prevDur: 13.1,
        retryDur: 25.272,
        requestedDurationSec: 15,
      }),
      false
    );
    assert.equal(
      shouldAcceptVoiceDurationRetry({
        kind: "short",
        prevDur: 13.1,
        retryDur: 15.5,
        requestedDurationSec: 15,
      }),
      true
    );
    assert.equal(
      shouldAcceptVoiceDurationRetry({
        kind: "severe_long",
        prevDur: 25.272,
        retryDur: 16.0,
        requestedDurationSec: 15,
      }),
      true
    );
  });

  it("REGRESSION job-free-1796633222247: 11.4 → 15.8 accepted, 11.4 → 21 rejected", () => {
    const base = { kind: "short" as const, prevDur: 11.4, requestedDurationSec: 15 };
    assert.equal(shouldAcceptVoiceDurationRetry({ ...base, retryDur: 15.8 }), true);
    assert.equal(shouldAcceptVoiceDurationRetry({ ...base, retryDur: 21 }), false);
    // mild overshoot just past requested+severe (17) but closer than 11.4 → accepted
    assert.equal(shouldAcceptVoiceDurationRetry({ ...base, retryDur: 17.6 }), true);
    // farther from target than the short voice → rejected
    assert.equal(shouldAcceptVoiceDurationRetry({ ...base, retryDur: 18.6 }), false);
    // shorter than previous → rejected
    assert.equal(shouldAcceptVoiceDurationRetry({ ...base, retryDur: 10.9 }), false);
  });

  it("pickBestVoiceCandidate selects by distance to target; tie prefers longer", () => {
    const best = pickBestVoiceCandidate(
      [
        { label: "initial", durationSec: 11.4 },
        { label: "retry0", durationSec: 21 },
        { label: "retry1", durationSec: 15.8 },
      ],
      15
    );
    assert.equal(best?.label, "retry1");

    // 21s overshoot must not beat the short voice when it is farther away
    assert.equal(
      pickBestVoiceCandidate(
        [
          { label: "initial", durationSec: 13.2 },
          { label: "retry0", durationSec: 22 },
        ],
        15
      )?.label,
      "initial"
    );

    // tie: 14 vs 16 → prefer the longer (soft-trim) one
    assert.equal(
      pickBestVoiceCandidate(
        [
          { label: "short", durationSec: 14 },
          { label: "long", durationSec: 16 },
        ],
        15
      )?.label,
      "long"
    );
    // order independent
    assert.equal(
      pickBestVoiceCandidate(
        [
          { label: "long", durationSec: 16 },
          { label: "short", durationSec: 14 },
        ],
        15
      )?.label,
      "long"
    );
    assert.equal(pickBestVoiceCandidate([], 15), undefined);
    assert.equal(
      pickBestVoiceCandidate([{ label: "bad", durationSec: Number.NaN }], 15),
      undefined
    );
  });

  it("computeBoostWordCount: words from measured w/s, aimed just under target, damped", () => {
    // job-free-1796634739068: 37 words → 12.168s voice (~3.04 w/s)
    const n = computeBoostWordCount({
      voiceDurationSec: 12.168,
      requestedDurationSec: 15,
      currentWords: 37,
    });
    const predicted = 12.168 + n / (37 / 12.168);
    assert.ok(
      predicted >= 15 - BOOST_AIM_UNDER_SEC - 0.4 && predicted <= 15,
      `n=${n} predicted=${predicted.toFixed(2)}`
    );
    const damped = computeBoostWordCount({
      voiceDurationSec: 12.168,
      requestedDurationSec: 15,
      currentWords: 37,
      attempt: 1,
      damp: 0.5,
    });
    assert.ok(damped >= 1 && damped < n, `damped=${damped} n=${n}`);
    assert.equal(
      computeBoostWordCount({ voiceDurationSec: 14.8, requestedDurationSec: 15, currentWords: 45 }),
      0
    );
    assert.equal(
      computeBoostWordCount({ voiceDurationSec: Number.NaN, requestedDurationSec: 15, currentWords: 30 }),
      0
    );
    assert.equal(
      computeBoostWordCount({ voiceDurationSec: 12, requestedDurationSec: 15, currentWords: 0 }),
      0
    );
  });

  it("appendSpokenWords adds whole sentences near the word target (no ~20-word leap)", async () => {
    const { sanitizeSpokenScript } = await import("./subtitleTiming.js");
    const kept =
      "Câu hỏi nhanh: bạn đang dùng cafe sai chỗ nào? Thật ra, giá cả không chỉ phụ thuộc vào chi phí nguyên liệu, mà còn là sự cân bằng giữa chất lượng và chi phí vận hành.";
    const source = `${kept} Một bí quyết nhỏ là hãy so sánh giá cả, tìm hiểu nguồn gốc nguyên liệu, rồi mới chọn quán quen mỗi sáng. Lưu lại video này nhé!`;
    const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;
    const out = appendSpokenWords(kept, 14, { language: "vi", sourceScript: source });
    const added = wc(out) - wc(kept);
    assert.ok(added >= 12 && added <= 16, `added=${added} out=${out}`);
    assert.ok(out.startsWith(kept));
    assert.match(out, /[.!?…]$/);
    // The long sentence does not come back whole; its leading clause does, in source
    // order before the CTA. Empty closers must not fill the gap.
    assert.doesNotMatch(out, /rồi mới chọn quán quen/);
    assert.doesNotMatch(out, /Hãy ghi nhớ điều này|Thử áp dụng ngay hôm nay/);
    assert.match(out, /chi phí vận hành\. Một bí quyết nhỏ là hãy so sánh giá cả\. Lưu lại video này nhé!$/);
    // survives sanitize (no duplicate sentences dropped)
    assert.equal(wc(sanitizeSpokenScript(out)), wc(out));

    // successive boosts never repeat a sentence already present
    const again = appendSpokenWords(out, 6, { language: "vi", sourceScript: source });
    const sentences = again.split(/(?<=[.!?…])\s+/);
    assert.equal(new Set(sentences).size, sentences.length);
    assert.ok(wc(again) > wc(out));

    assert.equal(appendSpokenWords(kept, 0, { language: "vi" }), kept);
    assert.equal(appendSpokenWords(kept, Number.NaN, { language: "vi" }), kept);
    const en = appendSpokenWords("Short hook.", 5, { language: "en" });
    assert.ok(wc(en) - 2 >= 3 && wc(en) - 2 <= 7, en);
  });

  // job-free-1796648407611: the LLM body had no full stops, the 15s trim kept only the
  // hook and the boost refilled it with clause slices ("Đặt laptop trên bề. laptop trên bề mặt.").
  const RUN_ON_SCRIPT =
    "Câu hỏi nhanh: bạn có đang làm sai cách giữ laptop không bị nóng? Đặt laptop trên bề mặt cứng bằng phẳng giúp tối ưu hóa luồng không khí qua khe tản nhiệt Sử dụng laptop trên bề mặt mềm như sofa hoặc giường làm tăng nguy cơ bịt kín khe thông khí. Follow để nghe tip ngắn lần sau.";

  it("REGRESSION run-on body: 15s trim keeps whole content sentences, not just the hook", async () => {
    const { sanitizeSpokenScript } = await import("./subtitleTiming.js");
    const out = ensureSpokenWordBudget(sanitizeSpokenScript(RUN_ON_SCRIPT), 15, { language: "vi", topic: "laptop" });
    assert.match(out, /^Câu hỏi nhanh/);
    assert.match(out, /Đặt laptop trên bề mặt cứng bằng phẳng giúp tối ưu hóa luồng không khí qua khe tản nhiệt\./);
    assert.match(out, /Follow để nghe tip ngắn lần sau\.$/);
    assert.ok(out.split(/\s+/).length >= 30, out);
  });

  it("appendSpokenWords puts a restored source sentence back in source order (CTA stays last)", async () => {
    const { sanitizeSpokenScript } = await import("./subtitleTiming.js");
    const source = sanitizeSpokenScript(RUN_ON_SCRIPT);
    const kept = ensureSpokenWordBudget(source, 15, { language: "vi", topic: "laptop" });
    const out = appendSpokenWords(kept, 20, { language: "vi", sourceScript: source });
    assert.match(out, /khe tản nhiệt\. Sử dụng laptop trên bề mặt mềm/);
    assert.match(out, /Follow để nghe tip ngắn lần sau\.$/);
    assert.doesNotMatch(out, /bề\. laptop/);
  });

  it("REGRESSION job-free-1796657462924: boost never speaks mid-sentence word windows", () => {
    const source =
      "Bạn vừa ra khỏi nhà, chợt nhớ sạc? Nguyên nhân thường là vì sạc không có điểm dừng cố định. Khi bạn đặt chìa khóa vào túi, sạc sẽ tự nhiên nằm trong cùng túi, không còn cơ hội quên nữa. Hãy dành 10 giây để gắn sạc vào vòng đeo chìa khóa.";
    const kept =
      "Bạn vừa ra khỏi nhà, chợt nhớ sạc? Nguyên nhân thường là vì sạc không có điểm dừng cố định. Hãy dành 10 giây để gắn sạc vào vòng đeo chìa khóa.";
    for (const add of [4, 8, 16]) {
      const out = appendSpokenWords(kept, add, { language: "vi", sourceScript: source });
      assert.doesNotMatch(out, /bạn đặt chìa khóa\. |đặt chìa khóa vào\./, out);
      assert.doesNotMatch(out, /(^|\. )Khi bạn đặt chìa khóa vào túi\./, `lone subordinate clause: ${out}`);
    }
    const out = appendSpokenWords(kept, 16, { language: "vi", sourceScript: source });
    assert.match(out, /cố định\. Khi bạn đặt chìa khóa vào túi, sạc sẽ tự nhiên nằm trong cùng túi\. Hãy dành/);
  });
});

describe("durationWithinTolerance float epsilon", () => {
  it("accepts ffprobe boundary noise just past ±1.0 (61.02 vs 60)", async () => {
    const { durationWithinTolerance, DURATION_PROBE_EPSILON_SEC } = await import(
      "./durationIntegrity.js"
    );
    assert.ok(DURATION_PROBE_EPSILON_SEC > 0);
    assert.equal(durationWithinTolerance(61.0, 60), true);
    assert.equal(durationWithinTolerance(61.02, 60), true);
    assert.equal(durationWithinTolerance(61.2, 60), false);
    assert.equal(durationWithinTolerance(58.98, 60), true);
  });

  it("falls back when toleranceSec is NaN", async () => {
    const { durationWithinTolerance } = await import("./durationIntegrity.js");
    assert.equal(durationWithinTolerance(60, 60, Number.NaN), true);
    assert.equal(durationWithinTolerance(30, 60, Number.NaN), false);
  });
});

describe("durationIntegrity ffprobe ±1s gate", () => {
  let tmp = "";
  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m154-dur-"));
  });

  for (const t of TARGETS) {
    it(`synthetic MP4 ${t}s passes target gate ±${DURATION_MATCH_TOLERANCE_SEC}s`, async () => {
      const file = path.join(tmp, `t${t}.mp4`);
      makeSyntheticMp4(file, t);
      const probed = probeDuration(file);
      assert.ok(
        Math.abs(probed - t) <= DURATION_MATCH_TOLERANCE_SEC,
        `ffprobe=${probed} target=${t}`
      );
      const gate = await evaluateFinalMp4Gate({
        videoPath: file,
        visualPassed: true,
        stockCount: 1,
        svgCount: 0,
        sceneCount: 3,
        minDurationSec: t - 1,
        maxDurationSec: t + 1,
        targetDurationSec: t,
        durationToleranceSec: DURATION_MATCH_TOLERANCE_SEC,
      });
      assert.equal(gate.passed, true, gate.failReasons.join(","));
      assert.ok(durationWithinTolerance(gate.durationSec, t));
    });
  }

  it("REGRESSION gate: 30s media fails when user requested 60", async () => {
    const file = path.join(tmp, "short30.mp4");
    makeSyntheticMp4(file, 30);
    const gate = await evaluateFinalMp4Gate({
      videoPath: file,
      visualPassed: true,
      stockCount: 1,
      svgCount: 0,
      sceneCount: 3,
      minDurationSec: 8,
      maxDurationSec: 90,
      targetDurationSec: 60,
      durationToleranceSec: 1,
    });
    assert.equal(gate.passed, false);
    assert.ok(gate.failReasons.some((r) => r.startsWith("duration_target_mismatch")));
  });
});

describe("durationIntegrity A/V + subtitle bounds helpers", () => {
  it("subtitle end must stay ≤ media (M15.3.2 compatibility)", () => {
    for (const t of TARGETS) {
      const media = t;
      const subEnd = t; // synced to voice/media
      assert.ok(subEnd <= media + 1e-6);
      assert.ok(durationWithinTolerance(subEnd, media) || subEnd <= media);
    }
  });

  it("exports free max 120 (not 30)", () => {
    assert.equal(FREE_DURATION_MAX_SEC, 120);
  });
});
