/**
 * Analysis Intelligence Engine — M15.3 entrypoint.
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

export class AnalysisIntelligenceEngine {
  async run(input: AnalysisRunInput): Promise<AnalysisJobRecord> {
    const mode: AnalysisMode = input.mode || "full";
    const id = newAnalysisJobId();
    const job = emptyJobSkeleton({
      id,
      mode,
      status: "pending",
      videoJobId: input.videoJobId,
      workDir: input.workDir,
      topic: input.topic,
      language: input.language || "vi",
      tenantUserId: input.tenantUserId,
      demo: !!input.demo,
      historyParentId: input.historyParentId,
    });
    saveJob(job);

    job.status = "running";
    job.startedAt = new Date().toISOString();
    job.updatedAt = job.startedAt;
    saveJob(job);

    const moduleTimeoutMs = Math.max(5_000, Math.min(input.timeoutMs || 45_000, 120_000));

    try {
      let artifacts = resolveArtifacts(input.videoJobId, input.workDir);
      if (artifacts && input.script) {
        artifacts = { ...artifacts, script: input.script };
      } else if (!artifacts && (input.script || input.topic)) {
        // Synthetic artifact bag for content-only analysis without a free job dir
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

      // Optional hook A/B experiment scaffold (no fake significance)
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

      const hardFail = modules.every((m) => m.status === "failed" || m.status === "skipped") && modules.length > 0;
      const anyCompleted = modules.some((m) => m.status === "completed");
      if (!anyCompleted && hardFail) {
        job.status = "failed";
        job.error = "All modules failed or skipped — no validated success";
      } else {
        // Partial module failures still complete the job with honest per-module status
        job.status = "completed";
      }
      job.completedAt = new Date().toISOString();
      job.updatedAt = job.completedAt;
      job.engineVersion = ANALYSIS_ENGINE_VERSION;
      job.promptVersion = ANALYSIS_PROMPT_VERSION;
      saveJob(job);
      return job;
    } catch (e) {
      const msg = redact(e instanceof Error ? e.message : String(e));
      logger.error("analysis job failed", { id, error: msg });
      job.status = "failed";
      job.error = msg;
      job.completedAt = new Date().toISOString();
      job.updatedAt = job.completedAt;
      saveJob(job);
      return job;
    }
  }
}
