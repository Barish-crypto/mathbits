/**
 * Force re-analyze the three M15.3 demo videos and write before/after comparison.
 */
import fs from "node:fs";
import path from "node:path";
import { AnalysisIntelligenceEngine } from "../src/analysis/analysisEngine.js";

const IDS = [
  "job-free-1796526261152",
  "job-free-1796527874213",
  "job-free-1796528602370",
];

const DEMO_OLD = path.resolve(process.cwd(), "outputs", "analysis", "demo_m15_3.json");
const OUT = path.resolve(process.cwd(), "outputs", "analysis", "demo_m15_3_1_reanalyze.json");

function moduleScore(job: { modules: Array<{ module: string; score?: number | null; status: string; calibratedStatus?: string; findings?: string[] }> }, name: string) {
  const m = job.modules.find((x) => x.module === name);
  return m
    ? {
        score: m.score ?? null,
        status: m.calibratedStatus || m.status,
        findingsHead: (m.findings || []).slice(0, 6),
      }
    : null;
}

async function main() {
  const old = fs.existsSync(DEMO_OLD)
    ? (JSON.parse(fs.readFileSync(DEMO_OLD, "utf8")) as {
        jobs: Array<{
          videoJobId: string;
          scores: Record<string, number | null>;
          mp4?: { score?: number };
          subtitle?: { score?: number };
          fact?: { score?: number };
        }>;
      })
    : { jobs: [] };

  const engine = new AnalysisIntelligenceEngine();
  const rows = [];

  for (const id of IDS) {
    const mp4 = path.resolve(process.cwd(), "outputs", "free", id, "final.mp4");
    if (!fs.existsSync(mp4)) {
      rows.push({ videoJobId: id, status: "FILE_NOT_FOUND", path: mp4 });
      continue;
    }
    console.error(`Force re-analyze ${id}…`);
    const job = await engine.run({ mode: "deep", videoJobId: id, forceReanalyze: true });
    const prev = old.jobs.find((j) => j.videoJobId === id);
    rows.push({
      videoJobId: id,
      analysisJobId: job.id,
      qualityStatus: job.qualityStatus,
      jobStatus: job.status,
      cache: job.cache,
      before: prev
        ? {
            technical: prev.scores?.technical,
            editorial: prev.scores?.editorial,
            fact: prev.scores?.fact ?? prev.fact?.score,
            heuristicRetention: prev.scores?.heuristicRetention,
            mp4: prev.mp4?.score,
            subtitle: prev.subtitle?.score,
          }
        : null,
      after: {
        scores: job.scores,
        fact: moduleScore(job, "fact"),
        mp4: moduleScore(job, "mp4"),
        subtitle: moduleScore(job, "subtitle"),
        retention: moduleScore(job, "feedback"),
      },
      mp4Frames: job.mp4?.frameFindings?.length || job.mp4?.frameSamplePaths?.length || 0,
      engineVersion: job.engineVersion,
      rubricVersion: job.promptVersion,
    });
  }

  const report = {
    ok: rows.every((r) => r.status !== "FILE_NOT_FOUND"),
    milestone: "M15.3.1",
    spendCents: 0,
    at: new Date().toISOString(),
    rows,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
