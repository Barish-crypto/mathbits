/**
 * M7.11 Live End-to-End One-Click Create-to-MP4 Experiments (Section 14 — 6 Topics).
 *
 * Submits ALL 6 required topics through the REAL canonical M6.9 `/api/v1/jobs` ->
 * M6.7.1 `M671UnifiedCreateService` -> M7.10 Production Brain -> M6.1/M6.2/M6.3/M6.7 ->
 * M4.2/M4.3/M4.4 Full MP4 Render -> M6.4 Artifact Registry (SHA256+FFprobe) ->
 * M6.5 Traceability -> M7.9 Educational Quality Evaluation pipeline, and extracts
 * a real PNG frame per rendered MP4 to inspect actual rendered pixels.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { handleM69V1Request } from "../src/m69/router.js";
import { getSharedM671Service } from "../src/m671/index.js";
import { getFFmpegCommand, getFFprobeCommand } from "../src/utils/platform.js";

const execFileAsync = promisify(execFile);

const TOPICS = [
  { code: "1", topic: "Fourier Series and Signal Reconstruction" },
  { code: "2", topic: "Electromagnetic Induction" },
  { code: "3", topic: "Photosynthesis" },
  { code: "4", topic: "Neural Network Backpropagation" },
  { code: "5", topic: "Molecular Orbitals and Chemical Bonding" },
  { code: "6", topic: "Merge Sort Algorithm Visualization" },
];

function makeMockRes() {
  const out = { statusCode: 200, body: null as any };
  return {
    out,
    res: {
      status(code: number) {
        out.statusCode = code;
        return this;
      },
      json(data: unknown) {
        out.body = data;
      },
    },
  };
}

async function ffprobeMp4(filePath: string) {
  const { stdout } = await execFileAsync(getFFprobeCommand(), [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    filePath,
  ]);
  const parsed = JSON.parse(stdout);
  const v = (parsed.streams || []).find((s: any) => s.codec_type === "video");
  const a = (parsed.streams || []).find((s: any) => s.codec_type === "audio");
  return {
    durationSec: Number(Number(parsed.format?.duration || 0).toFixed(2)),
    bitrateBps: Number(parsed.format?.bit_rate || 0),
    videoCodec: v?.codec_name || null,
    width: v?.width || null,
    height: v?.height || null,
    fps: v?.r_frame_rate || null,
    audioCodec: a?.codec_name || null,
    audioSampleRate: a?.sample_rate ? Number(a.sample_rate) : null,
  };
}

async function extractInspectionFrame(mp4Path: string, outPng: string): Promise<{ pngPath: string; bytes: number }> {
  fs.mkdirSync(path.dirname(outPng), { recursive: true });
  await execFileAsync(getFFmpegCommand(), [
    "-y",
    "-ss",
    "2.0",
    "-i",
    mp4Path,
    "-frames:v",
    "1",
    outPng,
  ]);
  return { pngPath: outPng, bytes: fs.statSync(outPng).size };
}

async function main() {
  const outRoot = path.resolve(process.cwd(), "data", "m711_live_experiments");
  fs.mkdirSync(outRoot, { recursive: true });
  const dbPath = path.join(outRoot, "m711_live.sqlite");
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  const db = new DatabaseSync(dbPath);
  const user = { id: "m711-live-user", role: "owner" as const, email: "live@local" };

  const records: Array<Record<string, unknown>> = [];

  for (const item of TOPICS) {
    const t0 = Date.now();
    const resWrap = makeMockRes();
    await handleM69V1Request(
      db,
      {
        method: "POST",
        path: "/api/v1/jobs",
        user,
        headers: { "idempotency-key": `m711-live-${item.code}` },
        body: {
          topic: item.topic,
          language: "en",
          duration: 24,
          production_mode: "full_video",
          awaitCompletion: true,
        },
      },
      resWrap.res
    );

    const elapsedMs = Date.now() - t0;
    const job = resWrap.out.body?.data?.job ?? null;
    const finalArt = (job?.artifacts || []).find((a: any) => a.logical_key === "final_video_mp4");
    let mp4Path: string | null = null;
    let mp4Probe: Record<string, unknown> | null = null;
    let mp4Sha256: string | null = job?.video?.sha256 ?? null;
    let mp4Bytes: number | null = job?.video?.size_bytes ?? null;
    let frameInspect: { pngPath: string; bytes: number } | null = null;

    // Locate physical MP4 via canonical M6.7.1 + M6.4 verified video resolver
    if (job?.video?.exists && job?.create_job_id) {
      const resolved = getSharedM671Service({ db }).getAuthorizedVideoFile(job.create_job_id, user);
      if (resolved.ok && resolved.filePath && fs.existsSync(resolved.filePath)) {
        mp4Path = resolved.filePath;
        mp4Bytes = fs.statSync(mp4Path).size;
        mp4Sha256 = crypto.createHash("sha256").update(fs.readFileSync(mp4Path)).digest("hex");
        mp4Probe = await ffprobeMp4(mp4Path);
        frameInspect = await extractInspectionFrame(
          mp4Path,
          path.join(outRoot, "frames", `exp_${item.code}_${job.detected_domain || "vid"}.png`)
        );
      }
    }

    const rec = {
      code: item.code,
      topic: item.topic,
      httpStatus: resWrap.out.statusCode,
      createJobId: job?.create_job_id ?? null,
      m6JobId: job?.m6_job_id ?? null,
      workflowExecutionId: job?.workflow_execution_id ?? null,
      status: job?.status ?? "ERROR",
      detectedDomain: job?.detected_domain ?? null,
      detectedConcept: job?.detected_concept ?? null,
      templateId: job?.template_id ?? null,
      m710PlanId: job?.m7_intelligence?.m710_plan_id ?? null,
      m710Mode: job?.m7_intelligence?.production_mode ?? null,
      skillsRouted: job?.m7_intelligence?.selected_skills?.map((s: any) => s.skillId) ?? [],
      m79StatusBefore: job?.m7_intelligence?.m79_evaluation?.before_status ?? null,
      m79StatusAfter: job?.m7_intelligence?.m79_evaluation?.after_status ?? null,
      m79ResolvedDefects: job?.m7_intelligence?.m79_evaluation?.resolved_defect_codes ?? [],
      scientificQc: job?.scientific_qc ?? null,
      technicalQcStatus: job?.technical_qc?.status ?? null,
      subtitleCount: job?.subtitles?.length ?? 0,
      sourcesCount: job?.sources?.length ?? 0,
      artifactCount: job?.artifacts?.length ?? 0,
      mp4Exists: Boolean(mp4Path),
      mp4Path,
      mp4Bytes,
      mp4Sha256,
      ffprobe: mp4Probe,
      inspectedFrame: frameInspect,
      error: job?.error ?? resWrap.out.body?.error ?? null,
      elapsedMs,
    };
    records.push(rec);
    console.log(
      `[${item.code}] ${item.topic} | status=${rec.status} | domain=${rec.detectedDomain} | mp4=${mp4Path ? `${mp4Probe?.durationSec}s (${mp4Bytes}B, ${mp4Probe?.width}x${mp4Probe?.height})` : "NONE"} | frame=${frameInspect ? `${frameInspect.bytes}B` : "n/a"} | m79=${rec.m79StatusBefore}->${rec.m79StatusAfter} | subs=${rec.subtitleCount} | ${elapsedMs}ms`
    );
  }

  const evidence = {
    generatedAt: new Date().toISOString(),
    totalTopics: records.length,
    completedWithRealMp4: records.filter((r) => r.status === "COMPLETED" && r.mp4Exists).length,
    distinctCompletedDomains: [...new Set(records.filter((r) => r.status === "COMPLETED" && r.mp4Exists).map((r) => r.detectedDomain))],
    experiments: records,
  };

  const outJson = path.resolve(process.cwd(), "data", "m711_live_experiments_evidence.json");
  fs.writeFileSync(outJson, JSON.stringify(evidence, null, 2), "utf8");
  console.log(`\nWrote M7.11 live evidence to ${outJson} (completedWithRealMp4=${evidence.completedWithRealMp4}/${evidence.totalTopics}, domains=${evidence.distinctCompletedDomains.join(",")})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
