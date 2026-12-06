/**
 * Heuristic retention breakdown — NOT predicted watch time / real AWT.
 */
import { analyzeRetention } from "../content/retentionEngine.js";
import { envelope, meanConfidence, weightedScore, type BreakdownPart } from "./calibration.js";

export function retentionBreakdown(opts: {
  script: string;
  language?: string;
  beats?: Array<{ role: string; text: string }>;
  sceneCount?: number;
}) {
  const limitations = [
    "HEURISTIC RETENTION != REAL WATCH TIME",
    "No platform AWT/completion used",
    "Do not advertise % retention lift without experiments",
  ];
  const script = (opts.script || "").trim();
  if (!script) {
    return {
      ...envelope({
        score: null,
        status: "INSUFFICIENT_EVIDENCE",
        confidence: 1,
        evidence: ["no_script"],
        warnings: [],
        limitations,
        breakdown: [],
      }),
      issues: [] as ReturnType<typeof analyzeRetention>["issues"],
      dragFactors: [] as string[],
    };
  }

  const retention = analyzeRetention({
    script,
    beats: opts.beats as never,
    language: opts.language,
  });
  const sentences = script.split(/(?<=[.!?…])\s+/).filter(Boolean);
  const words = script.split(/\s+/).filter(Boolean);
  const hook = sentences[0] || "";
  const ending = sentences[sentences.length - 1] || "";
  const warnIssues = retention.issues.filter((i) => i.severity === "warning");
  const reps = retention.issues.filter((i) => i.kind === "repetition");
  const longs = retention.issues.filter((i) => i.kind === "long_sentence");
  const fillers = retention.issues.filter((i) => i.kind === "filler");

  const part = (
    id: string,
    score: number | null,
    reason: string,
    evidence: string[],
    confidence: number,
    weight = 1
  ): BreakdownPart => ({ id, score, reason, evidence, confidence, weight });

  const parts: BreakdownPart[] = [
    part(
      "hookStrength",
      Math.max(20, Math.min(95, 88 - Math.max(0, hook.split(/\s+/).length - 16) * 4)),
      `hookWords=${hook.split(/\s+/).length}`,
      [`hook="${hook.slice(0, 80)}"`],
      0.55,
      1.2
    ),
    part(
      "openingClarity",
      /[?]|bạn|you |why |sao /i.test(hook) ? 78 : 60,
      "question/address check",
      [`hookHasQuestionOrAddress=${/[?]|bạn|you /i.test(hook)}`],
      0.45
    ),
    part(
      "informationDensity",
      Math.max(30, Math.min(90, 40 + Math.min(40, words.length / 3))),
      `words=${words.length} sentences=${sentences.length}`,
      [`words=${words.length}`],
      0.5
    ),
    part(
      "storyProgression",
      opts.beats && opts.beats.length >= 4 ? 80 : opts.beats && opts.beats.length >= 3 ? 65 : 45,
      `beats=${opts.beats?.length ?? 0}`,
      [`roles=${(opts.beats || []).map((b) => b.role).join(",")}`],
      0.55
    ),
    part(
      "sceneVariation",
      opts.sceneCount == null
        ? null
        : Math.min(90, 40 + opts.sceneCount * 12),
      `sceneCount=${opts.sceneCount ?? "unknown"}`,
      [`sceneCount=${opts.sceneCount ?? "n/a"}`],
      opts.sceneCount == null ? 0.2 : 0.6
    ),
    part(
      "pacing",
      Math.max(0, 85 - longs.length * 18 - fillers.length * 8),
      `long_sentences=${longs.length} fillers=${fillers.length}`,
      longs.map((i) => i.detail.slice(0, 70)),
      0.7,
      1.3
    ),
    part(
      "curiosityGaps",
      /[?]|nhưng|tuy nhiên|bất ngờ|twist/i.test(script) ? 72 : 48,
      "curiosity cue scan",
      ["regex curiosity markers"],
      0.4
    ),
    part(
      "repetition",
      Math.max(0, 90 - reps.length * 22),
      `repetition_warnings=${reps.length}`,
      reps.map((i) => i.detail.slice(0, 70)),
      0.75,
      1.4
    ),
    part(
      "endingPayoff",
      ending.length > 12 ? 70 : 40,
      `ending="${ending.slice(0, 60)}"`,
      [`endingChars=${ending.length}`],
      0.45
    ),
    part(
      "ctaRelevance",
      /follow|save|theo dõi|lưu|thử|bắt đầu/i.test(ending) ? 78 : 50,
      "soft CTA lexical check",
      [`ending="${ending.slice(0, 60)}"`],
      0.5
    ),
  ];

  const score = weightedScore(parts);
  const dragFactors = parts
    .filter((p) => typeof p.score === "number" && Number.isFinite(p.score) && p.score < 55)
    .map((p) => `${p.id}=${p.score}: ${p.reason}`);

  // Explain educational-style collapse: heavy repetition + long sentences
  for (const i of warnIssues) {
    dragFactors.push(`issue:${i.kind}:${i.detail.slice(0, 80)}`);
  }

  const status = parts.some((p) => p.score == null) ? ("PARTIAL" as const) : ("COMPLETED" as const);

  return {
    ...envelope({
      score,
      status,
      confidence: meanConfidence(parts),
      evidence: [
        "kind=HEURISTIC",
        `heuristic_score=${score}`,
        `warnings=${warnIssues.length}`,
        "NOT_predicted_watch_time",
        "NOT_real_AWT",
        `calibration:repetition=${reps.length}`,
        `calibration:long_sentence=${longs.length}`,
        `calibration:filler=${fillers.length}`,
        ...dragFactors.slice(0, 8),
      ],
      warnings: warnIssues.map((i) => `${i.kind}:${i.detail.slice(0, 60)}`),
      limitations,
      breakdown: parts,
    }),
    issues: retention.issues,
    dragFactors,
  };
}
