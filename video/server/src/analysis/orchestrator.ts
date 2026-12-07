/**
 * Analysis orchestrator — modes + per-module isolation.
 * One provider/module failure must not hang the whole analysis job.
 */
import fs from "node:fs";
import path from "node:path";
import type { AnalysisMode, ModuleName, ModuleResult, PerformanceMetrics } from "./types.js";
import {
  analyzeAudio,
  analyzeFact,
  analyzeHeuristicRetention,
  analyzeHook,
  analyzeMp4,
  analyzeScript,
  analyzeSubtitle,
  analyzeTopic,
  analyzeVisual,
  loadJobArtifacts,
  resolveFreeJobDir,
  type JobArtifacts,
} from "./modules.js";
import { loadPerformanceFromCsvPath, loadPerformanceFromDb, notConnected } from "./performance.js";

const MODE_MODULES: Record<AnalysisMode, ModuleName[]> = {
  quick: ["topic", "script", "hook", "mp4"],
  deep: ["topic", "script", "hook", "fact", "visual", "audio", "subtitle", "mp4", "feedback"],
  full: ["topic", "script", "hook", "fact", "visual", "audio", "subtitle", "mp4", "feedback", "performance"],
  content: ["topic", "script", "hook", "fact", "feedback"],
  script: ["script", "hook", "fact"],
  visual: ["visual", "mp4"],
  audio: ["audio", "subtitle"],
  performance: ["performance"],
};

export function modulesForMode(mode: AnalysisMode): ModuleName[] {
  return MODE_MODULES[mode] || MODE_MODULES.quick;
}

/** Module abort budget — NaN/≤0 → 60s (never setTimeout(NaN/Infinity)). */
export function resolveModuleTimeoutMs(ms: unknown, fallback = 60_000): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0
      ? Math.floor(fallback)
      : 60_000;
  return typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : fb;
}

