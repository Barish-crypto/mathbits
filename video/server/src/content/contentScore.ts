/**
 * Content quality gate — explainable heuristic scores.
 * Explicitly NOT a predictor of TikTok views.
 */
import type {
  ContentScores,
  FactClaim,
  HookCandidate,
  RetentionIssue,
  ScriptVariant,
  StoryBeat,
} from "./types.js";
import { CONTENT_SCORE_PASS } from "./types.js";
import { factCheckSummary } from "./factCheck.js";

export const SCORE_DISCLAIMER =
  "Scores are explainable editorial heuristics for local QA — they do not predict TikTok views, watch time, or virality.";

export function scoreContent(opts: {
  hook: HookCandidate;
  script: ScriptVariant;
  story: StoryBeat[];
  retentionIssues: RetentionIssue[];
  claims: FactClaim[];
}): { scores: ContentScores; contentPassed: boolean; failReasons: string[] } {
  const { unsupportedCount, accuracyHeuristic } = factCheckSummary(opts.claims);
  const explain: Record<string, string> = {};

  const hookStrength = Math.round(
    opts.hook.strengthScore * 0.7 + (opts.hook.relevant ? 20 : 0) - opts.hook.misleadingRisk * 0.25
  );
  explain.hookStrength = `From hook strength=${opts.hook.strengthScore}, relevant=${opts.hook.relevant}, misleadingRisk=${opts.hook.misleadingRisk}`;

  const clarity = Math.min(
    100,
    Math.round(
      50 +
        (opts.script.wordCount >= 40 && opts.script.wordCount <= 120 ? 25 : 5) +
        (opts.script.body.split(/(?<=[.!?])/).length <= 4 ? 15 : 0)
    )
  );
  explain.clarity = `Word count ${opts.script.wordCount}; fewer dense clauses score higher.`;

  const roles = new Set(opts.story.map((b) => b.role));
  const storyStructure = Math.min(
    100,
    Math.round(30 + roles.size * 10 + (roles.has("hook") && roles.has("cta") ? 15 : 0))
  );
  explain.storyStructure = `Beats present: ${[...roles].join(", ")}`;

  const informationValue = Math.min(
    100,
    Math.round(40 + Math.min(40, opts.claims.filter((c) => c.kind === "fact").length * 12))
  );
  explain.informationValue = `Fact-shaped claims counted (not external verification).`;

  const accuracy = accuracyHeuristic;
  explain.accuracy = `Unsupported claims=${unsupportedCount}; no invented citations.`;

  const originality = Math.min(
    100,
    Math.round(55 + (opts.script.style === "storytelling" ? 10 : 5) - (opts.hook.misleadingRisk > 40 ? 15 : 0))
  );
  explain.originality = `Style=${opts.script.style}; penalize misleading hook patterns.`;

  const warnCount = opts.retentionIssues.filter((i) => i.severity === "warning").length;
  const retentionPotential = Math.max(0, Math.min(100, 75 - warnCount * 12));
  explain.retentionPotential = `Retention warnings=${warnCount} (heuristic pacing — not predicted watch time).`;

  const ctaQuality = Math.min(
    100,
    Math.round(
      40 +
        (opts.script.cta.length >= 12 ? 20 : 0) +
        (/follow|save|theo dõi|lưu/i.test(opts.script.cta) ? 25 : 5) +
        (!/click the link|buy now/i.test(opts.script.cta) ? 10 : -20)
    )
  );
  explain.ctaQuality = `CTA length/soft-ask checked; hard-sell penalized.`;

  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const parts = {
    hookStrength: clamp(hookStrength),
    clarity: clamp(clarity),
    storyStructure: clamp(storyStructure),
    informationValue: clamp(informationValue),
    accuracy: clamp(accuracy),
    originality: clamp(originality),
    retentionPotential: clamp(retentionPotential),
    ctaQuality: clamp(ctaQuality),
  };
  const overall = clamp(
    parts.hookStrength * 0.16 +
      parts.clarity * 0.12 +
      parts.storyStructure * 0.14 +
      parts.informationValue * 0.12 +
      parts.accuracy * 0.16 +
      parts.originality * 0.08 +
      parts.retentionPotential * 0.12 +
      parts.ctaQuality * 0.1
  );

  const failReasons: string[] = [];
  if (parts.hookStrength < 40) failReasons.push("weak_hook");
  if (parts.accuracy < 45) failReasons.push("accuracy_too_low");
  if (unsupportedCount >= 3) failReasons.push("too_many_unsupported_claims");
  if (opts.hook.misleadingRisk >= 50) failReasons.push("misleading_hook");
  if (overall < CONTENT_SCORE_PASS) failReasons.push(`content_score_below_${CONTENT_SCORE_PASS}`);

  const contentPassed =
    failReasons.length === 0 && overall >= CONTENT_SCORE_PASS && opts.hook.relevant;

  return {
    scores: {
      ...parts,
      overall,
      explain,
      disclaimer: SCORE_DISCLAIMER,
    },
    contentPassed,
    failReasons: [...new Set(failReasons)],
  };
}

export { CONTENT_SCORE_PASS };
