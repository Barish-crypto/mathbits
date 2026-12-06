/**
 * VP-42: placeholder / ducking / VN subtitle repair — produce reading-books sample.
 * COST_MODE=free_only · hydrate Pixabay · no push · $0
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { FreeProductionPipeline } from "../src/pipeline/freeProductionPipeline.js";
import { QuotaStore } from "../src/providers/quotaStore.js";
import { getFFprobeCommand } from "../src/utils/platform.js";
import { getDb } from "../src/db/index.js";
import { getPixabayApiKey, getPexelsApiKey } from "../src/providers/providerKeyFiles.js";
import { extractKeywords } from "../src/visual/sceneVisualPlanner.js";

process.env.COST_MODE = process.env.COST_MODE || "free_only";
process.env.DATABASE_PATH =
  process.env.DATABASE_PATH || path.resolve("C:/Project/video/server/data/reel_factory.db");
process.env.JWT_SECRET = process.env.JWT_SECRET || "local-nightly-jwt-secret-ai-reel-2026";
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "cd".repeat(32);

const pixabay = getPixabayApiKey();
const pexels = getPexelsApiKey();
console.log(`Stock keys: pixabay=${pixabay ? "yes" : "no"} pexels=${pexels ? "yes" : "no"}`);
console.log(
  "Sample queries:",
  extractKeywords(
    "3 quy tắc vàng để đọc sách mỗi ngày dù bận rộn",
    "3 quy tắc vàng để đọc sách mỗi ngày dù bận rộn",
    "vi",
    { role: "visual", sceneNumber: 2 }
  )
);

const topicsPath = path.resolve(
  process.argv[2] || "C:/Project/video/server/scripts/vp42-reading-topics.json"
);
const outReport = path.resolve("C:/Project/video/server/outputs/free/vp42-fix-report.json");

type Topic = { topic: string; style?: string; language?: string; category?: string };

function loadJson(p: string): unknown {
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

async function ensureDailyRoom(topics: number) {
  const quotas = new QuotaStore(process.env.DATABASE_PATH!);
  const daily0 = quotas.getDailyOutput();
  const need = daily0.produced + topics + 2;
  if (daily0.paused || daily0.produced >= daily0.target || daily0.target < need) {
    const db = getDb(process.env.DATABASE_PATH);
    db.prepare(
      `UPDATE daily_video_output SET target = ?, paused = 0, updated_at = CURRENT_TIMESTAMP WHERE window_day = ?`
    ).run(Math.max(need, daily0.target), daily0.windowDay);
    console.log(`Daily target → ${Math.max(need, daily0.target)} (produced ${daily0.produced})`);
  }
}

async function main() {
  const topics = JSON.parse(fs.readFileSync(topicsPath, "utf8")) as Topic[];
  await ensureDailyRoom(topics.length);
  const pipeline = new FreeProductionPipeline(process.env.DATABASE_PATH!);

  const results: Array<Record<string, unknown>> = [];
  for (const t of topics) {
    console.log("\n=== VP-42 produce:", t.category || t.topic, "===");
    const r = await pipeline.produce({
      topic: t.topic,
      language: t.language || "vi",
      styleHint: t.style || t.category || "faceless vertical bright",
      sceneCount: 4,
      durationTargetSec: 22,
      preferPollinations: true,
      userId: "vp42-fix",
    });
    const workDir = path.dirname(r.outputPath);
    const visual = loadJson(path.join(workDir, "visual_report.json")) as Record<
      string,
      unknown
    > | null;
    const subs = fs.existsSync(path.join(workDir, "subs.srt"))
      ? fs.readFileSync(path.join(workDir, "subs.srt"), "utf8")
      : "";
    let probe: Record<string, unknown> = {};
    try {
      probe = JSON.parse(
        execFileSync(
          getFFprobeCommand(),
          [
            "-v",
            "error",
            "-show_entries",
            "format=duration,size",
            "-show_entries",
            "stream=codec_type,codec_name,width,height",
            "-of",
            "json",
            r.outputPath,
          ],
          { encoding: "utf8" }
        )
      );
    } catch (e) {
      probe = { error: e instanceof Error ? e.message : String(e) };
    }
    results.push({
      category: t.category,
      topic: t.topic,
      jobId: r.jobId,
      outputPath: r.outputPath,
      providersUsed: r.providersUsed,
      qualityScore: r.qualityScore,
      visualScore: r.visualScore,
      visualPassed: r.visualPassed,
      audioScore: r.audioScore,
      audioPassed: r.audioPassed,
      contentScore: r.contentScore,
      contentPassed: r.contentPassed,
      productionSuccess: r.productionSuccess,
      spentCents: r.spentCents,
      stockCount: visual?.stockCount,
      svgCount: visual?.svgCount,
      failReasons: visual?.failReasons,
      subsPreview: subs.slice(0, 800),
      probe,
    });
    console.log(
      JSON.stringify(
        {
          jobId: r.jobId,
          productionSuccess: r.productionSuccess,
          visual: r.visualScore,
          audio: r.audioScore,
          content: r.contentScore,
          stock: visual?.stockCount,
          svg: visual?.svgCount,
          providers: r.providersUsed,
        },
        null,
        2
      )
    );
  }

  fs.mkdirSync(path.dirname(outReport), { recursive: true });
  fs.writeFileSync(outReport, JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  console.log("Wrote", outReport);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
