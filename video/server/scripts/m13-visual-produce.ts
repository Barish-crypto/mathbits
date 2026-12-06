/**
 * M13 Visual Intelligence — produce + inspect 3 free sample videos.
 * Categories: tech explainer, educational facts, product/tool.
 * COST_MODE=free_only · no TikTok publish · no push/deploy.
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
  process.argv[2] || "C:/Project/video/server/scripts/m13-visual-topics.json"
);
const outReport = path.resolve("C:/Project/video/server/outputs/free/m13-visual-report.json");

type Topic = { topic: string; style?: string; language?: string; category?: string };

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

function loadVisualReport(workDir: string): unknown {
  const p = path.join(workDir, "visual_report.json");
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

async function main() {
  const topics = JSON.parse(fs.readFileSync(topicsPath, "utf8")) as Topic[];
  const pipeline = new FreeProductionPipeline(process.env.DATABASE_PATH);
  const quotas = new QuotaStore(process.env.DATABASE_PATH);
  const daily0 = quotas.getDailyOutput();
  if (daily0.paused || daily0.produced >= daily0.target) {
    // Soft-raise local target for M13 verification without wiping DB / spend
    const need = daily0.produced + topics.length + 1;
    if (daily0.target < need) {
      const { getDb } = await import("../src/db/index.js");
      const db = getDb(process.env.DATABASE_PATH);
      db.prepare(
        `UPDATE daily_video_output SET target = ?, paused = 0, updated_at = CURRENT_TIMESTAMP WHERE window_day = ?`
      ).run(need, daily0.windowDay);
      console.log(`Raised daily target ${daily0.target} → ${need} for M13 samples`);
    } else {
      quotas.setDailyPaused(false);
    }
  }

  const results: Array<Record<string, unknown>> = [];
  for (const t of topics) {
    console.log("\n=== M13 produce:", t.category || t.topic, "===");
    try {
      const r = await pipeline.produce({
        topic: t.topic,
        language: t.language || "en",
        styleHint: t.style || "faceless vertical bright",
        sceneCount: 3,
        durationTargetSec: 22,
        preferPollinations: true,
        userId: "m13-visual",
      });
      const workDir = path.dirname(r.outputPath);
      const ffprobe = probe(r.outputPath);
      const visual = loadVisualReport(workDir);
      results.push({
        category: t.category,
        topic: t.topic,
        jobId: r.jobId,
        outputPath: r.outputPath,
        providersUsed: r.providersUsed,
        qualityScore: r.qualityScore,
        visualScore: r.visualScore,
        visualPassed: r.visualPassed,
        productionSuccess: r.productionSuccess,
        spentCents: r.spentCents,
        voiceDurationSec: r.voiceDurationSec,
        sceneDurationsSec: r.sceneDurationsSec,
        agents: r.agents?.map((a) => `${a.agent}:${a.status}`),
        ffprobe,
        visual,
        ok: !!r.productionSuccess && fs.existsSync(r.outputPath),
      });
      console.log(
        "→",
        r.outputPath,
        "visual",
        r.visualScore,
        "success",
        r.productionSuccess,
        "spent",
        r.spentCents
      );
    } catch (e) {
      results.push({
        category: t.category,
        topic: t.topic,
        error: e instanceof Error ? e.message : String(e),
        ok: false,
      });
      console.error("FAILED", t.topic, e);
    }
  }

  const daily = quotas.getDailyOutput();
  const report = {
    milestone: 13,
    createdAt: new Date().toISOString(),
    costMode: process.env.COST_MODE,
    spentCents: daily.spentCents,
    daily: { produced: daily.produced, target: daily.target, paused: daily.paused },
    results,
    summary: {
      total: results.length,
      ok: results.filter((r) => r.ok).length,
      productionSuccess: results.filter((r) => r.productionSuccess === true).length,
    },
  };
  fs.mkdirSync(path.dirname(outReport), { recursive: true });
  fs.writeFileSync(outReport, JSON.stringify(report, null, 2), "utf8");
  console.log("\nWrote", outReport);
  console.log(JSON.stringify(report.summary, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
