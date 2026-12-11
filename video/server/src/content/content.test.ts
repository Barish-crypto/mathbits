/**
 * Content Intelligence Engine unit tests (M15).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateTopicIdeas, selectBestTopic, topicSimilarity } from "./topicIntelligence.js";
import { buildThreeScripts, selectStrongestScript } from "./multiScript.js";
import { generateHooks, selectBestHook } from "./hookEngine.js";
import { buildStoryBeats, storyToSpokenScript } from "./storyArchitect.js";
import { analyzeRetention } from "./retentionEngine.js";
import { classifyClaimText, extractClaimsFromScript } from "./factCheck.js";
import {
  scoreContent,
  SCORE_DISCLAIMER,
  CONTENT_SCORE_PASS,
  detectListCoverageGap,
} from "./contentScore.js";
import { ContentIntelligenceEngine, dedupeSpokenScript } from "./contentEngine.js";
import { isMetaResearchText, researchForScripts, shortTopicLabel, hookTopicNoun } from "./researchSanitize.js";
import { sanitizeSpokenScript } from "../pipeline/subtitleTiming.js";

describe("topicIntelligence", () => {
  it("ranks Vietnamese tech topics without fabricating trend stats", () => {
    const ideas = generateTopicIdeas({
      seedTopic: "WebAssembly cho beginners",
      language: "vi",
      category: "technology",
      historyTitles: ["WebAssembly cho beginners"],
    });
    assert.ok(ideas.length >= 3);
    const best = selectBestTopic(ideas);
    assert.ok(best.title.length > 5);
    assert.equal(best.isDuplicate, false);
    assert.match(best.rationale, /heuristic|relevance|specificity|not a trend/i);
    for (const idea of ideas) {
      assert.ok(!/%\s*(trend|view|viral)/i.test(idea.rationale));
      assert.ok(idea.rankScore >= 0 && idea.rankScore <= 100);
    }
  });

  it("detects near-duplicate topics", () => {
    const sim = topicSimilarity("WASM tips for beginners", "WASM tips for beginners guide");
    assert.ok(sim >= 0.5);
    const ideas = generateTopicIdeas({
      seedTopic: "Rust ownership explained simply",
      language: "en",
      category: "technology",
      historyTitles: ["Rust ownership explained simply"],
    });
    assert.ok(ideas.some((i) => i.isDuplicate || i.duplicateOf));
  });

  it("keeps specific seeds instead of drifted FreeLLM extras", () => {
    const seed = "VP43 smoke free produce thói quen";
    const ideas = generateTopicIdeas({
      seedTopic: seed,
      language: "vi",
      extraIdeas: ["5 dấu hiệu nhận biết cơ thể đang hồi phục sau khi bỏ thuốc lá cùng VP43"],
    });
    const best = selectBestTopic(ideas);
    assert.equal(best.title, seed);
    assert.equal(best.source, "seed");
  });
});

describe("multiScript + hooks + story", () => {
  it("builds curiosity, storytelling, and educational variants", () => {
    const scripts = buildThreeScripts({
      topic: "Tại sao sleep debt tích tụ",
      language: "vi",
      researchSummary: "Sleep debt accumulates when nights are short.",
      claims: ["Sleep debt accumulates over consecutive short nights."],
    });
    assert.equal(scripts.length, 3);
    assert.deepEqual(
      scripts.map((s) => s.style).sort(),
      ["curiosity", "educational", "storytelling"]
    );
    const selected = selectStrongestScript(scripts, { niche: "education" });
    assert.ok(selected.fullText.length > 40);
    assert.ok(selected.cta.length > 5);
    assert.match(selected.fullText, /sleep debt|thiếu ngủ|ngủ/i);
    assert.ok(!/tách thành 1 ý chính|đưa 2.?3 mẹo/i.test(selected.fullText));
  });

  it("generates relevant hooks and avoids high misleading risk as best pick", () => {
    const scripts = buildThreeScripts({
      topic: "Cursor AI coding tips",
      language: "en",
      claims: ["Cursor can run agents locally."],
    });
    const selected = selectStrongestScript(scripts, { niche: "product_tools" });
    const hooks = generateHooks({ topic: "Cursor AI coding tips", script: selected, language: "en" });
    assert.ok(hooks.length >= 3);
    const best = selectBestHook(hooks);
    assert.equal(best.relevant, true);
    assert.ok(best.misleadingRisk < 50);
  });

  it("REGRESSION job-free-1796782337400: memory/cache/RAM facts are not WASM tips", async () => {
    const { nicheSpokenFacts } = await import("./nicheFacts.js");
    const mem = nicheSpokenFacts("Bộ nhớ máy tính: cache và RAM", "vi").join(" ");
    assert.match(mem, /cache|RAM|L1|CPU/i);
    assert.doesNotMatch(mem, /WebAssembly|WASM|JavaScript/i);
    const http = nicheSpokenFacts("HTTP caching basics", "en").join(" ");
    assert.match(http, /WebAssembly|JavaScript|DOM|Measure/i);

    const scripts = buildThreeScripts({ topic: "Bộ nhớ máy tính: cache và RAM", language: "vi" });
    const educational = selectStrongestScript(scripts, { niche: "education", preferStyle: "educational" });
    assert.equal(educational.style, "educational");
    assert.doesNotMatch(educational.fullText, /WebAssembly|WASM/i);
    assert.match(educational.fullText, /cache|RAM|CPU|bộ nhớ|L1/i);
  });

  it("structures story beats for short duration", () => {
    const scripts = buildThreeScripts({ topic: "HTTP caching basics", language: "en" });
    const script = scripts[0];
    const hooks = generateHooks({ topic: "HTTP caching basics", script, language: "en" });
    const hook = selectBestHook(hooks);
    const story = buildStoryBeats({
      hook: hook.text,
      script: { ...script, hook: hook.text },
      topic: "HTTP caching basics",
      language: "en",
      durationTargetSec: 20,
    });
    const roles = new Set(story.map((b) => b.role));
    assert.ok(roles.has("hook"));
    assert.ok(roles.has("cta"));
    assert.ok(roles.has("main") || roles.has("context"));
    const spoken = storyToSpokenScript(story);
    assert.ok(spoken.length > 30);
  });

  it("keeps algorithm topics off lifestyle self-help filler", () => {
    const script = {
      style: "educational" as const,
      label: "Educational",
      hook: "Merge Sort vs Bubble Sort trong 15 giây.",
      body: "Merge Sort khoảng O(n log n); Bubble Sort thường O(n²).",
      cta: "Follow MathBits để lấy clip thuật toán ngắn tiếp.",
      fullText: "",
      wordCount: 20,
      estimatedDurationSec: 15,
    };
    script.fullText = `${script.hook} ${script.body} ${script.cta}`;
    const story = buildStoryBeats({
      hook: script.hook,
      script,
      topic: "Merge Sort vs Bubble Sort",
      language: "vi",
      durationTargetSec: 15,
    });
    const spoken = storyToSpokenScript(story, 15);
    assert.doesNotMatch(spoken, /nhịp lặp ngắn|tiến bộ đến từ|cảm giác khi áp dụng/i);
    assert.match(spoken, /O\(n|Merge|Bubble|thuật toán|phức tạp|swap|compare|mảng/i);
  });

  it("job-free-1796770062179: BFS vs DFS story beats talk graph/queue/stack — not array pads", () => {
    const script = {
      style: "educational" as const,
      label: "Educational",
      hook: "BFS vs DFS khác nhau chỗ nào?",
      body: "BFS theo lớp; DFS đi sâu.",
      cta: "Follow MathBits.",
      fullText: "",
      wordCount: 12,
      estimatedDurationSec: 22,
    };
    script.fullText = `${script.hook} ${script.body} ${script.cta}`;
    const story = buildStoryBeats({
      hook: script.hook,
      script,
      topic: "BFS vs DFS khác nhau thế nào",
      language: "vi",
      durationTargetSec: 22,
    });
    const spoken = storyToSpokenScript(story, 22);
    assert.doesNotMatch(spoken, /mảng vài phần tử/i);
    assert.match(spoken, /hàng đợi|ngăn xếp|FIFO|LIFO|FIFO|BFS|DFS/i);
  });
});

describe("retention + factCheck + score", () => {
  it("flags filler and long sentences", () => {
    const long =
      "Basically you know um this is a very long sentence that keeps going without any useful structure or visual cue for the viewer at all today.";
    const r = analyzeRetention({
      script: long,
      beats: [{ role: "main", text: long }],
      language: "en",
    });
    assert.ok(r.issues.length >= 1);
    assert.ok(r.optimizedScript.length > 0);
  });

  it("classifies opinion vs speculation and never invents citations", () => {
    assert.equal(classifyClaimText("I think WASM is better than JS loops."), "opinion");
    assert.equal(classifyClaimText("This might become the default runtime."), "speculation");
    const claims = extractClaimsFromScript(
      "This tool always guarantees 100% results for everyone. Sleep debt accumulates over short nights.",
      [{ claim: "Sleep debt accumulates over short nights.", confidence: 0.7, sources: ["research_brief"] }]
    );
    assert.ok(claims.some((c) => c.unsupported));
    assert.ok(
      claims.every(
        (c) =>
          !(c.sources[0] || "").startsWith("http") || c.sources[0] === "research_brief"
      )
    );
    const fabricated = claims.find((c) => /invented|fake url/i.test(c.note));
    assert.equal(fabricated, undefined);
  });

  it("scores explainably and includes disclaimer", () => {
    const scripts = buildThreeScripts({
      topic: "Giải thích cache HTTP",
      language: "vi",
      claims: ["Cache giúp giảm latency cho request lặp."],
    });
    const script = selectStrongestScript(scripts, { niche: "technology" });
    const hooks = generateHooks({ topic: script.fullText.slice(0, 40), script, language: "vi" });
    const hook = selectBestHook(hooks);
    const story = buildStoryBeats({
      hook: hook.text,
      script: { ...script, hook: hook.text },
      topic: "Giải thích cache HTTP",
      language: "vi",
      durationTargetSec: 22,
    });
    const retention = analyzeRetention({ script: script.fullText, beats: story, language: "vi" });
    const claims = extractClaimsFromScript(script.fullText, [
      { claim: "Cache giúp giảm latency cho request lặp.", confidence: 0.7 },
    ]);
    const scored = scoreContent({
      hook,
      script: { ...script, hook: hook.text },
      story,
      retentionIssues: retention.issues,
      claims,
    });
    assert.ok(scored.scores.overall >= 0 && scored.scores.overall <= 100);
    assert.ok(scored.scores.explain.hookStrength);
    assert.equal(scored.scores.disclaimer, SCORE_DISCLAIMER);
    assert.match(SCORE_DISCLAIMER, /do not predict TikTok views/i);
    assert.ok(CONTENT_SCORE_PASS >= 50);

    const nanScored = scoreContent({
      hook: { ...hook, strengthScore: Number.NaN, misleadingRisk: Number.NaN },
      script: { ...script, hook: hook.text, wordCount: Number.NaN },
      story,
      retentionIssues: retention.issues,
      claims,
    });
    assert.ok(Number.isFinite(nanScored.scores.overall));
    assert.ok(nanScored.scores.overall >= 0 && nanScored.scores.overall <= 100);
    assert.ok(Number.isFinite(nanScored.scores.hookStrength));
  });
});

describe("researchSanitize", () => {
  it("strips writer meta so scripts never speak prompt instructions", () => {
    assert.equal(
      isMetaResearchText(
        "Chủ đề X: đưa 2–3 mẹo cụ thể, mỗi mẹo 1 hành động rõ, kết bằng lời kêu gọi lưu/follow."
      ),
      true
    );
    const safe = researchForScripts({
      topic: "WebAssembly",
      language: "vi",
      summary: "Chủ đề X: đưa 2–3 mẹo cụ thể, mỗi mẹo 1 hành động rõ.",
      claims: ["WASM giúp vòng lặp nặng chạy gần native hơn JS thuần."],
    });
    assert.match(safe, /WASM|native|JS/i);
    assert.ok(!isMetaResearchText(safe));
  });

  it("shortTopicLabel rejects Infinity maxWords", () => {
    const long = "một hai ba bốn năm sáu bảy tám chín mười mười một mười hai";
    const label = shortTopicLabel(long, Number.POSITIVE_INFINITY);
    assert.ok(label.split(/\s+/).length <= 8);
    assert.ok(!label.includes("Infinity"));
  });

  it("Big-O topic does not crash hook regex and keeps readable label", () => {
    const topic = "Tại sao O(n log n) nhanh hơn O(n²)";
    const label = shortTopicLabel(topic, 6);
    assert.doesNotMatch(label, /^Tại O\(n/);
    assert.ok(!label.includes("Tại O(n O("));
    const hooks = generateHooks({
      topic,
      language: "vi",
      script: {
        hook: "Tại sao O(n log n) nhanh hơn?",
        body: "Vì chia để trị giảm số phép so sánh.",
        cta: "Save để nhớ Big O.",
        style: "curiosity",
        language: "vi",
        fullText: "x",
      } as any,
    });
    assert.ok(hooks.length >= 1);
    assert.ok(hooks.every((h) => Number.isFinite(h.strengthScore)));
  });

  it("shortTopicLabel avoids dangling fragments like tiết", () => {
    const label = shortTopicLabel("5 công cụ AI giúp bạn tiết kiệm 10 giờ làm việc", 7);
    assert.ok(!/tiết$/i.test(label));
    const noun = hookTopicNoun("5 công cụ AI giúp bạn tiết kiệm 10 giờ làm việc", 4);
    assert.ok(noun.split(/\s+/).length <= 4);
    assert.ok(!/tiết sai/i.test(`bạn đang dùng ${noun} sai chỗ nào?`));
  });

  it("vi hook templates keep the topic as a whole phrase (no 'dùng Cách giữ laptop không sai')", () => {
    const script = buildThreeScripts({ topic: "Cách giữ laptop không bị nóng khi làm việc", language: "vi" })[0]!;
    const texts = generateHooks({ topic: "Cách giữ laptop không bị nóng khi làm việc", script, language: "vi" }).map((h) => h.text);
    assert.ok(texts.includes("Câu hỏi nhanh: bạn có đang làm sai cách giữ laptop không bị nóng khi làm việc?"), texts.join(" | "));
    assert.ok(texts.includes("Cách giữ laptop không bị nóng khi làm việc: ba giây nữa bạn sẽ nhìn khác đi."));
    assert.ok(texts.every((t) => !/dùng .* sai chỗ nào/.test(t)));
    const rule = generateHooks({ topic: "Rule 24 giờ trước khi mua đồ", script, language: "vi" }).map((h) => h.text);
    assert.ok(rule.includes("Câu hỏi nhanh: bạn có đang làm sai Rule 24 giờ trước khi mua đồ?"), rule.join(" | "));
  });
});

describe("M15.1 content coverage + dedupe", () => {
  it("detects list coverage gaps and dedupes CTA", () => {
    const gap = detectListCoverageGap(
      "5 công cụ AI giúp bạn. Đầu tiên, ChatGPT. Tò mò muốn biết? Hãy xem video."
    );
    assert.ok(gap && /list_coverage_gap/.test(gap));
    const ok = detectListCoverageGap(
      "3 mẹo TypeScript. Đầu tiên: strict. Thứ hai: module nhỏ. Thứ ba: type edge."
    );
    assert.equal(ok, null);
    const dup = dedupeSpokenScript(
      "Save clip này và follow. Save clip này và follow."
    );
    assert.equal(dup.split("Save clip").length - 1, 1);
    const sub = sanitizeSpokenScript(
      "Body one. Save clip này và follow để xem tiếp. Save clip này và follow để xem tiếp."
    );
    assert.equal(sub.split("Save clip").length - 1, 1);
  });
});

describe("ContentIntelligenceEngine", () => {
  it("resolves a full report offline for Vietnamese topic", async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "m15-content-"));
    const engine = new ContentIntelligenceEngine();
    const report = await engine.resolveAll({
      jobId: "test-m15-1",
      topic: "3 mẹo dùng TypeScript practical",
      language: "vi",
      category: "technology",
      researchSummary: "TypeScript catches type errors before runtime.",
      researchClaims: [
        { claim: "TypeScript catches type errors before runtime.", confidence: 0.8, sources: ["research_brief"] },
      ],
      durationTargetSec: 22,
      workDir,
    });
    assert.equal(report.scripts.length, 3);
    assert.ok(report.selectedScript.style);
    assert.ok(report.hooks.length >= 2);
    assert.ok(report.story.length >= 4);
    assert.ok(report.optimizedScript.length > 40);
    assert.ok(report.scores.overall >= 0);
    assert.ok(fs.existsSync(path.join(workDir, "content_report.json")));
  });

  it("board topics lock educational script and skip làm-sai curiosity hooks", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mb-board-"));
    const engine = new ContentIntelligenceEngine();
    const report = await engine.resolveAll({
      jobId: "test-board-memory-lock",
      topic: "Bộ nhớ máy tính: cache và RAM",
      language: "vi",
      durationTargetSec: 22,
      workDir: dir,
    });
    assert.equal(report.selectedScript.style, "educational");
    assert.doesNotMatch(report.optimizedScript, /WebAssembly|WASM/i);
    assert.doesNotMatch(report.selectedHook.text, /làm sai/i);
    assert.match(report.optimizedScript, /cache|RAM|CPU|L1|bộ nhớ/i);
  });

  it("does not throw Assignment-to-const when sanitizing MathBits algorithm topics", async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "m15-mathbits-"));
    const engine = new ContentIntelligenceEngine();
    const report = await engine.resolveAll({
      jobId: "test-mathbits-bs",
      topic: "Binary Search tìm kiếm nhị phân",
      language: "vi",
      researchSummary: "Binary Search cần mảng đã sort; mỗi bước bỏ một nửa khoảng tìm.",
      researchClaims: [
        {
          claim: "Binary Search cần mảng đã sort; mỗi bước bỏ một nửa khoảng tìm.",
          confidence: 0.72,
          sources: ["local_niche_bank"],
        },
      ],
      durationTargetSec: 25,
      workDir,
    });
    assert.ok(report.optimizedScript.length > 20);
    assert.match(report.selectedTopic.title, /Binary Search|tìm kiếm/i);
  });
});

describe("hook enrichment honesty", () => {
  it("does not ship Tip body placeholder filler in contentEngine", async () => {
    const { fileURLToPath } = await import("node:url");
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "contentEngine.ts"), "utf8");
    assert.equal(src.includes("Tip body placeholder for hook enrichment."), false);
  });

  it("returns verified bilingual STEM facts (not generic study tips) for newly covered academic topics", async () => {
    const { nicheSpokenFacts } = await import("./nicheFacts.js");
    for (const topic of [
      "Quantum Computing",
      "Eigenvalues and Eigenvectors",
      "Maxwell's Equations",
      "General Relativity",
      "Turing Machine Halting Problem",
      "Plate Tectonics Subduction",
    ]) {
      const viFacts = nicheSpokenFacts(topic, "vi");
      const enFacts = nicheSpokenFacts(topic, "en");
      assert.ok(viFacts.length >= 3, `Expected >= 3 VI facts for ${topic}`);
      assert.ok(enFacts.length >= 3, `Expected >= 3 EN facts for ${topic}`);
      assert.doesNotMatch(viFacts.join(" "), /bắt đầu bằng một ví dụ nhỏ bạn làm được trong 2 phút/i);
      assert.doesNotMatch(enFacts.join(" "), /start with a tiny example you can finish in two minutes/i);
    }
  });
});
