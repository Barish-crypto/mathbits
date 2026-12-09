/**
 * M6.9 — Phase N Live End-to-End Experiments Runner.
 *
 * Runs 3 brand-new Create-to-MP4 experiments through the live Dashboard (:3002) -> Backend (:3000) /api/v1/* stack:
 *   - Experiment A (Mathematics): "Fourier Series and Signal Reconstruction"
 *   - Experiment B (Physics):     "Electromagnetic Induction"
 *   - Experiment C (Biology):     "Photosynthesis and Energy Conversion"
 *
 * Records full verifiable evidence (Request ID, Job ID, Workflow ID, Template ID, Artifact IDs,
 * Trace ID, API responses, real-time events, final MP4 path, SHA256, downloaded-bytes SHA256,
 * FFprobe metadata, Technical QC, Scientific Validation, and live Dashboard page verification)
 * to server/data/m69_live_e2e_evidence.json.
 */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../src/db/index.js";

const DASHBOARD_BASE = (process.env.M69_DASHBOARD_URL || "http://127.0.0.1:3002").replace(/\/$/, "");
const BACKEND_BASE = (process.env.M69_BACKEND_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const RUN_TAG = `m69-live-${Date.now()}`;

interface ExpSpec {
  key: "A" | "B" | "C";
  label: string;
  domain: "mathematics" | "physics" | "biology";
  topic: string;
  learning_objectives: string[];
}

const EXPERIMENTS: ExpSpec[] = [
  {
    key: "A",
    label: "Mathematics",
    domain: "mathematics",
    topic: "Fourier Series and Signal Reconstruction",
    learning_objectives: [
      "Decompose a periodic wave into harmonic sine and cosine components",
      "Visualize partial-sum convergence toward a square wave signal",
    ],
  },
  {
    key: "B",
    label: "Physics",
    domain: "physics",
    topic: "Electromagnetic Induction",
    learning_objectives: [
      "Relate changing magnetic flux to induced electromotive force via Faraday's law",
      "Explain opposing magnetic response through Lenz's law",
    ],
  },
  {
    key: "C",
    label: "Biology",
    domain: "biology",
    topic: "Photosynthesis and Energy Conversion",
    learning_objectives: [
      "Trace light absorption in thylakoid membranes and ATP/NADPH generation",
      "Connect light-dependent reactions to carbon fixation in the Calvin cycle",
    ],
  },
];

async function fetchJson(url: string, init?: RequestInit): Promise<{ status: number; body: any }> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* keep raw text */
  }
  return { status: res.status, body };
}

