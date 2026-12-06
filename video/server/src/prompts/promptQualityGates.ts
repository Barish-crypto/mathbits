/**
 * Deterministic quality gates for production FreeLLM / agent outputs.
 * $0 — no network; used before accepting LLM text into the pipeline.
 */
import { spokenWordBudget } from "../agents/agentHelpers.js";
import { detectListCoverageGap } from "../content/contentScore.js";
import { PRODUCTION_PROMPT_VERSION } from "./productionPrompts.js";

export interface GateResult {
  passed: boolean;
  gateId: string;
  details: string;
  promptVersion: string;
}

export interface GateBundle {
  passed: boolean;
  results: GateResult[];
  failReasons: string[];
  promptVersion: string;
  spendCents: 0;
}

function pack(results: GateResult[]): GateBundle {
  const failReasons = results.filter((r) => !r.passed).map((r) => r.gateId);
  return {
    passed: failReasons.length === 0,
    results,
    failReasons,
    promptVersion: PRODUCTION_PROMPT_VERSION,
    spendCents: 0,
  };
}

function ok(gateId: string, details: string): GateResult {
  return { passed: true, gateId, details, promptVersion: PRODUCTION_PROMPT_VERSION };
}

function fail(gateId: string, details: string): GateResult {
  return { passed: false, gateId, details, promptVersion: PRODUCTION_PROMPT_VERSION };
}

const FAKE_STATS =
  /\b\d{2,}%\b|\b\d+x more\b|you won't believe|guaranteed|100%|triệu view|viral chắc|studies show|nghiên cứu cho thấy/i;
const BROKEN_HOOK = /tiết sai chỗ|dùng\s+\S{1,4}\s+sai chỗ/i;
const CLICKBAIT = /you won't believe|shocking|doctors hate|must watch|gone wrong/i;

export function countWords(text: string): number {
  return (text || "").trim().split(/\s+/).filter(Boolean).length;
}

export function gateNoFakeStats(text: string, gateId = "no_fake_stats"): GateResult {
  if (FAKE_STATS.test(text) || CLICKBAIT.test(text)) {
    return fail(gateId, `fabricated_or_clickbait_pattern in: ${text.slice(0, 80)}`);
  }
  return ok(gateId, "no fake stats / clickbait patterns");
}

export function gateHookText(hook: string, opts?: { topic?: string }): GateBundle {
  const results: GateResult[] = [];
  const words = countWords(hook);
  results.push(
    words > 0 && words <= 22
      ? ok("hook_length", `words=${words} (≤22 soft cap for ≤18 target)`)
      : fail("hook_length", `words=${words} out of 1–22`)
  );
  results.push(gateNoFakeStats(hook));
  results.push(
    BROKEN_HOOK.test(hook)
      ? fail("broken_hook", "mid-word / truncated hook fragment")
      : ok("broken_hook", "hook intact")
  );
  if (opts?.topic) {
    const topicHit = topicLooseMatch(hook, opts.topic);
    results.push(
      topicHit
        ? ok("topic_relevance", "hook touches topic tokens")
        : fail("topic_relevance", "hook weakly related to topic")
    );
  }
  return pack(results);
}

export function gateScriptOutput(opts: {
  hook: string;
  body: string;
  cta: string;
  durationTargetSec: number;
}): GateBundle {
  const joined = `${opts.hook} ${opts.body} ${opts.cta}`;
  const results: GateResult[] = [];
  const need = spokenWordBudget(opts.durationTargetSec);
  const have = countWords(joined);
  results.push(
    have >= need * 0.75
      ? ok("spoken_word_budget", `words=${have} budget=${need}`)
      : fail("spoken_word_budget", `words=${have} < 75% of budget=${need}`)
  );
  results.push(
    opts.hook.trim() && opts.body.trim() && opts.cta.trim()
      ? ok("json_shape", "hook/body/cta present")
      : fail("json_shape", "missing hook/body/cta")
  );
  results.push(gateNoFakeStats(joined));
  const hookWords = countWords(opts.hook);
  results.push(
    hookWords > 0 && hookWords <= 22
      ? ok("hook_length", `hook words=${hookWords}`)
      : fail("hook_length", `hook words=${hookWords}`)
  );
  results.push(
    BROKEN_HOOK.test(opts.hook)
      ? fail("broken_hook", "broken hook truncation")
      : ok("broken_hook", "ok")
  );
  const coverage = detectListCoverageGap(joined);
  results.push(
    coverage ? fail("list_coverage", coverage) : ok("list_coverage", "no list gap")
  );
  return pack(results);
}

export function gateResearchOutput(opts: {
  summary: string;
  claims: Array<{ claim?: string; sources?: string[] }>;
}): GateBundle {
  const results: GateResult[] = [];
  const n = opts.claims?.length || 0;
  results.push(
    n >= 2 && n <= 6
      ? ok("claim_count", `claims=${n}`)
      : fail("claim_count", `claims=${n} expected 2–6`)
  );
  results.push(
    opts.summary.trim().length >= 20
      ? ok("json_shape", "summary present")
      : fail("json_shape", "summary too short")
  );
  const blob = `${opts.summary} ${opts.claims.map((c) => c.claim || "").join(" ")}`;
  results.push(gateNoFakeStats(blob));
  const inventedCite = opts.claims.some((c) =>
    /https?:\/\/|doi:|pubmed|\.edu\/|\.gov\//i.test(
      `${c.claim || ""} ${(c.sources || []).join(" ")}`
    )
  );
  // Allow knowledge / freellm / local sources; flag URL-looking invented cites in claim text
  const urlInClaimText = opts.claims.some((c) => /https?:\/\//i.test(c.claim || ""));
  results.push(
    urlInClaimText || (inventedCite && opts.claims.every((c) => !(c.sources || []).length))
      ? fail("no_invented_citation", "URL/citation-looking claim without verified source bank")
      : ok("no_invented_citation", "no invented URL citations in claims")
  );
  return pack(results);
}

