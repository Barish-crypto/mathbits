/**
 * Subtitle calibrated analysis — timing vs media duration + words.json.
 * M15.3.2: detect cue_past_media_duration (e.g. edu 33.774 > 29.16).
 */
import fs from "node:fs";
import path from "node:path";
import { envelope, meanConfidence, weightedScore, type BreakdownPart, type ScoreEnvelope } from "./calibration.js";

export interface SubtitleCueIssue {
  timestamp: number;
  end?: number;
  issue: string;
  evidence: string[];
  severity: "info" | "warning" | "critical";
}

function parseSrt(text: string): Array<{ idx: number; start: number; end: number; body: string }> {
  const blocks = text.replace(/\r/g, "").split(/\n\n+/);
  const out: Array<{ idx: number; start: number; end: number; body: string }> = [];
  const toSec = (t: string) => {
    const m = t.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) return 0;
    const h = Number(m[1]);
    const min = Number(m[2]);
    const sec = Number(m[3]);
    const ms = Number(m[4]);
    if (![h, min, sec, ms].every((n) => Number.isFinite(n))) return 0;
    return h * 3600 + min * 60 + sec + ms / 1000;
  };
  for (const b of blocks) {
    const lines = b.split("\n").filter(Boolean);
    if (lines.length < 2) continue;
    const idx = Number(lines[0]);
    const tm = lines[1].match(/(.+?)\s*-->\s*(.+)/);
    if (!tm) continue;
    out.push({
      idx: Number.isFinite(idx) ? idx : out.length + 1,
      start: toSec(tm[1]),
      end: toSec(tm[2]),
      body: lines.slice(2).join(" "),
    });
  }
  return out;
}

/** words.json may be `{words,durationSec}` or a bare array of `{word,startSec,endSec}`. */
export function loadWordEndSec(workDir: string): number | null {
  const wp = path.join(workDir, "words.json");
  if (!fs.existsSync(wp)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(wp, "utf8")) as
      | {
          words?: Array<{ end?: number; endSec?: number }>;
          durationSec?: number;
        }
      | Array<{ end?: number; endSec?: number }>;

    const maxFiniteEnd = (rows: Array<{ end?: number; endSec?: number }>): number | null => {
      const ends = rows
        .map((w) => Number(w.endSec ?? w.end))
        .filter((n) => Number.isFinite(n) && n >= 0);
      if (!ends.length) return null;
      return Math.max(...ends);
    };
    if (Array.isArray(raw)) {
      if (!raw.length) return null;
      return maxFiniteEnd(raw);
    }
    if (typeof raw.durationSec === "number" && Number.isFinite(raw.durationSec)) return raw.durationSec;
    const words = raw.words || [];
    if (!words.length) return null;
    return maxFiniteEnd(words);
  } catch {
    return null;
  }
}

const MEDIA_SLACK_SEC = 0.35;

