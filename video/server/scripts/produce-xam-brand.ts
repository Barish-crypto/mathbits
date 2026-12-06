/**
 * Live free-produce (~60s) for brand “Xàm nhưng có tâm”.
 * Usage: npx tsx scripts/produce-xam-brand.ts [topic]
 * Never publishes to TikTok.
 */
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { FreeProductionPipeline } from "../src/pipeline/freeProductionPipeline.js";
import { getFFprobeCommand } from "../src/utils/platform.js";
import { parsePositiveDurationSec } from "../src/utils/finiteNumber.js";
import {
  XAM_NHUNG_CO_TAM,
  XAM_PILOT_TOPIC,
} from "../src/content/brands/xamNhungCoTam.js";

process.env.COST_MODE = process.env.COST_MODE || "free_only";
process.env.DATABASE_PATH =
  process.env.DATABASE_PATH || path.resolve("C:/Project/video/server/data/reel_factory.db");
process.env.JWT_SECRET = process.env.JWT_SECRET || "local-nightly-jwt-secret-ai-reel-2026";
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "cd".repeat(32);

const topic = process.argv[2] || XAM_PILOT_TOPIC;
const styleHint = `${XAM_NHUNG_CO_TAM.id} ${XAM_NHUNG_CO_TAM.visualStyleHint}`;

async function main() {
  const pipeline = new FreeProductionPipeline(process.env.DATABASE_PATH);
  console.log(
    JSON.stringify({
      phase: "start",
      brand: XAM_NHUNG_CO_TAM.displayName,
      topic,
      styleHint,
      durationTargetSec: 60,
      costMode: process.env.COST_MODE,
      publish: false,
    })
  );
  const result = await pipeline.produce({
    topic,
    language: "vi",
    userId: "free-pipeline",
    styleHint,
    sceneCount: 4,
    durationTargetSec: 60,
  });

  const ffprobe = getFFprobeCommand();
  let probe: { format?: { duration?: string; size?: string }; streams?: unknown[] } | null = null;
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

  const probed = parsePositiveDurationSec(probe?.format?.duration);
  const durationSec = probed > 0 ? probed : null;
  const report = {
    brand: XAM_NHUNG_CO_TAM.displayName,
    brandId: XAM_NHUNG_CO_TAM.id,
    topic,
    ...result,
    ffprobe: probe,
    durationSec,
    bytes: fs.existsSync(result.outputPath) ? fs.statSync(result.outputPath).size : 0,
    publish: false,
    note: "Local free-produce only — no TikTok publish",
  };
  const reportPath = path.join(path.dirname(result.outputPath), "xam-brand-e2e-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      {
        phase: "done",
        reportPath,
        outputPath: result.outputPath,
        durationSec,
        qualityScore: result.qualityScore,
        providersUsed: result.providersUsed,
        spentCents: 0,
        publish: false,
      },
      null,
      2
    )
  );
}

main().catch((e) => {
  console.error(JSON.stringify({ phase: "error", error: e instanceof Error ? e.message : String(e) }));
  process.exit(1);
});