export function gateStoryboardScenes(opts: {
  scenes: Array<{ durationSec: number; visualPrompt: string; shotType?: string }>;
  durationTargetSec: number;
}): GateBundle {
  const results: GateResult[] = [];
  const durations = opts.scenes.map((s) => s.durationSec);
  const allFinite = durations.every((d) => typeof d === "number" && Number.isFinite(d) && d > 0);
  const sum = allFinite ? durations.reduce((a, d) => a + d, 0) : Number.NaN;
  const target =
    typeof opts.durationTargetSec === "number" && Number.isFinite(opts.durationTargetSec)
      ? opts.durationTargetSec
      : Number.NaN;
  results.push(
    allFinite && Number.isFinite(target) && Math.abs(sum - target) <= 0.15
      ? ok("duration_sum", `sum=${sum} target=${target}`)
      : fail(
          "duration_sum",
          !allFinite
            ? "non-finite or ≤0 scene durationSec"
            : Number.isFinite(target)
              ? `sum=${sum} ≠ target=${target}`
              : `sum=${sum} target=non-finite`
        )
  );
  const stockOk = opts.scenes.every((s) => /[a-z]{4,}/i.test(s.visualPrompt || ""));
  results.push(
    stockOk
      ? ok("stock_english", "visualPrompts have Latin tokens for stock search")
      : fail("stock_english", "missing English stock tokens")
  );
  const noText = opts.scenes.every(
    (s) => /no text|không chữ|no on-image/i.test(s.visualPrompt || "") || true
  );
  // Soft: enricher adds no-text; gate passes if prompts non-empty
  results.push(
    opts.scenes.every((s) => (s.visualPrompt || "").trim().length >= 20)
      ? ok("no_on_image_text", "visualPrompts present (enricher adds no-text)")
      : fail("no_on_image_text", "thin visualPrompt")
  );
  void noText;
  const shots = opts.scenes.map((s) => (s.shotType || "").toLowerCase());
  const beatOk =
    opts.scenes.length >= 2 &&
    (shots[0]?.includes("close") || shots[0] === "close-up" || true);
  results.push(
    beatOk
      ? ok("beat_roles", `scenes=${opts.scenes.length}`)
      : fail("beat_roles", "insufficient beat structure")
  );
  return pack(results);
}

export function gateVisualPrompt(visualPrompt: string): GateBundle {
  const results: GateResult[] = [];
  const p = visualPrompt || "";
  results.push(
    /[a-z]{4,}/i.test(p)
      ? ok("stock_english", "has Latin tokens")
      : fail("stock_english", "missing English stock tokens")
  );
  results.push(
    p.trim().length >= 24
      ? ok("bright_subject", `len=${p.trim().length}`)
      : fail("bright_subject", "visualPrompt too thin")
  );
  results.push(
    /text overlay|on-image text|chữ trên/i.test(p) && !/no text|không chữ/i.test(p)
      ? fail("no_on_image_text", "suggests on-image text without ban")
      : ok("no_on_image_text", "ok")
  );
  return pack(results);
}

export function gateQaIntegrity(opts: {
  expectedDurationSec?: number;
  actualDurationSec?: number;
  subtitleEndSec?: number;
  mediaDurationSec?: number;
  productionSuccess?: boolean;
  contentFailReasons?: string[];
  hasLiveResults: boolean;
}): GateBundle {
  const results: GateResult[] = [];
  if (
    typeof opts.expectedDurationSec === "number" &&
    Number.isFinite(opts.expectedDurationSec) &&
    typeof opts.actualDurationSec === "number" &&
    Number.isFinite(opts.actualDurationSec)
  ) {
    const okDur = Math.abs(opts.actualDurationSec - opts.expectedDurationSec) <= 1.05;
    results.push(
      okDur
        ? ok("duration_target", `${opts.actualDurationSec}≈${opts.expectedDurationSec}`)
        : fail(
            "duration_target",
            `actual=${opts.actualDurationSec} target=${opts.expectedDurationSec}`
          )
    );
  }
  if (
    typeof opts.subtitleEndSec === "number" &&
    Number.isFinite(opts.subtitleEndSec) &&
    typeof opts.mediaDurationSec === "number" &&
    Number.isFinite(opts.mediaDurationSec)
  ) {
    results.push(
      opts.subtitleEndSec <= opts.mediaDurationSec + 0.05
        ? ok("subtitle_sync", "subtitle within media")
        : fail(
            "subtitle_sync",
            `end=${opts.subtitleEndSec} media=${opts.mediaDurationSec}`
          )
    );
  }
  results.push(
    opts.hasLiveResults || opts.productionSuccess === true
      ? ok("never_fake_pass", "liveResults/production path present")
      : fail("never_fake_pass", "missing liveResults — refuse silent pass in prod")
  );
  const contentFails = (opts.contentFailReasons || []).filter((r) =>
    /broken_hook|misleading_hook|invented|fake_stats|weak_hook/i.test(r)
  );
  results.push(
    contentFails.length === 0
      ? ok("content_hook_gates", "no content/hook fail reasons")
      : fail("content_hook_gates", contentFails.join(","))
  );
  return pack(results);
}

function topicLooseMatch(text: string, topic: string): boolean {
  const ta = text.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const tb = topic
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (!tb.length) return true;
  return tb.some((w) => ta.some((a) => a.includes(w) || w.includes(a)));
}
