/**
 * M30.1 plan probe: run the director + per-shot stock retrieval on a finished job's
 * spoken script and TTS timings, without rendering.
 * Usage: npx tsx scripts/m301PlanProbe.ts <jobWorkDir> [outDir]
 */
import fs from "node:fs";
import path from "node:path";
import { planCinematicProduction } from "../src/direction/pipelineIntegration.js";
import { summarizeShotList } from "../src/direction/shotSpec.js";

const jobDir = process.argv[2];
if (!jobDir || !fs.existsSync(jobDir)) {
  console.error("usage: npx tsx scripts/m301PlanProbe.ts <jobWorkDir> [outDir]");
  process.exit(2);
}
const outDir = process.argv[3] || path.join(jobDir, "m301_plan_probe");
const audio = JSON.parse(fs.readFileSync(path.join(jobDir, "audio_report.json"), "utf8"));
const manifest = fs.existsSync(path.join(jobDir, "manifest.json"))
  ? JSON.parse(fs.readFileSync(path.join(jobDir, "manifest.json"), "utf8"))
  : {};
const words = fs.existsSync(path.join(jobDir, "words.json"))
  ? JSON.parse(fs.readFileSync(path.join(jobDir, "words.json"), "utf8"))
  : audio.voice?.words;
const phrases = audio.voice?.phrases ?? [];
const spokenText: string =
  manifest.script || phrases.map((p: { text: string }) => p.text).join(" ");
const durationSec: number =
  Number(fs.existsSync(path.join(jobDir, "duration_trace.json"))
    ? JSON.parse(fs.readFileSync(path.join(jobDir, "duration_trace.json"), "utf8")).sceneAllocDurationSec
    : 0) || Number(audio.voice?.durationSec) || 15;
const topic: string = manifest.topic || manifest.job?.topic || "";

const t0 = Date.now();
const res = await planCinematicProduction({
  brief: {
    topic,
    language: "vi",
    brandId: "xam-nhung-co-tam",
    durationSec,
    spokenText,
    phrases,
    words,
  },
  jobId: `probe-${path.basename(jobDir)}`,
  workDir: outDir,
  rememberIds: false,
});
console.log(`topic: ${topic}`);
console.log(`spoken: ${spokenText}`);
console.log(`duration ${durationSec}s, plan ${res.planMs}ms, assets ${res.assetMs}ms, total ${Date.now() - t0}ms`);
console.log(summarizeShotList(res.sequence.shots));
for (const s of res.sequence.shots) {
  const a = s.visualAssets[0];
  console.log(
    `${s.shotId} [${s.narrativePurpose}] ${s.productionMode} ${s.camera?.motionClass} | ${a?.provider ?? "none"} ${a?.assetId ?? ""} | align ${s.alignment?.score?.toFixed(2) ?? "-"} ${s.alignment?.confidence ?? "-"} | ${(a?.metadataText || "").slice(0, 70)}`
  );
}
console.log("diversity", JSON.stringify(res.diversity));
console.log("visualPassed", res.visualReport.visualPassed, res.visualReport.visualScore, res.visualReport.failReasons);
console.log("notes", res.sequence.notes.map((n) => `${n.kind}@${n.shotId ?? "-"}`).join(", "));