function runFfprobe(filePath: string): Record<string, unknown> | null {
  try {
    const out = execFileSync(
      "ffprobe",
      ["-v", "error", "-show_format", "-show_streams", "-of", "json", filePath],
      { encoding: "utf8", timeout: 15_000 }
    );
    const parsed = JSON.parse(out) as {
      format?: { duration?: string; size?: string; bit_rate?: string; format_name?: string };
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
        sample_rate?: string;
        channels?: number;
        bit_rate?: string;
      }>;
    };
    const v = parsed.streams?.find((s) => s.codec_type === "video");
    const a = parsed.streams?.find((s) => s.codec_type === "audio");
    return {
      formatName: parsed.format?.format_name ?? null,
      durationSec: parsed.format?.duration ? Number(parsed.format.duration) : null,
      sizeBytes: parsed.format?.size ? Number(parsed.format.size) : null,
      overallBitrateBps: parsed.format?.bit_rate ? Number(parsed.format.bit_rate) : null,
      videoCodec: v?.codec_name ?? null,
      width: v?.width ?? null,
      height: v?.height ?? null,
      frameRate: v?.r_frame_rate ?? null,
      videoBitrateBps: v?.bit_rate ? Number(v.bit_rate) : null,
      audioCodec: a?.codec_name ?? null,
      audioSampleRate: a?.sample_rate ? Number(a.sample_rate) : null,
      audioChannels: a?.channels ?? null,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

function findPhysicalFinalMp4(jobId: string, m6JobId: string | null): string | null {
  try {
    const db = getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
    const rows = db
      .prepare(
        `SELECT storage_json FROM m64_artifacts
         WHERE type = 'FINAL_VIDEO' AND (job_id = ? OR job_id = ?)
         ORDER BY created_at DESC LIMIT 1`
      )
      .all(jobId, m6JobId || jobId) as Array<{ storage_json?: string }>;
    for (const r of rows) {
      if (!r.storage_json) continue;
      const st = JSON.parse(r.storage_json) as { absolute_path?: string };
      if (st.absolute_path && fs.existsSync(st.absolute_path)) return st.absolute_path;
    }
  } catch {
    /* ignore */
  }
  return null;
}

async function main() {
  console.log(`[M6.9 Live E2E] Starting run ${RUN_TAG} against ${DASHBOARD_BASE} (BE ${BACKEND_BASE})`);

  // 1. Verify /api/v1 & OpenAPI & unauthenticated 401 on direct backend
  const unauthDirect = await fetchJson(`${BACKEND_BASE}/api/v1/overview`);
  const metaCheck = await fetchJson(`${DASHBOARD_BASE}/api/v1`);
  const openapiCheck = await fetchJson(`${DASHBOARD_BASE}/api/v1/openapi.json`);

  // 2. Verify live SSE endpoint responds with text/event-stream and connected frame
  let sseVerified = false;
  let sseFirstChunk = "";
  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 3500);
    const sseRes = await fetch(`${DASHBOARD_BASE}/api/v1/events/stream`, {
      signal: ac.signal,
      headers: { Accept: "text/event-stream" },
    });
    const ct = sseRes.headers.get("content-type") || "";
    if (sseRes.ok && ct.includes("text/event-stream") && sseRes.body) {
      const reader = sseRes.body.getReader();
      const { value } = await reader.read();
      sseFirstChunk = value ? new TextDecoder().decode(value) : "";
      sseVerified = sseFirstChunk.includes("connected") || sseFirstChunk.includes("retry:");
      reader.cancel().catch(() => {});
    }
    clearTimeout(timer);
  } catch (e) {
    sseFirstChunk = e instanceof Error ? e.message : String(e);
  }

  const results: Array<Record<string, unknown>> = [];

  for (const exp of EXPERIMENTS) {
    const requestId = `${RUN_TAG}-exp-${exp.key.toLowerCase()}`;
    const startedAt = new Date().toISOString();
    console.log(`\n[Exp ${exp.key} — ${exp.label}] Submitting "${exp.topic}" (requestId=${requestId})...`);

    // Step 1: Plan preview
    const planRes = await fetchJson(`${DASHBOARD_BASE}/api/v1/create/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: requestId,
        topic: exp.topic,
        domain: exp.domain,
        learning_objectives: exp.learning_objectives,
        target_audience: "high_school_and_undergrad",
        language: "en",
        duration: 30,
        aspect_ratio: "vertical_9x16",
        resolution: "720p",
        visual_style: "scientific_precision",
        production_mode: "full_video",
      }),
    });

    // Step 2: Submit full video job via POST /api/v1/jobs
    const submitRes = await fetchJson(`${DASHBOARD_BASE}/api/v1/jobs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": requestId,
        "X-Correlation-Id": `corr-${requestId}`,
      },
      body: JSON.stringify({
        request_id: requestId,
        topic: exp.topic,
        domain: exp.domain,
        learning_objectives: exp.learning_objectives,
        target_audience: "high_school_and_undergrad",
        language: "en",
        duration: 30,
        aspect_ratio: "vertical_9x16",
        resolution: "720p",
        visual_style: "scientific_precision",
        production_mode: "full_video",
        awaitCompletion: true,
      }),
    });

    const jobId: string | null = submitRes.body?.data?.jobId ?? null;
    if (!jobId) {
      results.push({
        experiment: exp.key,
        domain: exp.label,
        topic: exp.topic,
        requestId,
        status: "FAILED_SUBMIT",
        planHttpStatus: planRes.status,
        submitHttpStatus: submitRes.status,
        submitError: submitRes.body?.error ?? submitRes.body,
      });
      continue;
    }

    // Step 3: Read unified job detail via GET /api/v1/jobs/:id
    const detailRes = await fetchJson(`${DASHBOARD_BASE}/api/v1/jobs/${encodeURIComponent(jobId)}`);
    const detailData = detailRes.body?.data;
    const job = detailData?.job;
    const videoResult = detailData?.videoResult;
    const artifacts = Array.isArray(detailData?.artifacts) ? detailData.artifacts : [];

    // Step 4: Download actual MP4 stream via GET /api/v1/jobs/:id/download & compute SHA256
    let downloadHttpStatus = 0;
    let downloadBytes = 0;
    let downloadSha256: string | null = null;
    const dlRes = await fetch(`${DASHBOARD_BASE}/api/v1/jobs/${encodeURIComponent(jobId)}/download`, {
      cache: "no-store",
    });
    downloadHttpStatus = dlRes.status;
    if (dlRes.ok) {
      const buf = Buffer.from(await dlRes.arrayBuffer());
      downloadBytes = buf.length;
      downloadSha256 = crypto.createHash("sha256").update(buf).digest("hex");
    }

    // Step 5: Locate physical MP4 on disk, compute disk SHA256, and run FFprobe
    const mp4Path = findPhysicalFinalMp4(jobId, job?.m6_job_id ?? null);
    let diskSha256: string | null = null;
    let ffprobe: Record<string, unknown> | null = null;
    if (mp4Path && fs.existsSync(mp4Path)) {
      const diskBuf = fs.readFileSync(mp4Path);
      diskSha256 = crypto.createHash("sha256").update(diskBuf).digest("hex");
      ffprobe = runFfprobe(mp4Path);
    }

    // Step 6: Query real-time events for this job + dashboard HTML render checks
    const eventsRes = await fetchJson(
      `${DASHBOARD_BASE}/api/v1/events?jobId=${encodeURIComponent(jobId)}&limit=30`
    );
    const jobPageRes = await fetch(`${DASHBOARD_BASE}/jobs/${encodeURIComponent(jobId)}`, {
      cache: "no-store",
    });

    const apiSha = videoResult?.sha256 ?? job?.video?.sha256 ?? null;
    const shaMatches =
      Boolean(apiSha) &&
      apiSha === downloadSha256 &&
      (diskSha256 ? apiSha === diskSha256 : true);

    const record = {
      experiment: exp.key,
      domain: exp.label,
      topic: exp.topic,
      startedAt,
      finishedAt: new Date().toISOString(),
      requestId,
      jobId,
      m6JobId: job?.m6_job_id ?? null,
      workflowExecutionId: job?.workflow_execution_id ?? null,
      templateId: job?.template_id ?? null,
      templateVersion: job?.template_version ?? null,
      traceId: detailData?.observability?.trace_id ?? null,
      artifactIds: artifacts.map((a: any) => a.id),
      artifactCount: artifacts.length,
      apiResponses: {
        planStatus: planRes.status,
        submitStatus: submitRes.status,
        detailStatus: detailRes.status,
        downloadStatus: downloadHttpStatus,
        eventsStatus: eventsRes.status,
        jobDetailPageHttpStatus: jobPageRes.status,
      },
      jobStatus: job?.status ?? null,
      outcome: detailData?.outcome ?? null,
      progressPct: job?.progress_pct ?? null,
      realtimeEventCount: eventsRes.body?.data?.events?.length ?? 0,
      realtimeEventTypes: (eventsRes.body?.data?.events ?? []).map((e: any) => e.type),
      mp4Path,
      apiSha256: apiSha,
      downloadSha256,
      diskSha256,
      downloadBytes,
      sha256IntegrityMatch: shaMatches,
      ffprobe,
      technicalQc: job?.technical_qc ?? null,
      scientificValidation: job?.scientific_qc ?? null,
      verificationMatrix: videoResult?.verification ?? null,
      traceabilityGrounded: job?.traceability?.all_scenes_grounded ?? null,
    };

    console.log(
      `[Exp ${exp.key}] job=${jobId} status=${record.jobStatus} bytes=${downloadBytes} shaMatch=${shaMatches} techQC=${record.technicalQc?.status} sciQC=${record.scientificValidation?.status}`
    );
    results.push(record);
  }

  // Verify dashboard overview & /dashboard HTML
  const overviewRes = await fetchJson(`${DASHBOARD_BASE}/api/v1/overview`);
  const dashPageRes = await fetch(`${DASHBOARD_BASE}/dashboard`, { cache: "no-store" });

  const evidence = {
    runTag: RUN_TAG,
    executedAt: new Date().toISOString(),
    dashboardBase: DASHBOARD_BASE,
    backendBase: BACKEND_BASE,
    platformChecks: {
      unauthenticatedBackend401: {
        status: unauthDirect.status,
        errorCode: unauthDirect.body?.error?.code ?? null,
      },
      apiMetaStatus: metaCheck.status,
      apiVersion: metaCheck.body?.data?.apiVersion ?? null,
      routeCount: metaCheck.body?.data?.routeCount ?? null,
      openapiStatus: openapiCheck.status,
      openapiVersion: openapiCheck.body?.data?.openapi ?? null,
      sseVerified,
      sseFirstChunk: sseFirstChunk.slice(0, 120),
      overviewStatus: overviewRes.status,
      overviewCounters: overviewRes.body?.data?.counters ?? null,
      dashboardPageHttpStatus: dashPageRes.status,
    },
    experiments: results,
  };

  const outPath = path.resolve(process.cwd(), "data", "m69_live_e2e_evidence.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(evidence, null, 2), "utf8");
  console.log(`\n[M6.9 Live E2E] Evidence written to ${outPath}`);
}

main().catch((err) => {
  console.error("[M6.9 Live E2E] Fatal:", err);
  process.exit(1);
});
