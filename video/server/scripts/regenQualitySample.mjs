/**
 * VP-90: regenerate one vertical 9:16 final.mp4 proving slower VO + readable subs.
 * Free/local only (SAPI or edge-tts + FFmpeg). No paid APIs / no deploy.
 *
 * Run from server/: node --import tsx scripts/regenQualitySample.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { getFFmpegCommand, getFFprobeCommand } from "../src/utils/platform.ts";
import { planVoice } from "../src/audio/voicePlanner.ts";
import { sapiTtsSynthesize } from "../src/providers/adapters/sapiTtsAdapter.ts";
import {
  edgeTtsHealth,
  edgeTtsSynthesize,
  isEdgeTtsCircuitOpen,
} from "../src/providers/adapters/edgeTtsAdapter.ts";
import {
  buildVoiceSyncedSubtitles,
  SUBTITLE_DEFAULT_MAX_CHARS,
  SUBTITLE_DEFAULT_MIN_CUE_SEC,
  SUBTITLE_DEFAULT_MAX_CUE_SEC,
} from "../src/pipeline/subtitleTiming.ts";
import { formatSrtTimestamp } from "../src/utils/srtTime.ts";
import { allocateSceneDurations } from "../src/pipeline/sceneTiming.ts";
import { burnInSubtitleStyle } from "../src/rendering/audioMix.ts";
import { buildAdvancedVoiceMusicMix } from "../src/audio/audioMixEngine.ts";
import { renderMoodMusic } from "../src/audio/musicLibrary.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FFMPEG = getFFmpegCommand();
const FFPROBE = getFFprobeCommand();

const script =
  "Dừng lại nếu bạn đang debug mô hình trí tuệ nhân tạo. Chú ý hoàn thành kịch bản trước khi render. Kiểm tra API và pipeline. Theo dõi để xem mẹo kỹ thuật tiếp theo.";
const topic = "debug mô hình AI";
const language = "vi";
const requestedSec = 15;

const outRoot = path.resolve(__dirname, "../data/quality_probes/vp90_sample");
fs.mkdirSync(outRoot, { recursive: true });

function probeDur(p) {
  try {
    const out = execFileSync(
      FFPROBE,
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", p],
      { encoding: "utf8" }
    ).trim();
    const n = Number(out);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

const plan = planVoice({ topic, script, language, category: "tech_explainer" });
const voicePath = path.join(outRoot, "voice.mp3");

let ttsMeta = { provider: "none", ratePercent: plan.ratePercent, voiceId: plan.voiceId };
if (!isEdgeTtsCircuitOpen()) {
  const h = await edgeTtsHealth();
  if (h.ok) {
    try {
      const r = await edgeTtsSynthesize(plan.ttsText, voicePath, language, {
        voice: plan.voiceId,
        ratePercent: plan.ratePercent,
        writeSubtitles: true,
      });
      ttsMeta = { provider: "edge_tts", ratePercent: plan.ratePercent, voiceId: r.voice };
    } catch (e) {
      console.warn("edge_tts failed", e instanceof Error ? e.message : e);
    }
  }
}
if (!fs.existsSync(voicePath)) {
  await sapiTtsSynthesize(plan.ttsText, voicePath);
  ttsMeta = { provider: "sapi_tts", ratePercent: plan.ratePercent, voiceId: "windows-sapi" };
}

const voiceDur = probeDur(voicePath);
const targetDur = Math.min(requestedSec, Math.max(14, voiceDur || requestedSec));
const cues = buildVoiceSyncedSubtitles(script, Math.min(voiceDur || targetDur, targetDur), {
  maxChars: SUBTITLE_DEFAULT_MAX_CHARS,
  minCueSec: SUBTITLE_DEFAULT_MIN_CUE_SEC,
  maxCueSec: SUBTITLE_DEFAULT_MAX_CUE_SEC,
});
const srtPath = path.join(outRoot, "subs.srt");
{
  const lines = [];
  cues.forEach((c, i) => {
    lines.push(String(i + 1));
    lines.push(`${formatSrtTimestamp(c.startSec)} --> ${formatSrtTimestamp(c.endSec)}`);
    lines.push(c.text);
    lines.push("");
  });
  fs.writeFileSync(srtPath, lines.join("\n"), "utf8");
}

const sceneTexts = [
  "debug mô hình trí tuệ nhân tạo trên màn hình code",
  "hoàn thành kịch bản và kiểm tra API pipeline",
  "theo dõi mẹo kỹ thuật tiếp theo",
];
const durs = allocateSceneDurations(sceneTexts, targetDur, 3.5);
const colors = ["#1b3a4b", "#0f4c5c", "#1a535c"];
const clipPaths = [];
for (let i = 0; i < sceneTexts.length; i++) {
  const img = path.join(outRoot, `scene_${i}.png`);
  const clip = path.join(outRoot, `scene_${i}.mp4`);
  // solid tech-toned still (no stock needed for timing proof)
  execFileSync(
    FFMPEG,
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${colors[i]}:s=1080x1920:d=1`,
      "-frames:v",
      "1",
      img,
    ],
    { stdio: "ignore" }
  );
  const dur = durs[i];
  execFileSync(
    FFMPEG,
    [
      "-y",
      "-loop",
      "1",
      "-i",
      img,
      "-vf",
      `scale=1080:1920,zoompan=z='min(zoom+0.0008,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.round(dur * 30)}:s=1080x1920:fps=30,format=yuv420p`,
      "-t",
      String(dur),
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-an",
      clip,
    ],
    { stdio: "ignore" }
  );
  clipPaths.push(clip);
}

const concatList = path.join(outRoot, "concat.txt");
fs.writeFileSync(
  concatList,
  clipPaths.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n")
);
const concatPath = path.join(outRoot, "concat.mp4");
execFileSync(
  FFMPEG,
  ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", concatPath],
  { stdio: "ignore" }
);

const musicPath = path.join(outRoot, "bed.mp3");
const music = await renderMoodMusic(
  musicPath,
  "tech_focus",
  Math.max(targetDur, voiceDur || targetDur)
);
const mix = buildAdvancedVoiceMusicMix({
  musicVolume: 0.06,
  duckUnderVoice: true,
  voiceDurationSec: voiceDur,
  timelineSec: targetDur,
}).filterComplex;

const escapedSrt = srtPath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
const style = burnInSubtitleStyle().replace(/:/g, "\\:");
const finalPath = path.join(outRoot, "final.mp4");
execFileSync(
  FFMPEG,
  [
    "-y",
    "-i",
    concatPath,
    "-i",
    voicePath,
    "-i",
    musicPath,
    "-filter_complex",
    `${mix}`,
    "-vf",
    `subtitles='${escapedSrt}':force_style='${style}'`,
    "-map",
    "0:v",
    "-map",
    "[aout]",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-t",
    targetDur.toFixed(3),
    "-movflags",
    "+faststart",
    finalPath,
  ],
  { stdio: "inherit" }
);

const finalDur = probeDur(finalPath);
const dwell = cues.map((c) => c.endSec - c.startSec);
const meta = {
  createdAt: new Date().toISOString(),
  topic,
  script,
  ttsMeta,
  voiceDur,
  targetDur,
  finalDur,
  cueCount: cues.length,
  avgDwellSec: Number((dwell.reduce((a, b) => a + b, 0) / dwell.length).toFixed(3)),
  minDwellSec: Number(Math.min(...dwell).toFixed(3)),
  under1_5: dwell.filter((d) => d < 1.5).length,
  finalPath,
  srtPath,
  width: 1080,
  height: 1920,
};
fs.writeFileSync(path.join(outRoot, "sample_meta.json"), JSON.stringify(meta, null, 2), "utf8");
console.log(JSON.stringify(meta, null, 2));
