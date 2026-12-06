/**
 * M15.3.2 force re-analyze three demo videos (analysis only — never touch final.mp4).
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { AnalysisIntelligenceEngine } from "../src/analysis/analysisEngine.js";
import { getFFprobeCommand } from "../src/utils/platform.js";

const IDS = [
  "job-free-1796526261152",
  "job-free-1796527874213",
  "job-free-1796528602370",
];

const OUT = path.resolve(process.cwd(), "outputs", "analysis", "demo_m15_3_2_reanalyze.json");

function sha256File(p: string): string {
  const h = createHash("sha256");
  h.update(fs.readFileSync(p));
  return h.digest("hex").toUpperCase();
}

function ffprobe(p: string) {
  try {
    const stdout = execFileSync(
      getFFprobeCommand(),
      ["-v", "error", "-show_entries", "format=duration,size", "-show_entries", "stream=codec_type,codec_name,width,height,duration", "-of", "json", p],
      { encoding: "utf8" }
    );
    return JSON.parse(stdout);
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

function moduleScore(job: {
  modules: Array<{
    module: string;
    score?: number | null;
    status: string;
    calibratedStatus?: string;
    findings?: string[];
    warnings?: string[];
    evidence?: string[];
  }>;
}, name: string) {
  const m = job.modules.find((x) => x.module === name);
  return m
    ? {
        score: m.score ?? null,
        status: m.calibratedStatus || m.status,
        findingsHead: (m.findings || []).slice(0, 10),
        warningsHead: (m.warnings || []).slice(0, 6),
        evidenceHead: (m.evidence || []).slice(0, 6),
      }
    : null;
}

async function main() {
  const engine = new AnalysisIntelligenceEngine();
  const rows = [];

  for (const id of IDS) {
    const mp4 = path.resolve(process.cwd(), "outputs", "free", id, "final.mp4");
    if (!fs.existsSync(mp4)) {
      rows.push({ videoJobId: id, status: "FILE_NOT_FOUND", path: mp4 });
      continue;
    }
    const hash = sha256File(mp4);
    const probe = ffprobe(mp4);
    console.error(`Force re-analyze ${id}…`);
    const job = await engine.run({ mode: "deep", videoJobId: id, forceReanalyze: true });
    rows.push({
      videoJobId: id,
      analysisJobId: job.id,
      qualityStatus: job.qualityStatus,
      jobStatus: job.status,
      cache: job.cache,
      artifact: {
        path: mp4,
        sha256: hash,
        ffprobe: probe,
        regenerated: false,
      },
      scores: job.scores,
      fact: moduleScore(job, "fact"),
      mp4: moduleScore(job, "mp4"),
      subtitle: moduleScore(job, "subtitle"),
      retention: moduleScore(job, "feedback"),
      mp4Frames: job.mp4?.frameFindings?.length || job.mp4?.frameSamplePaths?.length || 0,
      engineVersion: job.engineVersion,
      rubricVersion: job.promptVersion,
      humanReview: "AWAITING_HUMAN_REVIEW",
    });
  }

  const report = {
    ok: rows.every((r) => r.status !== "FILE_NOT_FOUND" && (r as { jobStatus?: string }).jobStatus),
    milestone: "M15.3.2",
    spendCents: 0,
    at: new Date().toISOString(),
    humanReview: "AWAITING_HUMAN_REVIEW",
    note: "No fake human review. Artifacts not regenerated.",
    rows,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify({ ok: report.ok, out: OUT, rows: rows.length }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
