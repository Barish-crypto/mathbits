import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const evPath = path.resolve("data/m610_live_e2e_evidence.json");
const ev = JSON.parse(fs.readFileSync(evPath, "utf8"));
const db = new DatabaseSync(path.resolve("data/reel_factory.db"), { readOnly: true });

for (const r of ev.e2e_results) {
  const finalArt = r.artifact_ids.find((a: any) => a.type === "FINAL_VIDEO");
  if (finalArt) {
    const row = db
      .prepare("SELECT storage_adapter, storage_relative_key, storage_absolute_path, content_hash FROM m64_artifacts WHERE id = ?")
      .get(finalArt.id) as any;
    const jobRow = db
      .prepare("SELECT record_json FROM m671_create_jobs WHERE create_job_id = ?")
      .get(r.job_id) as any;
    if (jobRow?.record_json) {
      const parsedJob = JSON.parse(jobRow.record_json);
      r.trace_id = r.trace_id || parsedJob.trace_id || parsedJob.observability?.trace_id || null;
      r.m43_job_id = parsedJob.m43_job_id || null;
    }
    const diskPath =
      row?.storage_absolute_path ||
      (row?.storage_relative_key ? path.resolve("outputs/m64_artifacts", row.storage_relative_key) : null);
    if (diskPath && fs.existsSync(diskPath)) {
      r.final_mp4_path = diskPath;
      r.disk_sha256 = createHash("sha256").update(fs.readFileSync(diskPath)).digest("hex");
      r.three_way_sha256_verified =
        r.registered_sha256 === r.disk_sha256 && r.disk_sha256 === r.http_download_sha256;
      const raw = execFileSync(
        "ffprobe",
        ["-v", "error", "-show_format", "-show_streams", "-of", "json", diskPath],
        { encoding: "utf8", timeout: 15_000 }
      );
      const parsed = JSON.parse(raw);
      const vs = (parsed.streams || []).find((s: any) => s.codec_type === "video");
      const as = (parsed.streams || []).find((s: any) => s.codec_type === "audio");
      let decodeOk = true;
      try {
        execFileSync("ffmpeg", ["-v", "error", "-i", diskPath, "-f", "null", "-"], {
          encoding: "utf8",
          timeout: 25_000,
        });
      } catch {
        decodeOk = false;
      }
      r.ffprobe = {
        container: parsed.format?.format_name,
        duration_sec: Number(parsed.format?.duration || 0),
        size_bytes: Number(parsed.format?.size || 0),
        overall_bit_rate: Number(parsed.format?.bit_rate || 0),
        video_codec: vs?.codec_name,
        width: vs?.width,
        height: vs?.height,
        fps: vs?.r_frame_rate,
        video_bit_rate: Number(vs?.bit_rate || 0),
        audio_codec: as?.codec_name,
        audio_sample_rate: Number(as?.sample_rate || 0),
        audio_bit_rate: Number(as?.bit_rate || 0),
        decode_integrity_ok: decodeOk,
      };
    }
  }
  console.log(
    `${r.key} | job=${r.job_id} | wf=${r.workflow_id} | tpl=${r.template_id} | trace=${r.trace_id} | 3waySHA=${r.three_way_sha256_verified} | decode=${r.ffprobe?.decode_integrity_ok} | res=${r.ffprobe?.width}x${r.ffprobe?.height} | fps=${r.ffprobe?.fps} | dur=${r.ffprobe?.duration_sec}s | size=${r.ffprobe?.size_bytes}B | v=${r.ffprobe?.video_codec} a=${r.ffprobe?.audio_codec} | sha=${r.disk_sha256} | path=${r.final_mp4_path}`
  );
}
db.close();
fs.writeFileSync(evPath, JSON.stringify(ev, null, 2), "utf8");
console.log("PERF:", JSON.stringify(ev.performance));
