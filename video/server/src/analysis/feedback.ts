/**
 * Feedback loop — separate scores, failure analysis, learning memory, RECOMMEND-only.
 */
import { randomUUID } from "node:crypto";
import type {
  AnalysisRecommendation,
  LearningMemoryEntry,
  ModuleResult,
  PerformanceMetrics,
  SeparateScores,
} from "./types.js";
import { ANALYSIS_ENGINE_VERSION, SCORE_DISCLAIMER } from "./types.js";
import { realPerformanceScore } from "./performance.js";

function avg(nums: number[]): number | null {
  const finite = nums.filter((n) => Number.isFinite(n));
  if (!finite.length) return null;
  return Math.round(finite.reduce((a, b) => a + b, 0) / finite.length);
}

function finiteScore(raw: unknown): raw is number {
  return typeof raw === "number" && Number.isFinite(raw);
}

export function buildSeparateScores(modules: ModuleResult[], performance: PerformanceMetrics): SeparateScores {
  const tech = modules.filter((m) => m.kind === "TECHNICAL" && finiteScore(m.score)).map((m) => m.score!);
  const edit = modules.filter((m) => m.kind === "EDITORIAL" && finiteScore(m.score)).map((m) => m.score!);
  const fact = modules.filter((m) => m.kind === "FACT" && finiteScore(m.score)).map((m) => m.score!);
  const heur = modules.filter((m) => m.kind === "HEURISTIC" && finiteScore(m.score)).map((m) => m.score!);
  return {
    technical: avg(tech),
    editorial: avg(edit),
    fact: avg(fact),
    heuristicRetention: avg(heur),
    realPerformance: realPerformanceScore(performance),
    disclaimer: SCORE_DISCLAIMER,
  };
}

export function analyzeFailures(modules: ModuleResult[]): string[] {
  const out: string[] = [];
  for (const m of modules) {
    if (m.status === "failed") out.push(`${m.module}:FAILED:${m.summary}`);
    if (m.status === "insufficient_evidence") out.push(`${m.module}:INSUFFICIENT_EVIDENCE`);
    if (m.qualityPassed === false) out.push(`${m.module}:QUALITY_FAIL`);
    if (finiteScore(m.score) && m.score < 50) {
      out.push(`${m.module}:LOW_SCORE:${m.score}`);
    }
    for (const f of m.findings) {
      if (/^fail:|unsupported|gateFailed=true|overclaim|malformed|black_/i.test(f)) {
        out.push(`${m.module}:${f}`);
      }
    }
  }
  return out.slice(0, 40);
}

