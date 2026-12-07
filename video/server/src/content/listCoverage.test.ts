/**
 * Plan "Bước 2": promised-N list coverage (list_coverage_gap_promised_N) within short-reel word budgets.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  countListMarkers,
  fitListPromise,
  parseListPromise,
  rewriteListPromise,
} from "./listCoverage.js";
import { detectListCoverageGap } from "./contentScore.js";
import { ContentIntelligenceEngine } from "./contentEngine.js";
import { buildStoryBeats, storyToSpokenScript } from "./storyArchitect.js";
import {
  ensureSpokenWordBudget,
  trimSpokenToWordBudget,
  wordBudgetForDurationSec,
} from "../pipeline/durationIntegrity.js";
import { sanitizeSpokenScript } from "../pipeline/subtitleTiming.js";
import { ScriptwriterAgent } from "../agents/scriptwriter.js";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const maxWords = (dur: number) => Math.ceil(wordBudgetForDurationSec(dur) * 1.05);

const VI_HOOK = "Debug mô hình AI: 3 bước kiểm tra pipeline trước khi huấn luyện lại.";
const VI_CTA = "Lưu clip này và follow để nhận thêm mẹo.";
const VI_BODY =
  "Ngữ cảnh nhanh: vì sao việc kiểm tra pipeline đang quan trọng với bạn ngay lúc này. " +
  "Hãy bắt đầu từ dữ liệu đầu vào rồi lần theo từng khâu xử lý phía sau. " +
  "Ví dụ: áp dụng một bước nhỏ ngay hôm nay và ghi lại kết quả để so sánh với lần trước.";

function ctx() {
  return {
    jobId: "j-list",
    workflowId: "w-list",
    userId: "u-list",
    budgetCents: 10000,
    spentCents: 0,
    logger: () => {},
  };
}

describe("list coverage helpers", () => {
  it("parses promises (N in 3..12 only) and counts labelled markers", () => {
    assert.deepEqual(parseListPromise("Debug AI: 3 bước kiểm tra"), { n: 3, unit: "bước" });
    assert.equal(parseListPromise("2 bước thôi"), null);
    assert.equal(parseListPromise("15 mẹo"), null);
    assert.equal(parseListPromise("5 phút mỗi ngày"), null);
    assert.equal(parseListPromise("3 steps to debug")?.n, 3);
    assert.equal(countListMarkers("Bước 1: a. Bước 2: b. Bước 3: c."), 3);
    assert.equal(countListMarkers("Step 1: a. Step 2: b. Step 3: c."), 3);
    // the promise itself ("3 bước") is not a marker
    assert.equal(countListMarkers("3 bước kiểm tra pipeline"), 0);
  });

  it("detector accepts Bước/Step labels as coverage", () => {
    assert.ok(detectListCoverageGap("3 bước debug. Làm nhanh thôi. Follow nhé."));
    assert.equal(
      detectListCoverageGap("3 bước debug. Bước 1: dữ liệu. Bước 2: nhãn. Bước 3: metric."),
      null
    );
    assert.equal(
      detectListCoverageGap("3 steps to debug. Step 1: data. Step 2: labels. Step 3: metric."),
      null
    );
  });

  it("rewriteListPromise lowers N or goes vague below 2", () => {
    const p = { n: 3, unit: "bước" };
    assert.equal(rewriteListPromise("Làm 3 bước này.", p, 2, true), "Làm 2 bước này.");
    assert.equal(rewriteListPromise("Làm 3 bước này.", p, 1, true), "Làm vài bước này.");
  });
});

describe("fitListPromise (15s reel budget)", () => {
  it("emits Bước 1/2/3 within 15s budget for a '3 bước' hook", () => {
    const fit = fitListPromise({
      hook: VI_HOOK,
      body: VI_BODY,
      cta: VI_CTA,
      language: "vi",
      durationSec: 15,
    });
    assert.equal(fit.changed, true);
    assert.equal(fit.reduced, false);
    assert.equal(fit.delivered, 3);
    for (const n of [1, 2, 3]) assert.match(fit.body, new RegExp(`Bước ${n}:`));
    const full = `${fit.hook} ${fit.body} ${fit.cta}`;
    assert.equal(detectListCoverageGap(full), null);
    assert.ok(words(full) <= maxWords(15), `words=${words(full)} max=${maxWords(15)}`);
    assert.match(fit.hook, /3 bước/);
  });

  it("markers survive sanitize + budget expand/trim at 15s (tail trimming only)", () => {
    const fit = fitListPromise({
      hook: VI_HOOK,
      body: VI_BODY,
      cta: VI_CTA,
      language: "vi",
      durationSec: 15,
    });
    const full = `${fit.hook} ${fit.body} ${fit.cta}`;
    const sanitized = sanitizeSpokenScript(full);
    assert.equal(detectListCoverageGap(sanitized), null);
    const expanded = ensureSpokenWordBudget(sanitized, 15, { language: "vi", topic: "pipeline AI" });
    assert.equal(detectListCoverageGap(expanded), null, expanded);
    // TTS retry boosts to a longer target and trims back to the 15s budget
    const boosted = ensureSpokenWordBudget(sanitized, 19, {
      language: "vi",
      topic: "pipeline AI",
      maxRatio: 1.2,
    });
    const trimmed = trimSpokenToWordBudget(
      boosted.split(/\s+/).slice(0, Math.max(40, Math.floor(words(boosted) * 0.9))).join(" "),
      15,
      { maxRatio: 1.12 }
    );
    assert.equal(detectListCoverageGap(trimmed), null, trimmed);
    assert.equal(detectListCoverageGap(sanitizeSpokenScript(trimmed)), null);
  });

  it("lowers the promise in the hook when N markers cannot fit (8 bước @15s)", () => {
    const fit = fitListPromise({
      hook: "Debug mô hình AI: 8 bước kiểm tra pipeline trước khi huấn luyện lại.",
      body: VI_BODY,
      cta: VI_CTA,
      language: "vi",
      durationSec: 15,
    });
    assert.equal(fit.changed, true);
    assert.equal(fit.reduced, true);
    assert.ok((fit.delivered ?? 0) >= 2 && (fit.delivered ?? 0) < 8);
    assert.doesNotMatch(fit.hook, /8 bước/);
    assert.match(fit.hook, new RegExp(`${fit.delivered} bước`));
    const full = `${fit.hook} ${fit.body} ${fit.cta}`;
    assert.equal(detectListCoverageGap(full), null);
    assert.equal(countListMarkers(fit.body), fit.delivered);
    assert.ok(words(full) <= maxWords(15));
  });

  it("goes vague when not even two steps fit", () => {
    const longCta =
      "Lưu clip này lại, chia sẻ cho người bạn đang cần nó và nhớ follow kênh để nhận thêm thật nhiều mẹo hay mỗi ngày nhé.";
    const fit = fitListPromise({
      hook: "Debug mô hình AI: 4 bước kiểm tra pipeline trước khi huấn luyện lại.",
      body: VI_BODY,
      cta: longCta,
      language: "vi",
      durationSec: 15,
    });
    assert.equal(fit.changed, true);
    assert.doesNotMatch(fit.hook, /4 bước/);
    assert.match(fit.hook, /vài bước/);
    assert.equal(detectListCoverageGap(`${fit.hook} ${fit.body} ${fit.cta}`), null);
  });

  it("uses Step labels for English and is a no-op when already covered / no promise", () => {
    const en = fitListPromise({
      hook: "Debug your AI model: 3 steps to check the pipeline.",
      body: "Start with the input data. Then follow each stage downstream. Compare against the last run.",
      cta: "Save this and follow.",
      language: "en",
      durationSec: 15,
    });
    assert.equal(en.changed, true);
    for (const n of [1, 2, 3]) assert.match(en.body, new RegExp(`Step ${n}:`));
    assert.equal(detectListCoverageGap(`${en.hook} ${en.body} ${en.cta}`), null);

    const covered = fitListPromise({
      hook: "3 mẹo TypeScript.",
      body: "Đầu tiên: strict. Thứ hai: module nhỏ. Thứ ba: type edge.",
      cta: "Follow nhé.",
      language: "vi",
      durationSec: 15,
    });
    assert.equal(covered.changed, false);
    const none = fitListPromise({
      hook: "Dừng lại vài giây.",
      body: "Một ý duy nhất.",
      cta: "Follow.",
      language: "vi",
      durationSec: 15,
    });
    assert.equal(none.changed, false);
  });

  it("rebuilds when markers exist but fall outside the trim window (Bước 3 would be cut)", () => {
    const hook = "Mô hình AI của bạn cứ lỗi? Đừng lo, chỉ 3 bước kiểm tra pipeline!";
    const body =
      "Bước 1: Kiểm tra dữ liệu đầu vào, định dạng và nhãn đúng. " +
      "Bước 2: Đảm bảo các biến đổi không mất thông tin. " +
      "Bước 3: Xem log lỗi, sửa cấu hình.";
    const cta = "Theo dõi để nhận thêm mẹo debug AI nhanh chóng!";
    const full = `${hook} ${body} ${cta}`;
    // Full text has all markers, but 15s tail-trim drops the later ones.
    assert.equal(detectListCoverageGap(full), null);
    assert.ok(detectListCoverageGap(trimSpokenToWordBudget(full, 15)));
    const fit = fitListPromise({ hook, body, cta, language: "vi", durationSec: 15 });
    assert.equal(fit.changed, true);
    const fitted = `${fit.hook} ${fit.body} ${fit.cta}`;
    assert.equal(detectListCoverageGap(trimSpokenToWordBudget(fitted, 15)), null, fitted);
    assert.equal(detectListCoverageGap(sanitizeSpokenScript(fitted)), null);
    // keeps source copy (clause-cut, not generic filler) where it fits
    assert.match(fit.body, /Kiểm tra dữ liệu đầu vào/);
    assert.doesNotMatch(fit.body, /Bước 1: Bước 1/);
  });

  it("60s script keeps original body copy inside the steps", () => {
    const body =
      "Hãy bắt đầu từ dữ liệu đầu vào và kiểm tra nhãn có bị lệch không. " +
      "Sau đó chạy lại pipeline với một mẫu nhỏ để thấy lỗi xuất hiện ở khâu nào. " +
      "Cuối cùng so sánh số liệu với lần chạy trước rồi chỉnh đúng một tham số.";
    const fit = fitListPromise({
      hook: VI_HOOK,
      body,
      cta: VI_CTA,
      language: "vi",
      durationSec: 60,
    });
    assert.equal(fit.reduced, false);
    assert.match(fit.body, /Bước 1: Hãy bắt đầu từ dữ liệu đầu vào/);
    assert.match(fit.body, /Bước 2: Sau đó chạy lại pipeline/);
    assert.match(fit.body, /Bước 3: Cuối cùng so sánh/);
  });
});

describe("storyArchitect → content engine keeps promised N", () => {
  it("story spoken script alone still needs fit; engine output has no list gap @15s", async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "list-cov-"));
    const engine = new ContentIntelligenceEngine();
    const topic = "Debug mô hình AI: 3 bước kiểm tra pipeline trước khi huấn luyện lại";
    const report = await engine.resolveAll({
      jobId: "list-cov-engine",
      topic,
      language: "vi",
      category: "technology",
      workDir,
      durationTargetSec: 15,
    });
    assert.equal(
      detectListCoverageGap(report.optimizedScript),
      null,
      `gap in: ${report.optimizedScript}`
    );
    assert.ok(
      !report.failReasons.some((r) => /list_coverage/.test(r)),
      `failReasons=${report.failReasons.join(",")}`
    );
    // Whatever the hook promises must be delivered inside the 15s trim limit.
    const promise = parseListPromise(report.optimizedScript);
    if (promise) assert.ok(countListMarkers(report.optimizedScript) >= Math.min(3, promise.n));
    // Sentence-level trim at the real 15s budget must keep the markers.
    const trimmed = trimSpokenToWordBudget(sanitizeSpokenScript(report.optimizedScript), 15);
    assert.equal(detectListCoverageGap(trimmed), null, trimmed);

    // sanity: raw story flatten is unchanged API
    const beats = buildStoryBeats({
      hook: "Hook.",
      script: {
        style: "curiosity",
        hook: "Hook.",
        body: "Một. Hai. Ba.",
        cta: "CTA.",
        fullText: "Hook. Một. Hai. Ba. CTA.",
        wordCount: 5,
      } as never,
      topic: "x",
      language: "vi",
      durationTargetSec: 15,
    });
    assert.ok(storyToSpokenScript(beats, 15).length > 0);
  });
});

describe("ScriptwriterAgent fallback", () => {
  it("emits Bước 1/2/3 for a '3 bước' topic at 15s and keeps them after trimming", async () => {
    const agent = new ScriptwriterAgent();
    const out = await agent.execute(
      {
        topic: "Debug mô hình AI: 3 bước kiểm tra pipeline",
        research: "",
        language: "vi",
        mode: "faceless",
        durationTargetSec: 15,
      },
      ctx()
    );
    assert.equal(out.success, true);
    const s = out.data!.script;
    const full = `${s.hook} ${s.body} ${s.cta}`;
    assert.equal(detectListCoverageGap(full), null, full);
    const trimmed = trimSpokenToWordBudget(sanitizeSpokenScript(full), 15);
    assert.equal(detectListCoverageGap(trimmed), null, trimmed);
  });
});

