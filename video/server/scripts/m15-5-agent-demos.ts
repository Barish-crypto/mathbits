/**
 * M15.5 — 3 free demos @ 60s through FreeProductionPipeline ($0).
 * No publish, no push. Writes report under outputs/free/m15_5_demos/.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { FreeProductionPipeline } from "../src/pipeline/freeProductionPipeline.js";
import { QuotaStore } from "../src/providers/quotaStore.js";
import { getFFprobeCommand } from "../src/utils/platform.js";
import { parsePositiveDurationSec } from "../src/utils/finiteNumber.js";

process.env.COST_MODE = process.env.COST_MODE || "free_only";
process.env.DATABASE_PATH =
  process.env.DATABASE_PATH || path.resolve("C:/Project/video/server/data/reel_factory.db");
process.env.JWT_SECRET = process.env.JWT_SECRET || "local-nightly-jwt-secret-ai-reel-2026";
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "cd".repeat(32);
process.env.PIPELINE_AUTO_PUBLISH = "false";

const OUT_DIR = path.resolve("C:/Project/video/server/outputs/free/m15_5_demos");
const REPORT = path.join(OUT_DIR, "m15_5_demo_report.json");

const TOPICS = [
  "3 thói quen buổi sáng giúp tập trung học tiếng Anh — M15.5 demo 1",
  "Cách nhớ từ vựng nhanh trong 60 giây — M15.5 demo 2",
  "Sai lầm khi luyện nghe tiếng Anh mỗi ngày — M15.5 demo 3",
];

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
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const quotas = new QuotaStore(process.env.DATABASE_PATH);
  const daily0 = quotas.getDailyOutput();
  if (daily0.paused && daily0.produced < daily0.target) {
    quotas.setDailyPaused(false);
  }

  const pipeline = new FreeProductionPipeline(process.env.DATABASE_PATH);
  const demos: Record<string, unknown>[] = [];
  const targetSec = 60;

  for (let i = 0; i < TOPICS.length; i++) {
    const topic = TOPICS[i];
    console.log(JSON.stringify({ phase: "start", i: i + 1, topic, targetSec }));
    try {
      const result = await pipeline.produce({
        topic,
        language: "vi",
        userId: "m15-5-demo",
        styleHint: "faceless vertical bright educational",
        sceneCount: 4,
        durationTargetSec: targetSec,
        preferPollinations: true,
      });
      const ff = probe(result.outputPath);
      const dur = parsePositiveDurationSec(
        (ff as { format?: { duration?: string } }).format?.duration
      );
      const demo = {
        index: i + 1,
        topic,
        jobId: result.jobId,
        workflowId: result.workflowId,
        outputPath: result.outputPath,
        targetSec,
        ffprobeDurationSec: dur > 0 ? dur : null,
        durationOk: dur > 0 && Math.abs(dur - targetSec) <= 1.05,
        qualityScore: result.qualityScore,
        voiceDurationSec: result.voiceDurationSec,
        providersUsed: result.providersUsed,
        agentsRan: result.agents.filter((a) => a.status === "ran").map((a) => a.agent),
        agentsSkipped: result.agents
          .filter((a) => a.status === "skipped")
          .map((a) => ({ agent: a.agent, reason: a.reason })),
        agentLog: result.agents,
        ffprobe: ff,
        spentCents: 0,
      };
      demos.push(demo);
      // Copy mp4 into demo folder with stable name (do not overwrite other milestone demos)
      const dest = path.join(OUT_DIR, `demo_${i + 1}.mp4`);
      if (fs.existsSync(result.outputPath)) {
        fs.copyFileSync(result.outputPath, dest);
        (demo as { demoCopy?: string }).demoCopy = dest;
      }
      console.log(
        JSON.stringify({
          phase: "done",
          i: i + 1,
          duration: dur,
          durationOk: (demo as { durationOk: boolean }).durationOk,
          outputPath: result.outputPath,
        })
      );
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      demos.push({ index: i + 1, topic, error: err, targetSec, spentCents: 0 });
      console.log(JSON.stringify({ phase: "error", i: i + 1, error: err }));
    }
  }

  const daily = quotas.getDailyOutput();
  const report = {
    finishedAt: new Date().toISOString(),
    milestone: "M15.5",
    costMode: "free_only",
    spentCents: 0,
    daily: `${daily.produced}/${daily.target}`,
    demos,
    summary: {
      attempted: demos.length,
      ok: demos.filter((d) => !(d as { error?: string }).error).length,
      durationOk: demos.filter((d) => (d as { durationOk?: boolean }).durationOk).length,
    },
  };
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify({ phase: "report", path: REPORT, summary: report.summary }));
}

main().catch((e) => {
  console.error(JSON.stringify({ phase: "fatal", error: e instanceof Error ? e.message : String(e) }));
  process.exit(1);
});