export function buildRecommendations(opts: {
  modules: ModuleResult[];
  scores: SeparateScores;
  performance: PerformanceMetrics;
  failures: string[];
}): AnalysisRecommendation[] {
  const recs: AnalysisRecommendation[] = [];
  const push = (r: Omit<AnalysisRecommendation, "kind" | "reviewStatus">) => {
    if (!r.evidence.length) return; // RECOMMEND-only with evidence
    recs.push({ ...r, kind: "RECOMMEND", reviewStatus: "unreviewed" });
  };

  const hook = opts.modules.find((m) => m.module === "hook");
  if (hook && finiteScore(hook.score) && hook.score < 65) {
    push({
      message: "Strengthen the opening hook: shorter, concrete pain + micro-promise.",
      impact: "high",
      evidence: hook.evidence.concat(hook.findings.slice(0, 2)),
      confidence: 0.7,
      source: "hook_module",
    });
  }

  const fact = opts.modules.find((m) => m.module === "fact");
  const unsupported = fact?.findings.filter((f) => f.startsWith("unsupported:")).length || 0;
  if (unsupported > 0) {
    push({
      message: "Remove or hedge unsupported absolute/stat claims — do not invent citations.",
      impact: "high",
      evidence: (fact?.findings || []).filter((f) => f.startsWith("unsupported:")).slice(0, 3),
      confidence: 0.85,
      source: "fact_module",
    });
  }

  const visual = opts.modules.find((m) => m.module === "visual");
  if (visual?.findings.some((f) => /solidFallback|svgCount=[1-9]|visualPassed=false/i.test(f))) {
    push({
      message: "Improve visual diversity: prefer real stock frames over SVG/solid fallbacks.",
      impact: "medium",
      evidence: visual.findings.filter((f) => /solid|svg|fail|visualPassed/i.test(f)).slice(0, 4),
      confidence: 0.75,
      source: "visual_module",
    });
  }

  const audio = opts.modules.find((m) => m.module === "audio");
  if (audio?.findings.some((f) => /fail:|audioPassed=false/i.test(f))) {
    push({
      message: "Re-check voice/mix gates (silence, clipping, duration mismatch).",
      impact: "medium",
      evidence: audio.findings.filter((f) => /fail|audioPassed/i.test(f)).slice(0, 4),
      confidence: 0.8,
      source: "audio_module",
    });
  }

  const mp4 = opts.modules.find((m) => m.module === "mp4");
  if (
    mp4 &&
    typeof mp4.score === "number" &&
    Number.isFinite(mp4.score) &&
    mp4.score < 60
  ) {
    push({
      message: "Final MP4 failed technical gate — inspect streams/duration/size before publish.",
      impact: "high",
      evidence: mp4.findings.filter((f) => f.startsWith("fail:") || f.startsWith("bytes=")).slice(0, 5),
      confidence: 0.95,
      source: "mp4_module",
    });
  }

  const heur = opts.modules.find((m) => m.module === "feedback" && m.kind === "HEURISTIC");
  if (heur && typeof heur.score === "number" && Number.isFinite(heur.score) && heur.score < 55) {
    push({
      message: "Heuristic pacing issues detected (not real watch data) — shorten long sentences / cut repetition.",
      impact: "low",
      evidence: heur.findings.slice(0, 4).concat(["kind=HEURISTIC"]),
      confidence: 0.55,
      source: "retention_heuristic",
    });
  }

  if (opts.performance.status === "NOT_CONNECTED") {
    push({
      message: "Import real performance CSV or enter metrics to unlock REAL PERFORMANCE scoring.",
      impact: "low",
      evidence: [opts.performance.note, "status=NOT_CONNECTED"],
      confidence: 1,
      source: "performance_module",
    });
  } else if (
    opts.performance.connected &&
    finiteScore(opts.performance.completionRate) &&
    (opts.performance.completionRate <= 1
      ? opts.performance.completionRate
      : opts.performance.completionRate / 100) < 0.35
  ) {
    push({
      message: "Observed completion is low on imported metrics — test a tighter hook + earlier payoff.",
      impact: "high",
      evidence: [
        `completionRate=${opts.performance.completionRate}`,
        `source=${opts.performance.source}`,
        `status=${opts.performance.status}`,
      ],
      confidence: 0.7,
      source: "real_performance",
    });
  }

  // Deduplicate by message
  const seen = new Set<string>();
  return recs.filter((r) => {
    if (seen.has(r.message)) return false;
    seen.add(r.message);
    return true;
  });
}

export function buildLearningEntries(opts: {
  jobId: string;
  failures: string[];
  recommendations: AnalysisRecommendation[];
}): LearningMemoryEntry[] {
  const now = new Date().toISOString();
  const entries: LearningMemoryEntry[] = [];
  for (const f of opts.failures.slice(0, 8)) {
    entries.push({
      id: `learn-${randomUUID().slice(0, 8)}`,
      createdAt: now,
      source: "failure_analysis",
      evidence: [f],
      confidence: 0.7,
      version: ANALYSIS_ENGINE_VERSION,
      reviewStatus: "unreviewed",
      lesson: `Avoid recurrence: ${f}`,
      jobId: opts.jobId,
    });
  }
  for (const r of opts.recommendations.slice(0, 5)) {
    entries.push({
      id: `learn-${randomUUID().slice(0, 8)}`,
      createdAt: now,
      source: r.source,
      evidence: r.evidence,
      confidence: r.confidence,
      version: ANALYSIS_ENGINE_VERSION,
      reviewStatus: "unreviewed",
      lesson: r.message,
      jobId: opts.jobId,
    });
  }
  return entries;
}
