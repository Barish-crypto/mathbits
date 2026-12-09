import crypto from "node:crypto";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const BASE = "http://127.0.0.1:3002";

const EXPERIMENTS = [
  {
    key: "A_MATHEMATICS",
    topic: "Fourier series",
    domain: "mathematics",
    language: "en",
    duration: 24,
    visual_style: "scientific_precision",
  },
  {
    key: "B_PHYSICS",
    topic: "Electromagnetic induction",
    domain: "physics",
    language: "en",
    duration: 24,
    visual_style: "scientific_precision",
  },
  {
    key: "C_BIOLOGY",
    topic: "Photosynthesis",
    domain: "biology",
    language: "en",
    duration: 24,
    visual_style: "cinematic_explainer",
  },
  {
    key: "D_COMPUTER_SCIENCE",
    topic: "Neural network backpropagation",
    domain: "computer_science",
    language: "en",
    duration: 24,
    visual_style: "technical_diagram",
  },
];

async function run() {
  const results: Array<Record<string, unknown>> = [];

  for (const exp of EXPERIMENTS) {
    const t0 = Date.now();
    console.log(`\n=== [${exp.key}] ${exp.topic} ===`);

    const planRes = await fetch(`${BASE}/api/create/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: exp.topic,
        domain: exp.domain,
        language: exp.language,
        duration: exp.duration,
        aspect_ratio: "vertical_9x16",
        resolution: "720p",
        visual_style: exp.visual_style,
        production_mode: "full_video",
        narration_preferences: { enabled: true, audio_mode: "voice_and_music" },
        subtitle_preferences: { enabled: true, format: "srt_and_ass" },
      }),
    });
    const planJson = (await planRes.json()) as Record<string, unknown>;

    const subRes = await fetch(`${BASE}/api/create/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: `m671-live-${exp.key.toLowerCase()}-${Date.now()}`,
        topic: exp.topic,
        domain: exp.domain,
        language: exp.language,
        duration: exp.duration,
        aspect_ratio: "vertical_9x16",
        resolution: "720p",
        visual_style: exp.visual_style,
        production_mode: "full_video",
        narration_preferences: { enabled: true, audio_mode: "voice_and_music" },
        subtitle_preferences: { enabled: true, format: "srt_and_ass" },
        awaitCompletion: true,
      }),
    });
    const subJson = (await subRes.json()) as { job?: Record<string, any>; error?: unknown };
    const job = subJson.job;

    let videoHttpStatus: number | null = null;
    let videoContentType: string | null = null;
    let streamedBytes = 0;
    let streamedSha256: string | null = null;
    let downloadHttpStatus: number | null = null;
    let downloadDisposition: string | null = null;
    let physicalPath: string | null = null;
    let diskSize: number | null = null;
    let diskSha256: string | null = null;
    let ffprobeSummary: Record<string, unknown> | null = null;

    if (job?.create_job_id) {
      const vidRes = await fetch(
        `${BASE}/api/create/jobs/${encodeURIComponent(job.create_job_id)}/video`
      );
      videoHttpStatus = vidRes.status;
      videoContentType = vidRes.headers.get("content-type");
      if (vidRes.ok) {
        const buf = Buffer.from(await vidRes.arrayBuffer());
        streamedBytes = buf.length;
        streamedSha256 = crypto.createHash("sha256").update(buf).digest("hex");
      }

      const dlRes = await fetch(
        `${BASE}/api/create/jobs/${encodeURIComponent(job.create_job_id)}/download`
      );
      downloadHttpStatus = dlRes.status;
      downloadDisposition = dlRes.headers.get("content-disposition");

      const mp4Art = (job.artifacts ?? []).find((a: any) => a.logical_key === "final_video_mp4");
      if (mp4Art?.artifact_id) {
        const aRes = await fetch(
          `${BASE}/api/m6/registry/artifacts/${encodeURIComponent(mp4Art.artifact_id)}`
        );
        if (aRes.ok) {
          const aJson = (await aRes.json()) as {
            artifact?: { storage_location?: { absolute_path?: string } };
          };
          physicalPath = aJson.artifact?.storage_location?.absolute_path ?? null;
          if (physicalPath && fs.existsSync(physicalPath)) {
            const diskBuf = fs.readFileSync(physicalPath);
            diskSize = diskBuf.length;
            diskSha256 = crypto.createHash("sha256").update(diskBuf).digest("hex");
            try {
              const raw = execFileSync(
                "ffprobe",
                ["-v", "error", "-show_format", "-show_streams", "-of", "json", physicalPath],
                { encoding: "utf8" }
              );
              const parsed = JSON.parse(raw) as {
                format?: { duration?: string; bit_rate?: string; size?: string };
                streams?: Array<Record<string, any>>;
              };
              const vs = (parsed.streams ?? []).find((s) => s.codec_type === "video");
              const as = (parsed.streams ?? []).find((s) => s.codec_type === "audio");
              ffprobeSummary = {
                duration_sec: Number(parsed.format?.duration ?? 0),
                bit_rate: Number(parsed.format?.bit_rate ?? 0),
                video_codec: vs?.codec_name ?? null,
                width: vs?.width ?? null,
                height: vs?.height ?? null,
                r_frame_rate: vs?.r_frame_rate ?? null,
                audio_codec: as?.codec_name ?? null,
                audio_sample_rate: as?.sample_rate ? Number(as.sample_rate) : null,
                audio_channels: as?.channels ?? null,
              };
            } catch (e) {
              ffprobeSummary = { error: String(e) };
            }
          }
        }
      }
    }

    const stages = (job?.stages ?? []) as Array<any>;
    const rec = {
      experiment: exp.key,
      topic: exp.topic,
      wall_ms: Date.now() - t0,
      http_status: subRes.status,
      plan_valid: planJson.valid,
      request_id: job?.request_id ?? null,
      create_job_id: job?.create_job_id ?? null,
      m6_job_id: job?.m6_job_id ?? null,
      m43_job_id: job?.m43_job_id ?? null,
      workflow_execution_id: job?.workflow_execution_id ?? null,
      template_id: job?.template_id ?? null,
      template_version: job?.template_version ?? null,
      status: job?.status ?? null,
      detected_domain: job?.detected_domain ?? null,
      detected_concept: job?.detected_concept ?? null,
      stage_counts: {
        total: stages.length,
        succeeded: stages.filter((s) => s.status === "SUCCEEDED").length,
        skipped: stages.filter((s) => s.status === "SKIPPED").length,
        failed: stages.filter((s) => s.status === "FAILED").length,
      },
      stages: stages.map((s) => ({
        id: s.stage_id,
        status: s.status,
        duration_ms: s.duration_ms,
      })),
      artifacts_count: (job?.artifacts ?? []).length,
      artifact_ids: (job?.artifacts ?? []).map((a: any) => ({
        key: a.logical_key,
        id: a.artifact_id,
        sha256: a.content_hash,
        integrity: a.integrity_status,
      })),
      video: job?.video ?? null,
      physical_mp4_path: physicalPath,
      disk_size_bytes: diskSize,
      disk_sha256: diskSha256,
      streamed_bytes: streamedBytes,
      streamed_sha256: streamedSha256,
      sha256_match: Boolean(diskSha256 && streamedSha256 && diskSha256 === streamedSha256),
      video_http_status: videoHttpStatus,
      video_content_type: videoContentType,
      download_http_status: downloadHttpStatus,
      download_disposition: downloadDisposition,
      ffprobe: ffprobeSummary,
      scientific_qc: job?.scientific_qc ?? null,
      technical_qc: job?.technical_qc ?? null,
      traceability_stages: job?.traceability?.chain_stages ?? [],
      sources_count: (job?.sources ?? []).length,
      script_segments_count: (job?.script_segments ?? []).length,
      storyboard_scenes_count: (job?.storyboard_scenes ?? []).length,
      subtitles_count: (job?.subtitles ?? []).length,
      error: job?.error ?? null,
      warnings: job?.warnings ?? [],
    };
    results.push(rec);
    console.log(
      `DONE ${exp.key}: status=${rec.status} wall=${rec.wall_ms}ms mp4=${rec.physical_mp4_path} size=${rec.disk_size_bytes} sha256=${String(rec.disk_sha256).slice(0, 16)} match=${rec.sha256_match} vidHTTP=${rec.video_http_status} dlHTTP=${rec.download_http_status} sciQC=${rec.scientific_qc?.status} techQC=${rec.technical_qc?.status}`
    );
  }

  fs.writeFileSync(
    "C:/Project/video/server/data/m671_live_e2e_evidence.json",
    JSON.stringify({ generated_at: new Date().toISOString(), results }, null, 2),
    "utf8"
  );
  console.log("\nSaved evidence -> C:/Project/video/server/data/m671_live_e2e_evidence.json");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
