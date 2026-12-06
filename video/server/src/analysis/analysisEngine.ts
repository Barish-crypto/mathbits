/**
 * Analysis Intelligence Engine — M15.3.2 timeline-integrity calibrated entrypoint.
 */
import path from "node:path";
import {
  appendLearningMemory,
  emptyJobSkeleton,
  newAnalysisJobId,
  saveJob,
} from "./analysisStore.js";
import { analyzeFailures, buildLearningEntries, buildRecommendations, buildSeparateScores } from "./feedback.js";
import { suggestHookAbFromLibrary } from "./experiments.js";
import { analysisSampleDir, resolveArtifacts, runModules } from "./orchestrator.js";
import { notConnected } from "./performance.js";
import { buildAnalysisCacheKey, readCache, writeCache } from "./analysisCache.js";
import { ANALYZER_VERSION, RUBRIC_VERSION } from "./calibration.js";
import {
  ANALYSIS_ENGINE_VERSION,
  ANALYSIS_PROMPT_VERSION,
  type AnalysisJobRecord,
  type AnalysisMode,
  type AnalysisRunInput,
  type Mp4Inspection,
} from "./types.js";
import { logger } from "../utils/logger.js";

function redact(s: string): string {
  return s.replace(/(api[_-]?key|token|secret|password)\s*[:=]\s*\S+/gi, "$1=[REDACTED]");
}

function deriveQualityStatus(job: AnalysisJobRecord): AnalysisJobRecord["qualityStatus"] {
  const mods = job.modules.filter((m) => m.status !== "skipped");
  if (!mods.length) return "UNKNOWN";
  if (mods.some((m) => m.qualityPassed === false || m.status === "failed")) return "FAIL";
  if (mods.some((m) => m.status === "partial" || m.status === "insufficient_evidence" || m.score == null)) {
    return "PARTIAL";
  }
  if (mods.every((m) => m.qualityPassed === true || m.status === "completed")) return "PASS";
  return "PARTIAL";
}

export class AnalysisIntelligenceEngine {
  async run(input: AnalysisRunInput): Promise<AnalysisJobRecord> {
    const mode: AnalysisMode = input.mode || "full";
    const force = !!input.forceReanalyze;

    // Resolve artifacts early for cache key
    let artifacts = resolveArtifacts(input.videoJobId, input.workDir);
    if (artifacts && input.script) artifacts = { ...artifacts, script: input.script };

    const { key, contentHash } = buildAnalysisCacheKey({
      videoPath: artifacts?.mp4Path,
      workDir: artifacts?.workDir || input.workDir,
      mode,
      force,
    });

    if (!force) {
      const cached = readCache(key);
      if (cached.hit && cached.record) {
        const clone: AnalysisJobRecord = {
          ...cached.record,
          id: newAnalysisJobId(),
          historyParentId: input.historyParentId || cached.record.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          cache: { key, hit: true, contentHash, forced: false },
        };
        saveJob(clone);
        logger.info("analysis cache hit", { key: key.slice(0, 12), mode });
        return clone;
      }
    }

    const id = newAnalysisJobId();
    const job = emptyJobSkeleton({
      id,
      mode,
      status: "pending",
      videoJobId: input.videoJobId,
      workDir: input.workDir || artifacts?.workDir,
      topic: input.topic,
      language: input.language || "vi",
      tenantUserId: input.tenantUserId,
      demo: !!input.demo,
      historyParentId: input.historyParentId,
    });
    job.cache = { key, hit: false, contentHash, forced: force };
    job.engineVersion = ANALYSIS_ENGINE_VERSION;
    job.promptVersion = ANALYSIS_PROMPT_VERSION;
    saveJob(job);

    job.status = "running";
    job.startedAt = new Date().toISOString();
    job.updatedAt = job.startedAt;
    saveJob(job);

    const timeoutRaw =
      typeof input.timeoutMs === "number" && Number.isFinite(input.timeoutMs) && input.timeoutMs > 0
        ? input.timeoutMs
        : 120_000;
    const moduleTimeoutMs = Math.max(5_000, Math.min(timeoutRaw, 180_000));

    try {
      if (!artifacts && (input.script || input.topic)) {
        artifacts = {
          workDir: input.workDir || path.resolve(process.cwd(), "outputs", "analysis", "ephemeral", id),
          script: input.script,
          topic: input.topic,
          language: input.language || "vi",
          framePaths: [],
        };
      }

      if (artifacts?.topic && !job.topic) job.topic = artifacts.topic;
      if (artifacts?.workDir) job.workDir = artifacts.workDir;

      const sampleDir = analysisSampleDir(id);
      const { modules, performance } = await runModules({
        mode,
        artifacts,
        sampleDir,
        moduleTimeoutMs,
        performanceCsvPath: input.performanceCsvPath,
        videoJobId: input.videoJobId,
      });

      job.modules = modules;
      job.performance = performance || notConnected();
      job.scores = buildSeparateScores(modules, job.performance);
      const failures = analyzeFailures(modules);
      job.recommendations = buildRecommendations({
        modules,
        scores: job.scores,
        performance: job.performance,
        failures,
      });
      job.learning = buildLearningEntries({
        jobId: id,
        failures,
        recommendations: job.recommendations,
      });
      appendLearningMemory(job.learning);

      if (mode === "full" || mode === "deep" || mode === "content") {
        try {
          const exp = suggestHookAbFromLibrary(job.topic || input.topic || "topic");
          job.experiments = [exp];
        } catch (e) {
          logger.warn("analysis experiment seed skipped", {
            error: redact(e instanceof Error ? e.message : String(e)),
          });
        }
      }

      const mp4Mod = modules.find((m) => m.module === "mp4" && m.data);
      if (mp4Mod?.data) {
        job.mp4 = mp4Mod.data as unknown as Mp4Inspection;
      }

      const timedOut = modules.some((m) => (m.summary || "").includes("timeout:") || (m.provenance.error || "").includes("timeout:"));
      if (timedOut) {
        // Timeout must never look like clean success
        for (const m of modules) {
          if ((m.summary || "").includes("timeout:") || (m.provenance.error || "").includes("timeout:")) {
            m.status = "failed";
            m.calibratedStatus = "FAILED";
            m.score = null;
            m.qualityPassed = false;
          }
        }
      }

      const hardFail = modules.every((m) => m.status === "failed" || m.status === "skipped") && modules.length > 0;
      const anyOk = modules.some((m) =>
        ["completed", "partial", "insufficient_evidence", "not_connected"].includes(m.status)
      );
      if (!anyOk && hardFail) {
        job.status = "failed";
        job.error = "All modules failed or skipped — no validated success";
      } else {
        job.status = "completed";
      }
      job.qualityStatus = deriveQualityStatus(job);
      job.completedAt = new Date().toISOString();
      job.updatedAt = job.completedAt;
      job.engineVersion = ANALYZER_VERSION;
      job.promptVersion = RUBRIC_VERSION;
      saveJob(job);
      writeCache(key, job);
      return job;
    } catch (e) {
      const msg = redact(e instanceof Error ? e.message : String(e));
      logger.error("analysis job failed", { id, error: msg });
      job.status = "failed";
      job.qualityStatus = "FAIL";
      job.error = msg;
      job.completedAt = new Date().toISOString();
      job.updatedAt = job.completedAt;
      saveJob(job);
      return job;
    }
  }
}
