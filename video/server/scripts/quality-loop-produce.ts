/**
 * Quality-loop: produce ≥2 free sample videos with improved pipeline.
 * No TikTok publish / no OAuth. COST_MODE=free_only.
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

const topicsPath = path.resolve(
  process.argv[2] || "C:/Project/video/server/scripts/quality-loop-topics.json"
);
const outReport = path.resolve("C:/Project/video/server/outputs/free/quality-loop-report.json");
const oldReportPath = path.resolve("C:/Project/video/server/outputs/free/batch-report.json");

type Topic = { topic: string; style?: string };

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

function summarizeOldBatch(): unknown {
  if (!fs.existsSync(oldReportPath)) return null;
  try {
    const old = JSON.parse(fs.readFileSync(oldReportPath, "utf8")) as {
      results?: Array<{
        topic?: string;
        outputPath?: string;
        providersUsed?: Record<string, string>;
        ffprobe?: { format?: { duration?: string; size?: string } };
      }>;
    };
    return (old.results || []).map((r) => ({
      topic: r.topic,
      outputPath: r.outputPath,
      duration: r.ffprobe?.format?.duration,
      size: r.ffprobe?.format?.size,
      images: Object.entries(r.providersUsed || {})
        .filter(([k]) => k.startsWith("image_"))
        .map(([, v]) => v),
    }));
  } catch {
    return null;
  }
}

async function main() {
  const topics = JSON.parse(fs.readFileSync(topicsPath, "utf8")) as Topic[];
  const pipeline = new FreeProductionPipeline(process.env.DATABASE_PATH);
  const quotas = new QuotaStore(process.env.DATABASE_PATH);
  // Unpause if a prior batch paused after target — quality loop needs room under target
  const daily0 = quotas.getDailyOutput();
  if (daily0.paused && daily0.produced < daily0.target) {
    quotas.setDailyPaused(false);
    console.log(JSON.stringify({ phase: "unpause", daily: `${daily0.produced}/${daily0.target}` }));
  }

  const results: Array<Record<string, unknown>> = [];
  let stoppedReason: string | undefined;

  for (let i = 0; i < topics.length; i++) {
    const t = topics[i];
    const dailyBefore = quotas.getDailyOutput();
    if (dailyBefore.paused || dailyBefore.produced >= dailyBefore.target) {
      stoppedReason = `Daily paused/target (${dailyBefore.produced}/${dailyBefore.target})`;
      break;
    }
    console.log(JSON.stringify({ phase: "start_item", index: i + 1, topic: t.topic }));
    try {
      const result = await pipeline.produce({
        topic: t.topic,
        language: "vi",
        userId: "quality-loop",
        styleHint: t.style || "faceless vertical bright",
        sceneCount: 3,
        durationTargetSec: 20,
        preferPollinations: true,
      });
      const daily = quotas.getDailyOutput();
      const ff = probe(result.outputPath);
      const item = {
        ok: true,
        topic: t.topic,
        jobId: result.jobId,
        outputPath: result.outputPath,
        providersUsed: result.providersUsed,
        qualityScore: result.qualityScore,
        voiceDurationSec: result.voiceDurationSec,
        sceneDurationsSec: result.sceneDurationsSec,
        spentCents: 0,
        daily: `${daily.produced}/${daily.target}`,
        ffprobe: ff,
      };
      results.push(item);
      console.log(
        JSON.stringify({
          phase: "item_done",
          jobId: result.jobId,
          outputPath: result.outputPath,
          providersUsed: result.providersUsed,
          voiceDurationSec: result.voiceDurationSec,
          sceneDurationsSec: result.sceneDurationsSec,
          duration: (ff as { format?: { duration?: string } }).format?.duration,
        })
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      results.push({ ok: false, topic: t.topic, error: msg });
      console.log(JSON.stringify({ phase: "item_fail", topic: t.topic, error: msg }));
      if (/exhausted|rate limit|429|paused|target reached|quota/i.test(msg)) {
        stoppedReason = msg;
        break;
      }
    }
  }

  const daily = quotas.getDailyOutput();
  const report = {
    finishedAt: new Date().toISOString(),
    costMode: process.env.COST_MODE,
    spentCents: daily.spentCents,
    daily: `${daily.produced}/${daily.target}`,
    paused: daily.paused,
    stoppedReason: stoppedReason || null,
    improvements: [
      "hook/visual/CTA scene prompts",
      "TTS length synced to scene durations (15–30s)",
      "burn-in captions with force_style",
      "BGM sidechain ducking under voice",
      "prefer Pollinations; bright local stills (no black)",
    ],
    compareToPreviousBatch: summarizeOldBatch(),
    results,
  };
  fs.mkdirSync(path.dirname(outReport), { recursive: true });
  fs.writeFileSync(outReport, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      phase: "quality_loop_done",
      reportPath: outReport,
      daily: report.daily,
      ok: results.filter((r) => r.ok).length,
    })
  );
}

main().catch((e) => {
  console.error(
    JSON.stringify({ phase: "quality_loop_error", error: e instanceof Error ? e.message : String(e) })
  );
  process.exit(1);
});
