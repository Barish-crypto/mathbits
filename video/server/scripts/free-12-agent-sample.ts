/**
 * Render ≥1 free sample through WorkflowEngine.executePipeline (12 agents, free_only).
 * No TikTok publish. No git push.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { FreeProductionPipeline } from "../src/pipeline/freeProductionPipeline.js";
import { QuotaStore } from "../src/providers/quotaStore.js";
import { getFFprobeCommand } from "../src/utils/platform.js";

process.env.COST_MODE = process.env.COST_MODE || "free_only";
process.env.DATABASE_PATH =
  process.env.DATABASE_PATH || path.resolve("C:/Project/video/server/data/reel_factory.db");
process.env.JWT_SECRET = process.env.JWT_SECRET || "local-nightly-jwt-secret-ai-reel-2026";
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "cd".repeat(32);
// Never auto-publish
process.env.PIPELINE_AUTO_PUBLISH = "false";

const outReport = path.resolve(
  "C:/Project/video/server/outputs/free/free-12-agent-sample-report.json"
);

function probe(mp4: string): Record<string, unknown> {
  try {
    const out = execFileSync(
      getFFprobeCommand(),
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration,size,format_name",
        "-show_entries",
        "stream=codec_type,codec_name,width,height,r_frame_rate",
        "-of",
        "json",
        mp4,
      ],
      { encoding: "utf8" }
    );
    return JSON.parse(out) as Record<string, unknown>;
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

async function main() {
  const quotas = new QuotaStore(process.env.DATABASE_PATH);
  const daily0 = quotas.getDailyOutput();
  if (daily0.paused && daily0.produced < daily0.target) {
    quotas.setDailyPaused(false);
    console.log(JSON.stringify({ phase: "unpause", daily: `${daily0.produced}/${daily0.target}` }));
  }

  const pipeline = new FreeProductionPipeline(process.env.DATABASE_PATH);
  const topic =
    process.argv[2] || "3 mẹo học tiếng Anh mỗi ngày — free 12-agent pipeline";

  console.log(
    JSON.stringify({
      phase: "start",
      topic,
      costMode: process.env.COST_MODE,
      path: "FreeProduction → WorkflowEngine.executePipeline(freeOnlyLive)",
    })
  );

  const result = await pipeline.produce({
    topic,
    language: "vi",
    userId: "free-12-agent",
    styleHint: "faceless vertical bright educational",
    sceneCount: 3,
    durationTargetSec: 20,
    preferPollinations: true,
  });

  const ran = result.agents.filter((a) => a.status === "ran");
  const skipped = result.agents.filter((a) => a.status === "skipped");
  const ff = probe(result.outputPath);
  const daily = quotas.getDailyOutput();

  const report = {
    finishedAt: new Date().toISOString(),
    costMode: process.env.COST_MODE,
    spentCents: 0,
    daily: `${daily.produced}/${daily.target}`,
    jobId: result.jobId,
    workflowId: result.workflowId,
    outputPath: result.outputPath,
    providersUsed: result.providersUsed,
    qualityScore: result.qualityScore,
    voiceDurationSec: result.voiceDurationSec,
    sceneDurationsSec: result.sceneDurationsSec,
    agentsRan: ran.map((a) => ({ stage: a.stage, agent: a.agent, providers: a.providerHints })),
    agentsSkipped: skipped.map((a) => ({
      stage: a.stage,
      agent: a.agent,
      reason: a.reason,
    })),
    agentLog: result.agents,
    ffprobe: ff,
    noTikTokPublish: true,
  };

  fs.mkdirSync(path.dirname(outReport), { recursive: true });
  fs.writeFileSync(outReport, JSON.stringify(report, null, 2), "utf8");

  console.log(
    JSON.stringify({
      phase: "done",
      reportPath: outReport,
      outputPath: result.outputPath,
      workflowId: result.workflowId,
      ran: ran.map((a) => a.agent),
      skipped: skipped.map((a) => `${a.agent}: ${a.reason}`),
      duration: (ff as { format?: { duration?: string } }).format?.duration,
    })
  );
}

main().catch((e) => {
  console.error(
    JSON.stringify({
      phase: "error",
      error: e instanceof Error ? e.message : String(e),
    })
  );
  process.exit(1);
});
