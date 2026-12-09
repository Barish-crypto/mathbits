/**
 * M4.2 live experiments A/B/C — math, physics, biology|chemistry.
 * Additive educational path; does not change free-produce defaults.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { getFFmpegCommand, getFFprobeCommand } from "../src/utils/platform.js";
import { runDomainPipeline } from "../src/domains/registry.js";
import { renderDomainClipMp4 } from "../src/domains/render/domainClip.js";
import { AudioIntelligenceEngine } from "../src/audio/audioEngine.js";
import { edgeTtsHealth } from "../src/providers/adapters/edgeTtsAdapter.js";
import {
  encodeProfileFor,
  ffmpegEncodeArgs,
  assertProfileBitrateFloor,
} from "../src/rendering/encodeProfiles.js";
import { srtToAssBottom } from "../src/rendering/m41Subtitles.js";
import {
  buildM41QualityReport,
  checkAvSyncSkew,
  checkDurationBand,
  checkResolution,
  type M41Check,
} from "../src/rendering/m41QualityGate.js";

const execFileAsync = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(HERE, "..");
const OUT_ROOT = path.join(SERVER_ROOT, "outputs", "m42");
const PROFILE = encodeProfileFor("vertical_9x16", 30);
const TARGET_SEC = 55;

type Experiment = {
  id: string;
  topic: string;
  narration: string;
  domainExpect: string;
};

const EXPERIMENTS: Experiment[] = [
  {
    id: "A-math-quadratic",
    topic: "Hàm bậc hai y = x² − 2x − 3",
    domainExpect: "mathematics",
    narration:
      "Hàm bậc hai trông thế nào trên mặt phẳng? Vẽ hệ trục Descartes, rồi đường cong y bằng x bình phương trừ hai x trừ ba. Đỉnh nằm tại một một, trừ bốn. Hai nghiệm thực là trừ một và ba. Đạo hàm y phẩy bằng hai x trừ hai cho độ dốc tiếp tuyến khi điểm chạy trên đồ thị. Đây là mô hình đại số trên số thực — chưa gắn đơn vị vật lý.",
  },
  {
    id: "B-physics-projectile",
    topic: "Chuyển động ném xiên",
    domainExpect: "physics",
    narration:
      "Ném xiên lý tưởng: vận tốc ban đầu hai mươi mét trên giây, góc bốn mươi lăm độ, g bằng chín phẩy tám một. Không sức cản không khí. Thành phần ngang không đổi; thành phần đứng giảm theo g. Quỹ đạo là đường parabola. Vectơ vận tốc luôn tiếp tuyến quỹ đạo. Đây là mô hình đơn giản hóa — không phải quỹ đạo thực tế đầy đủ.",
  },
  {
    id: "C-biology-dna",
    topic: "Nhân bản DNA",
    domainExpect: "biology",
    narration:
      "DNA xoắn kép mang cặp base A với T, C với G. Nhân bản bắt đầu bằng tháo xoắn, gắn primer, rồi polymerase tổng hợp mạch mới. Kết quả: hai phân tử con theo cơ chế bán bảo toàn. Đây là sơ đồ khái niệm giáo khoa — không phải mô phỏng động lực phân tử.",
  },
];

interface Cue {
  start: number;
  end: number;
  text: string;
}

function writeSrt(cues: Cue[], file: string) {
  const body = cues
    .map((c, i) => {
      const fmt = (s: number) => {
        const ms = Math.max(0, Math.round(s * 1000));
        const h = Math.floor(ms / 3_600_000);
        const m = Math.floor((ms % 3_600_000) / 60_000);
        const sec = Math.floor((ms % 60_000) / 1000);
        const milli = ms % 1000;
        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(milli).padStart(3, "0")}`;
      };
      return `${i + 1}\n${fmt(c.start)} --> ${fmt(c.end)}\n${c.text}\n`;
    })
    .join("\n");
  fs.writeFileSync(file, body, "utf8");
}

function proportionalCues(script: string, durationSec: number): Cue[] {
  const parts = script
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const weights = parts.map((p) => Math.max(1, p.length));
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  let t = 0;
  return parts.map((text, i) => {
    const dur = (weights[i]! / sum) * durationSec;
    const start = t;
    const end = i === parts.length - 1 ? durationSec : t + dur;
    t = end;
    return { start, end, text };
  });
}

async function produceOne(exp: Experiment) {
  const jobId = `m42-${exp.id}-${Date.now()}`;
  const workDir = path.join(OUT_ROOT, jobId);
  fs.mkdirSync(path.join(workDir, "audio"), { recursive: true });
  fs.mkdirSync(path.join(workDir, "frames"), { recursive: true });

  const pipe = runDomainPipeline(exp.topic, {}, { durationSec: TARGET_SEC, stepCount: 14 });
  if (!pipe.ok || !pipe.frames || !pipe.model) {
    throw new Error(`${exp.id} pipeline failed: ${JSON.stringify(pipe)}`);
  }
  if (pipe.hit?.domainId !== exp.domainExpect) {
    throw new Error(`${exp.id} domain ${pipe.hit?.domainId} ≠ ${exp.domainExpect}`);
  }

  const silent = path.join(workDir, "visual_silent.mp4");
  await renderDomainClipMp4(silent, pipe.frames, {
    width: PROFILE.width,
    height: PROFILE.height,
    durationSec: TARGET_SEC,
    motionFps: 6,
    outFps: 30,
  });

  const audioDir = path.join(workDir, "audio");
  void (await edgeTtsHealth()); // probe only — product path is music_only
  const audioEngine = new AudioIntelligenceEngine({
    dbPath: path.join(SERVER_ROOT, "data", "reel_factory.db"),
  });
  // Align with MathBits Create: visualize + music (no VO). Pad audio to full timeline.
  const audioMode: "voice" | "music_only" = "music_only";
  const audio = await audioEngine.resolveAll({
    jobId,
    topic: exp.topic,
    script: exp.narration,
    language: "vi",
    styleHint: "educational scientific calm",
    category: "education",
    workDir: audioDir,
    videoDurationSec: TARGET_SEC,
    audioMode: "music_only",
  });
  const voicePath =
    audio.music?.localPath && fs.existsSync(audio.music.localPath) ? audio.music.localPath : null;
  const timelineSec = TARGET_SEC;
  const cues = proportionalCues(exp.narration, timelineSec);
  const srt = path.join(workDir, "subtitles_vi.srt");
  const ass = path.join(workDir, "subtitles_vi.ass");
  writeSrt(cues, srt);
  fs.writeFileSync(ass, srtToAssBottom(fs.readFileSync(srt, "utf8")), "utf8");

  const finalMp4 = path.join(workDir, "final.mp4");
  const assEsc = ass.replace(/\\/g, "/").replace(/:/g, "\\:");
  const vf = [
    "scale=1080:1920:force_original_aspect_ratio=decrease",
    "pad=1080:1920:(ow-iw)/2:(oh-ih)/2",
    "fps=30",
    "format=yuv420p",
    `ass='${assEsc}'`,
  ].join(",");
  if (!voicePath) {
    throw new Error(`${exp.id}: no voice or music audio path`);
  }
  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-i",
      silent,
      "-i",
      voicePath,
      "-filter_complex",
      `[0:v]tpad=stop_mode=clone:stop_duration=1.2,${vf}[v];[1:a]aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur=${timelineSec},atrim=0:${timelineSec},loudnorm=I=-16:TP=-1.5:LRA=11[a]`,
      "-map",
      "[v]",
      "-map",
      "[a]",
      "-t",
      String(timelineSec),
      ...ffmpegEncodeArgs(PROFILE),
      finalMp4,
    ],
    { maxBuffer: 64 * 1024 * 1024 }
  );

  const probeRaw = execFileSync(
    getFFprobeCommand(),
    ["-v", "error", "-show_format", "-show_streams", "-of", "json", finalMp4],
    { encoding: "utf8" }
  );
  const probe = JSON.parse(probeRaw) as {
    format?: { duration?: string; bit_rate?: string; size?: string };
    streams?: Array<Record<string, string>>;
  };
  fs.writeFileSync(path.join(workDir, "ffprobe.json"), probeRaw, "utf8");
  const duration = Number(probe.format?.duration || 0);
  const vStream = probe.streams?.find((s) => s.codec_type === "video");
  const aStream = probe.streams?.find((s) => s.codec_type === "audio");
  const br = Number(probe.format?.bit_rate || 0) / 1000;
  const floor = assertProfileBitrateFloor(br, PROFILE);
  const sha = crypto.createHash("sha256").update(fs.readFileSync(finalMp4)).digest("hex");

  // frames + blackdetect + freezedetect
  for (const [name, t] of [
    ["frame_open.png", 2],
    ["frame_mid.png", Math.max(3, duration / 2)],
    ["frame_end.png", Math.max(4, duration - 3)],
  ] as const) {
    await execFileAsync(getFFmpegCommand(), [
      "-y",
      "-ss",
      String(t),
      "-i",
      finalMp4,
      "-frames:v",
      "1",
      path.join(workDir, "frames", name),
    ]);
  }
  let black = false;
  try {
    const { stderr } = await execFileAsync(
      getFFmpegCommand(),
      ["-i", finalMp4, "-vf", "blackdetect=d=0.5:pix_th=0.10", "-f", "null", "-"],
      { encoding: "utf8" }
    );
    black = /black_start/.test(stderr);
  } catch (e: unknown) {
    const err = e as { stderr?: string };
    black = /black_start/.test(err.stderr || "");
  }
  const freezeLog = path.join(workDir, "freezedetect.log");
  try {
    await execFileAsync(
      getFFmpegCommand(),
      ["-i", finalMp4, "-vf", "freezedetect=n=0.003:d=0.5", "-f", "null", "-"],
      { encoding: "utf8" }
    );
  } catch (e: unknown) {
    const err = e as { stderr?: string };
    fs.writeFileSync(freezeLog, err.stderr || String(e), "utf8");
  }

  const checks: M41Check[] = [
    checkResolution(Number(vStream?.width), Number(vStream?.height), 1080, 1920),
    checkDurationBand(duration, 45, 65),
    checkAvSyncSkew(duration, Number(aStream?.duration || 0)),
    {
      id: "encode_profile",
      category: "technical",
      status: vStream?.codec_name === "h264" && aStream?.codec_name === "aac" ? "PASS" : "FAILED",
      detail: `v=${vStream?.codec_name} a=${aStream?.codec_name}`,
      automated: true,
    },
    {
      id: "bitrate_floor",
      category: "technical",
      status: floor.ok ? "PASS" : "WARNING",
      detail: floor.detail,
      automated: true,
    },
    {
      id: "video_stream_bitrate",
      category: "technical",
      status: Number(vStream?.bit_rate || 0) / 1000 >= 500 ? "PASS" : "WARNING",
      detail: `video ${(Number(vStream?.bit_rate || 0) / 1000).toFixed(0)} kbps (M4.1.1 debt if ≪ 2500)`,
      automated: true,
    },
    {
      id: "blackdetect",
      category: "visual",
      status: black ? "WARNING" : "PASS",
      detail: black ? "black_start seen" : "no black_start",
      automated: true,
    },
    {
      id: "scientific_domain",
      category: "scientific",
      status: pipe.science?.ok ? "PASS" : "FAILED",
      detail: `${pipe.model.domainId}/${pipe.model.conceptId} issues=${pipe.science?.issues.length ?? 0}`,
      automated: true,
    },
    {
      id: "voice_quality_human",
      category: "human",
      status: "NOT_VERIFIED",
      detail: `audioMode=${audioMode}`,
      automated: false,
    },
    {
      id: "narration_sync_human",
      category: "human",
      status: "NOT_VERIFIED",
      detail: "Requires human review (M4.1.1 debt)",
      automated: false,
    },
  ];
  const m41 = buildM41QualityReport({ jobId, outputPath: finalMp4, checks });

  const report = {
    jobId,
    experiment: exp.id,
    topic: exp.topic,
    domain: pipe.model.domainId,
    concept: pipe.model.conceptId,
    assumptions: pipe.model.assumptions,
    output_path: finalMp4,
    sha256: sha,
    size: fs.statSync(finalMp4).size,
    duration,
    bit_rate_kbps: br,
    audio_mode: audioMode,
    m41,
    science: pipe.science,
    frames: ["frame_open.png", "frame_mid.png", "frame_end.png"].map((n) =>
      path.join(workDir, "frames", n)
    ),
  };
  fs.writeFileSync(path.join(workDir, "qc_report.json"), JSON.stringify(report, null, 2));
  fs.writeFileSync(
    path.join(workDir, "script.json"),
    JSON.stringify({ language: "vi", narration: exp.narration, cues }, null, 2)
  );
  return report;
}

fs.mkdirSync(OUT_ROOT, { recursive: true });
const only = process.argv[2];
const list = only ? EXPERIMENTS.filter((e) => e.id.startsWith(only) || e.id === only) : EXPERIMENTS;
const results = [];
for (const exp of list) {
  console.log("producing", exp.id);
  const r = await produceOne(exp);
  results.push(r);
  console.log(JSON.stringify({ id: r.experiment, path: r.output_path, sha256: r.sha256, overall: r.m41.overall }, null, 2));
}
fs.writeFileSync(path.join(OUT_ROOT, "m42_live_summary.json"), JSON.stringify(results, null, 2));
console.log("done", results.length);
