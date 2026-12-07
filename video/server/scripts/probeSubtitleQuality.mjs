/**
 * VP-90 before/after subtitle dwell probe (no paid APIs).
 * Run: node --import tsx scripts/probeSubtitleQuality.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildVoiceSyncedSubtitles,
  SUBTITLE_DEFAULT_MAX_CHARS,
  SUBTITLE_DEFAULT_MIN_CUE_SEC,
  SUBTITLE_DEFAULT_MAX_CUE_SEC,
} from "../src/pipeline/subtitleTiming.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const script =
  "Dừng lại nếu bạn đang debug mô hình trí tuệ nhân tạo. Chú ý kịch bản hoàn thành trước khi render. Theo dõi để xem làn khói kỹ thuật tiếp theo về API và pipeline.";
const voiceSec = 15;

function stats(cues, label) {
  const durs = cues.map((c) => c.endSec - c.startSec);
  const avg = durs.reduce((a, b) => a + b, 0) / Math.max(1, durs.length);
  const min = Math.min(...durs);
  return {
    label,
    cues: cues.length,
    avgDwellSec: Number(avg.toFixed(3)),
    minDwellSec: Number(min.toFixed(3)),
    under1_5: durs.filter((d) => d < 1.5).length,
    texts: cues.map((c) => c.text.replace(/\n/g, " / ")),
  };
}

const legacy = buildVoiceSyncedSubtitles(script, voiceSec, {
  maxChars: 28,
  minCueSec: 0.7,
  maxCueSec: 3.0,
});
const neu = buildVoiceSyncedSubtitles(script, voiceSec, {
  maxChars: SUBTITLE_DEFAULT_MAX_CHARS,
  minCueSec: SUBTITLE_DEFAULT_MIN_CUE_SEC,
  maxCueSec: SUBTITLE_DEFAULT_MAX_CUE_SEC,
});

const report = {
  script,
  voiceSec,
  before: stats(legacy, "legacy_28_0.7_3.0"),
  after: stats(neu, "vp90_36_1.45_4.5"),
  improvement: {
    avgDwellDeltaSec: Number((stats(neu).avgDwellSec - stats(legacy).avgDwellSec).toFixed(3)),
    fewerCues: legacy.length - neu.length,
    fewerFlashUnder1_5: stats(legacy).under1_5 - stats(neu).under1_5,
  },
};

const outDir = path.resolve(__dirname, "../data/quality_probes");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "subtitle_dwell_probe.json");
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify(report, null, 2));
console.log("wrote", outPath);