async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  const budget = resolveModuleTimeoutMs(ms);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timeout:${label}:${budget}ms`)), budget);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function moduleError(module: ModuleName, kind: ModuleResult["kind"], err: unknown): ModuleResult {
  const msg = err instanceof Error ? err.message : String(err);
  return {
    module,
    status: "failed",
    kind,
    summary: msg,
    findings: [msg],
    evidence: [],
    provenance: {
      model: "orchestrator",
      promptVersion: "analysis-prompts-v1",
      engineVersion: "1.0.0",
      confidence: 0,
      evidence: [],
      status: "failed",
      error: msg,
    },
  };
}

export async function runModules(opts: {
  mode: AnalysisMode;
  artifacts: JobArtifacts | null;
  sampleDir: string;
  moduleTimeoutMs: number;
  performance?: PerformanceMetrics;
  publishedPostId?: string;
  performanceCsvPath?: string;
  /** When set, e2e-job-metrics CSV rows are filtered to this free job id */
  videoJobId?: string;
}): Promise<{ modules: ModuleResult[]; performance: PerformanceMetrics; artifacts: JobArtifacts | null }> {
  const wanted = modulesForMode(opts.mode);
  const modules: ModuleResult[] = [];
  let performance: PerformanceMetrics = opts.performance || notConnected();

  const art = opts.artifacts;

  for (const name of wanted) {
    const timeout = opts.moduleTimeoutMs;
    try {
      if (name === "performance") {
        if (opts.performanceCsvPath) {
          performance = loadPerformanceFromCsvPath(opts.performanceCsvPath, {
            jobId: opts.videoJobId,
          });
        } else if (opts.publishedPostId) {
          performance = loadPerformanceFromDb(opts.publishedPostId);
        } else if (!opts.performance) {
          performance = notConnected("Performance module: no CSV, manual entry, or published_post_id");
        }
        const jobRow = performance.jobMetrics?.[0];
        const findings = [
          `status=${performance.status}`,
          `source=${performance.source}`,
          `format=${performance.format || "unknown"}`,
          performance.note,
          typeof performance.views === "number" && Number.isFinite(performance.views)
            ? `views=${performance.views}`
            : "views=absent",
          "scrapedTikTok=false",
        ];
        if (jobRow) {
          findings.push(
            `jobId=${jobRow.jobId}`,
            typeof jobRow.qualityScore === "number" && Number.isFinite(jobRow.qualityScore)
              ? `quality_score=${jobRow.qualityScore}[REAL_METRIC]`
              : "quality_score=ABSENT",
            typeof jobRow.ffprobeDurationSec === "number" && Number.isFinite(jobRow.ffprobeDurationSec)
              ? `ffprobe_duration_sec=${jobRow.ffprobeDurationSec}[REAL_METRIC]`
              : "ffprobe_duration_sec=ABSENT",
            jobRow.firstDivergenceStage
              ? `first_divergence_stage=${jobRow.firstDivergenceStage}[HEURISTIC]`
              : "first_divergence_stage=ABSENT"
          );
        }
        modules.push({
          module: "performance",
          status: "completed",
          kind: "REAL_PERFORMANCE",
          score: performance.connected ? undefined : undefined,
          summary: `${performance.status} · source=${performance.source} · format=${performance.format || "unknown"}`,
          findings,
          evidence: [performance.note, `status=${performance.status}`, "scrapedTikTok=false"],
          provenance: {
            model: "performance.ts",
            promptVersion: "analysis-prompts-v1",
            engineVersion: "1.0.0",
            confidence: performance.connected ? 0.9 : 1,
            evidence: [performance.note, `format=${performance.format || "unknown"}`],
            status: "completed",
          },
          data: performance as unknown as Record<string, unknown>,
        });
        continue;
      }

      if (!art) {
        modules.push(moduleError(name, "TECHNICAL", new Error("No job artifacts — provide videoJobId or workDir")));
        continue;
      }

      let result: ModuleResult;
      switch (name) {
        case "topic":
          result = await withTimeout(Promise.resolve(analyzeTopic(art)), timeout, name);
          break;
        case "script":
          result = await withTimeout(Promise.resolve(analyzeScript(art)), timeout, name);
          break;
        case "hook":
          result = await withTimeout(Promise.resolve(analyzeHook(art)), timeout, name);
          break;
        case "fact":
          result = await withTimeout(Promise.resolve(analyzeFact(art)), timeout, name);
          break;
        case "visual":
          result = await withTimeout(Promise.resolve(analyzeVisual(art)), timeout, name);
          break;
        case "audio":
          result = await withTimeout(Promise.resolve(analyzeAudio(art)), timeout, name);
          break;
        case "subtitle":
          result = await withTimeout(Promise.resolve(analyzeSubtitle(art)), timeout, name);
          break;
        case "mp4":
          result = await withTimeout(analyzeMp4(art, opts.sampleDir), timeout, name);
          break;
        case "feedback":
          result = await withTimeout(Promise.resolve(analyzeHeuristicRetention(art)), timeout, name);
          break;
        default:
          result = moduleError(name, "TECHNICAL", new Error(`unknown module ${name}`));
      }
      modules.push(result);
    } catch (e) {
      const kind =
        name === "fact"
          ? "FACT"
          : name === "feedback"
            ? "HEURISTIC"
            : name === "topic" || name === "script" || name === "hook"
              ? "EDITORIAL"
              : "TECHNICAL";
      modules.push(moduleError(name, kind, e));
    }
  }

  return { modules, performance, artifacts: art };
}

export function resolveArtifacts(videoJobId?: string, workDir?: string): JobArtifacts | null {
  const dir = workDir || (videoJobId ? resolveFreeJobDir(videoJobId) || undefined : undefined);
  if (!dir || !fs.existsSync(dir)) return null;
  return loadJobArtifacts(dir);
}

export function analysisSampleDir(jobId: string): string {
  return path.resolve(process.cwd(), "outputs", "analysis", "jobs", `${jobId}_frames`);
}
