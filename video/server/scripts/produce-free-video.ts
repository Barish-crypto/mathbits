/**
 * Live free production (not a mock): Ollama/Pollinations/edge-tts/FFmpeg.
 * Usage: npx tsx scripts/produce-free-video.ts [topic]
 */
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { FreeProductionPipeline } from "../src/pipeline/freeProductionPipeline.js";
import { getFFprobeCommand } from "../src/utils/platform.js";

process.env.COST_MODE = process.env.COST_MODE || "free_only";
process.env.DATABASE_PATH =
  process.env.DATABASE_PATH || path.resolve("C:/Project/video/server/data/reel_factory.db");
process.env.JWT_SECRET = process.env.JWT_SECRET || "local-nightly-jwt-secret-ai-reel-2026";
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "cd".repeat(32);

const topic = process.argv[2] || "3 mẹo học tiếng Anh mỗi ngày với AI";

async function main() {
  const pipeline = new FreeProductionPipeline(process.env.DATABASE_PATH);
  console.log(JSON.stringify({ phase: "start", topic, costMode: process.env.COST_MODE }));
  const result = await pipeline.produce({
    topic,
    language: "vi",
    userId: "free-pipeline",
    styleHint: "clean faceless TikTok vertical",
    sceneCount: 3,
  });

  const ffprobe = getFFprobeCommand();
  let probe: unknown = null;
  try {
    const out = execFileSync(
      ffprobe,
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration,size,format_name",
        "-show_entries",
        "stream=codec_type,codec_name,width,height,r_frame_rate",
        "-of",
        "json",
        result.outputPath,
      ],
      { encoding: "utf8" }
    );
    probe = JSON.parse(out);
  } catch (e) {
    console.error("ffprobe failed", e instanceof Error ? e.message : e);
  }

  const report = {
    ...result,
    ffprobe: probe,
    bytes: fs.existsSync(result.outputPath) ? fs.statSync(result.outputPath).size : 0,
  };
  const reportPath = path.join(path.dirname(result.outputPath), "e2e-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ phase: "done", reportPath, outputPath: result.outputPath, providersUsed: result.providersUsed, spentCents: 0 }, null, 2));
}

main().catch((e) => {
  console.error(JSON.stringify({ phase: "error", error: e instanceof Error ? e.message : String(e) }));
  process.exit(1);
});
