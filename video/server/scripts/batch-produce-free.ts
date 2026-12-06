/**
 * Batch produce free videos; stop on FreeLLM exhaustion / hard failures.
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

type Topic = { topic: string; style?: string };

const topicsPath = path.resolve("C:/Project/video/server/scripts/batch-free-topics.json");
const topics = JSON.parse(fs.readFileSync(topicsPath, "utf8")) as Topic[];
const outReport = path.resolve("C:/Project/video/server/outputs/free/batch-report.json");

function probe(mp4: string): unknown {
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
    return JSON.parse(out);
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

async function main() {
  const pipeline = new FreeProductionPipeline(process.env.DATABASE_PATH);
  const quotas = new QuotaStore(process.env.DATABASE_PATH);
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
        userId: "free-batch",
        styleHint: t.style || "faceless vertical",
        sceneCount: 3,
      });
      const daily = quotas.getDailyOutput();
      const item = {
        ok: true,
        topic: t.topic,
        jobId: result.jobId,
        outputPath: result.outputPath,
        providersUsed: result.providersUsed,
        qualityScore: result.qualityScore,
        spentCents: 0,
        daily: `${daily.produced}/${daily.target}`,
        ffprobe: probe(result.outputPath),
      };
      results.push(item);
      console.log(JSON.stringify({ phase: "item_done", ...item, ffprobe: undefined }));

      // Stop batch if FreeLLM clearly exhausted mid-run (images all fell to local + errors)
      const freellmUsed = Object.values(result.providersUsed).some((p) => p === "freellmapi");
      if (!freellmUsed) {
        // still OK if free fallbacks worked; continue unless daily pause
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      results.push({ ok: false, topic: t.topic, error: msg });
      console.log(JSON.stringify({ phase: "item_fail", topic: t.topic, error: msg }));
      if (/exhausted|rate limit|429|paused|target reached|quota/i.test(msg)) {
        stoppedReason = msg;
        quotas.setDailyPaused(true);
        break;
      }
      // Non-quota FreeLLM errors: try continue with next topic once; stop if repeated
      if (/freellm|All .* providers failed|502|503/i.test(msg) && i >= 1) {
        stoppedReason = `Stopping after FreeLLM/provider failure: ${msg}`;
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
    results,
  };
  fs.mkdirSync(path.dirname(outReport), { recursive: true });
  fs.writeFileSync(outReport, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ phase: "batch_done", reportPath: outReport, daily: report.daily, ok: results.filter((r) => r.ok).length }));
}

main().catch((e) => {
  console.error(JSON.stringify({ phase: "batch_error", error: e instanceof Error ? e.message : String(e) }));
  process.exit(1);
});
