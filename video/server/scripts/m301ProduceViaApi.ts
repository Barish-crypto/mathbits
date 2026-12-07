/**
 * M30.1 acceptance: drive a real free-produce through the running backend exactly as the
 * Create page does (POST /api/pipeline/free-produce, async), poll the job, print the result.
 * Usage: npx tsx scripts/m301ProduceViaApi.ts "<topic>" [durationSec]  (or M301_TOPIC="<topic>")
 * Needs the backend on BASE_URL (default http://127.0.0.1:3000) and JWT_SECRET in env.
 */
import fs from "node:fs";
import path from "node:path";
import { signJwt } from "../src/security/jwt.js";

const base = process.env.BASE_URL || "http://127.0.0.1:3000";
// M301_TOPIC survives npx.cmd → cmd.exe, which re-encodes Vietnamese argv on Windows.
const topic = process.env.M301_TOPIC || process.argv[2] || "";
const durationTarget = Number(process.argv[3] || 15);
const secret = process.env.JWT_SECRET || "local-nightly-jwt-secret-ai-reel-2026";
const token = signJwt({ sub: "m301-acceptance", role: "owner", email: "local@localhost" }, secret);
const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

const t0 = Date.now();
const res = await fetch(`${base}/api/pipeline/free-produce`, {
  method: "POST",
  headers,
  body: JSON.stringify({ topic: topic || undefined, language: "vi", durationTarget, async: true }),
});
const body = (await res.json()) as { jobId?: string; topic?: string; error?: string };
console.log(JSON.stringify({ phase: "accepted", http: res.status, jobId: body.jobId, topic: body.topic, error: body.error }));
if (!res.ok || !body.jobId) process.exit(1);

const done = new Set(["completed", "failed", "qa_failed", "cancelled"]);
let last = "";
let job: Record<string, unknown> = {};
while (Date.now() - t0 < 20 * 60_000) {
  await new Promise((r) => setTimeout(r, 5000));
  const r = await fetch(`${base}/api/jobs/${encodeURIComponent(body.jobId)}`, { headers });
  if (!r.ok) continue;
  job = (await r.json()) as Record<string, unknown>;
  const j = (job.job ?? job) as Record<string, unknown>;
  const status = String(j.status ?? "");
  const stage = String((job.workflow as Record<string, unknown> | undefined)?.currentStage ?? j.current_stage ?? "");
  if (`${status}/${stage}` !== last) {
    last = `${status}/${stage}`;
    console.log(JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), status, stage }));
  }
  if (done.has(status)) break;
}

const workDir = path.resolve("outputs/free", body.jobId);
const manifestPath = path.join(workDir, "manifest.json");
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : null;
console.log(
  JSON.stringify(
    {
      phase: "done",
      wallSec: Math.round((Date.now() - t0) / 1000),
      jobId: body.jobId,
      workDir,
      renderEngine: manifest?.renderEngine,
      productionSuccess: manifest?.productionSuccess,
      qualityScore: manifest?.qualityScore,
      visualScore: manifest?.visualScore,
      cinematicQa: manifest?.cinematic?.qa ? { passed: manifest.cinematic.qa.passed, fails: manifest.cinematic.qa.fails, warns: manifest.cinematic.qa.warns, revisions: manifest.cinematic.qa.revisions } : null,
    },
    null,
    2
  )
);