export function analyzeSubtitlesCalibrated(opts: {
  subsPath?: string;
  workDir: string;
  /** final.mp4 / container duration from ffprobe — required for timeline integrity */
  mediaDurationSec?: number | null;
}): ScoreEnvelope & {
  cues: number;
  issues: SubtitleCueIssue[];
  hasVietnamese: boolean;
  mediaDurationSec?: number | null;
  lastCueEnd?: number | null;
  maxOverrunSec?: number | null;
} {
  const limitations = [
    "Safe-zone check is geometric heuristic for 9:16 burn-in, not OCR of final MP4",
    "Timing sync uses words.json endSec/end when available + mediaDurationSec from ffprobe",
  ];
  if (!opts.subsPath || !fs.existsSync(opts.subsPath)) {
    return {
      ...envelope({
        score: null,
        status: "SKIPPED",
        confidence: 1,
        evidence: ["no_subs.srt"],
        warnings: [],
        limitations,
        breakdown: [],
      }),
      cues: 0,
      issues: [],
      hasVietnamese: false,
      mediaDurationSec: opts.mediaDurationSec ?? null,
      lastCueEnd: null,
      maxOverrunSec: null,
    };
  }

  const text = fs.readFileSync(opts.subsPath, "utf8");
  const cues = parseSrt(text);
  const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text);
  const issues: SubtitleCueIssue[] = [];
  const voiceEnd = loadWordEndSec(opts.workDir);
  const mediaDur =
    typeof opts.mediaDurationSec === "number" && Number.isFinite(opts.mediaDurationSec)
      ? opts.mediaDurationSec
      : null;

  if (!cues.length) {
    issues.push({
      timestamp: 0,
      issue: "empty_or_malformed_srt",
      evidence: [opts.subsPath],
      severity: "critical",
    });
  }

  let maxChars = 0;
  let dense = 0;
  let maxOverrunSec = 0;
  let pastMediaCount = 0;

  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (!Number.isFinite(c.start) || !Number.isFinite(c.end)) {
      issues.push({
        timestamp: Number.isFinite(c.start) ? c.start : 0,
        end: Number.isFinite(c.end) ? c.end : undefined,
        issue: "non_finite_cue_timing",
        evidence: [`start=${c.start}`, `end=${c.end}`],
        severity: "critical",
      });
      continue;
    }
    const dur = Math.max(0.01, c.end - c.start);
    const chars = c.body.length;
    maxChars = Math.max(maxChars, chars);
    const cps = chars / dur;
    if (cps > 28) {
      dense++;
      issues.push({
        timestamp: c.start,
        end: c.end,
        issue: "high_chars_per_sec",
        evidence: [`cps=${cps.toFixed(1)}`, c.body.slice(0, 40)],
        severity: "warning",
      });
    }
    if (dur < 0.35 && chars > 8) {
      issues.push({
        timestamp: c.start,
        end: c.end,
        issue: "cue_too_short_for_text",
        evidence: [`dur=${dur.toFixed(2)}`, c.body.slice(0, 40)],
        severity: "warning",
      });
    }
    if (c.body.split(/\s+/).length > 14 || chars > 84) {
      issues.push({
        timestamp: c.start,
        end: c.end,
        issue: "possible_safezone_overflow_density",
        evidence: [`chars=${chars}`, "assume_bottom_safe_zone"],
        severity: "warning",
      });
    }
    if (/\S-$|\s[a-zà-ỹ]{1,2}$/i.test(c.body.trim()) && i < cues.length - 1) {
      issues.push({
        timestamp: c.start,
        end: c.end,
        issue: "possible_phrase_cut",
        evidence: [c.body.slice(-20)],
        severity: "info",
      });
    }
    if (i > 0 && cues[i - 1].body === c.body) {
      issues.push({
        timestamp: c.start,
        issue: "duplicate_cue_text",
        evidence: [c.body.slice(0, 40)],
        severity: "warning",
      });
    }
    if (i > 0 && c.start < cues[i - 1].end - 0.05) {
      issues.push({
        timestamp: c.start,
        issue: "overlapping_cues",
        evidence: [`prevEnd=${cues[i - 1].end}`, `start=${c.start}`],
        severity: "critical",
      });
    }

    // P0 timeline integrity: cue past final media duration
    if (mediaDur != null) {
      const overrunStart = c.start - (mediaDur + MEDIA_SLACK_SEC);
      const overrunEnd = c.end - (mediaDur + MEDIA_SLACK_SEC);
      if (overrunStart > 0 || overrunEnd > 0) {
        pastMediaCount++;
        const overrun = Math.max(0, overrunStart, overrunEnd);
        maxOverrunSec = Math.max(maxOverrunSec, overrun);
        issues.push({
          timestamp: c.start,
          end: c.end,
          issue: "cue_past_media_duration",
          evidence: [
            `cueStart=${c.start}`,
            `cueEnd=${c.end}`,
            `mediaDurationSec=${mediaDur}`,
            `overrunSec=${overrun.toFixed(3)}`,
          ],
          severity: "critical",
        });
      }
    }
  }

  const lastCueEnd = cues.length ? cues[cues.length - 1].end : null;

  if (mediaDur != null && voiceEnd != null && voiceEnd > mediaDur + MEDIA_SLACK_SEC) {
    issues.push({
      timestamp: voiceEnd,
      issue: "words_past_media_duration",
      evidence: [`voiceEnd=${voiceEnd}`, `mediaDurationSec=${mediaDur}`, `drift=${(voiceEnd - mediaDur).toFixed(3)}`],
      severity: "critical",
    });
  }

  if (voiceEnd != null && cues.length) {
    const last = cues[cues.length - 1];
    const drift = Math.abs(last.end - voiceEnd);
    if (drift > 1.25) {
      issues.push({
        timestamp: last.end,
        issue: "subtitle_audio_end_mismatch",
        evidence: [`lastCueEnd=${last.end}`, `voiceEnd=${voiceEnd}`, `drift=${drift.toFixed(2)}`],
        severity: "warning",
      });
    }
    if (cues[0].start > 2.5) {
      issues.push({
        timestamp: cues[0].start,
        issue: "first_cue_late",
        evidence: [`start=${cues[0].start}`],
        severity: "info",
      });
    }
  } else if (voiceEnd == null) {
    issues.push({
      timestamp: 0,
      issue: "timing_sync_insufficient_evidence",
      evidence: ["words.json missing, unreadable, or no endSec/end"],
      severity: "info",
    });
  }

  if (mediaDur == null) {
    issues.push({
      timestamp: 0,
      issue: "media_duration_unavailable",
      evidence: ["mediaDurationSec not provided — cannot assert cue_past_media_duration"],
      severity: "warning",
    });
  }

  const warnN = issues.filter((i) => i.severity === "warning").length;
  const critN = issues.filter((i) => i.severity === "critical").length;
  const pastIssues = issues.filter((i) => i.issue === "cue_past_media_duration");

  const timingScore = (() => {
    if (mediaDur == null && voiceEnd == null) return null;
    let s = 100;
    s -= warnN * 10;
    s -= Math.max(0, critN - pastMediaCount) * 20;
    if (pastMediaCount > 0) {
      s -= 40 + Math.min(40, Math.round(maxOverrunSec * 8)) + pastMediaCount * 5;
    }
    if (issues.some((i) => i.issue.includes("mismatch"))) s -= 15;
    return Math.max(0, s);
  })();

  const parts: BreakdownPart[] = [
    {
      id: "presence",
      score: cues.length === 0 ? 0 : Math.min(100, 40 + Math.min(60, cues.length * 8)),
      weight: 20,
      reason: `cues=${cues.length} bytes=${Buffer.byteLength(text)} vi=${hasVietnamese}`,
      evidence: [opts.subsPath, `cues=${cues.length}`],
      confidence: 0.95,
    },
    {
      id: "timing",
      score: timingScore,
      weight: 40,
      reason:
        mediaDur == null && voiceEnd == null
          ? "No mediaDurationSec/words.json — timing INSUFFICIENT"
          : `mediaDur=${mediaDur ?? "n/a"} voiceEnd=${voiceEnd ?? "n/a"} pastMedia=${pastMediaCount} maxOverrun=${maxOverrunSec.toFixed(3)}`,
      evidence: [
        ...(mediaDur != null ? [`mediaDurationSec=${mediaDur}`] : []),
        ...(voiceEnd != null ? [`voiceEnd=${voiceEnd}`] : []),
        ...(lastCueEnd != null ? [`lastCueEnd=${lastCueEnd}`] : []),
        ...pastIssues.slice(0, 6).flatMap((i) => i.evidence),
      ],
      confidence: mediaDur != null ? 0.9 : voiceEnd != null ? 0.7 : 0.2,
    },
    {
      id: "density",
      score: Math.max(0, 100 - dense * 15 - Math.max(0, maxChars - 70) * 2),
      weight: 20,
      reason: `denseCues=${dense} maxChars=${maxChars}`,
      evidence: [`dense=${dense}`, `maxChars=${maxChars}`],
      confidence: 0.7,
    },
    {
      id: "duplication_cuts",
      score: Math.max(
        0,
        100 - issues.filter((i) => i.issue.includes("duplicate") || i.issue.includes("cut")).length * 12
      ),
      weight: 20,
      reason: "duplicate/cut heuristics",
      evidence: issues
        .filter((i) => i.issue.includes("duplicate") || i.issue.includes("cut"))
        .map((i) => `t=${i.timestamp}:${i.issue}`),
      confidence: 0.6,
    },
  ];

  const score = weightedScore(parts);
  let status: ScoreEnvelope["status"] = "COMPLETED";
  if (cues.length === 0) status = "FAILED";
  else if (mediaDur == null && voiceEnd == null) status = "PARTIAL";
  else if (pastMediaCount > 0 && maxOverrunSec > 2) status = "FAILED";
  else if (critN > 0 || pastMediaCount > 0) status = "PARTIAL";
  else if (warnN > 0) status = "PARTIAL";

  // Score/status consistency: no COMPLETED with null timing or critical past-media
  if (parts.some((p) => p.score == null) && status === "COMPLETED") status = "PARTIAL";
  if (status === "FAILED" && pastMediaCount > 0) {
    // keep numeric diagnostic score but never vanity-high
  }

  return {
    ...envelope({
      score,
      status,
      confidence: meanConfidence(parts),
      evidence: [
        opts.subsPath,
        `cues=${cues.length}`,
        ...(mediaDur != null ? [`mediaDurationSec=${mediaDur}`] : ["mediaDurationSec=unavailable"]),
        ...(lastCueEnd != null ? [`lastCueEnd=${lastCueEnd}`] : []),
        ...issues.slice(0, 10).map((i) => `t=${i.timestamp}:${i.issue}`),
      ],
      warnings: issues.filter((i) => i.severity !== "info").map((i) => `${i.issue}@${i.timestamp}`),
      limitations,
      breakdown: parts,
    }),
    cues: cues.length,
    issues,
    hasVietnamese,
    mediaDurationSec: mediaDur,
    lastCueEnd,
    maxOverrunSec: pastMediaCount ? maxOverrunSec : mediaDur != null ? 0 : null,
  };
}
