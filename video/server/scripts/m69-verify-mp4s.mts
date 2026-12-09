import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { getDb } from "../src/db/index.js";
import { getSharedM64Registry } from "../src/m64/index.js";

const db = getDb("./data/reel_factory.db");
const reg = getSharedM64Registry({ db });
const ev = JSON.parse(fs.readFileSync("./data/m69_live_e2e_evidence.json", "utf8"));

for (const e of ev.experiments) {
  const arts = [
    ...reg.listArtifacts({ job_id: e.jobId, type: "FINAL_VIDEO" }).artifacts,
    ...reg.listArtifacts({ job_id: e.m6JobId, type: "FINAL_VIDEO" }).artifacts,
  ];
  const a = arts[0];
  const p = a?.storage_location?.absolute_path || null;
  if (p && fs.existsSync(p)) {
    e.mp4Path = p;
    e.diskSha256 = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
    e.sha256IntegrityMatch = e.apiSha256 === e.downloadSha256 && e.apiSha256 === e.diskSha256;
    const pr = JSON.parse(
      execFileSync("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", p], {
        encoding: "utf8",
      })
    );
    const v = pr.streams.find((s: any) => s.codec_type === "video");
    const au = pr.streams.find((s: any) => s.codec_type === "audio");
    e.ffprobe = {
      formatName: pr.format.format_name,
      durationSec: Number(pr.format.duration),
      sizeBytes: Number(pr.format.size),
      overallBitrateBps: Number(pr.format.bit_rate),
      videoCodec: v?.codec_name,
      width: v?.width,
      height: v?.height,
      frameRate: v?.r_frame_rate,
      videoBitrateBps: v?.bit_rate ? Number(v.bit_rate) : null,
      audioCodec: au?.codec_name,
      audioSampleRate: au?.sample_rate ? Number(au.sample_rate) : null,
      audioChannels: au?.channels,
    };
    console.log(
      `Exp ${e.experiment}: path=${p} | sha3way=${e.sha256IntegrityMatch} | ${e.ffprobe.width}x${e.ffprobe.height} @ ${e.ffprobe.frameRate} | ${e.ffprobe.durationSec}s | ${e.ffprobe.videoCodec}/${e.ffprobe.audioCodec} (${e.ffprobe.audioSampleRate}Hz)`
    );
  }
}
fs.writeFileSync("./data/m69_live_e2e_evidence.json", JSON.stringify(ev, null, 2));
