/**
 * Subtitle calibrated analysis — timing evidence, no fixed VN=85.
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
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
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

function loadWordEndSec(workDir: string): number | null {
  const wp = path.join(workDir, "words.json");
  if (!fs.existsSync(wp)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(wp, "utf8")) as {
      words?: Array<{ end?: number }>;
      durationSec?: number;
    };
    if (typeof raw.durationSec === "number") return raw.durationSec;
    const words = raw.words || [];
    if (!words.length) return null;
    return Math.max(...words.map((w) => Number(w.end) || 0));
  } catch {
    return null;
  }
}

export function analyzeSubtitlesCalibrated(opts: {
  subsPath?: string;
  workDir: string;
}): ScoreEnvelope & { cues: number; issues: SubtitleCueIssue[]; hasVietnamese: boolean } {
  const limitations = [
    "Safe-zone check is geometric heuristic for 9:16 burn-in, not OCR of final MP4",
    "Timing sync uses words.json end when available",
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
    };
  }

  const text = fs.readFileSync(opts.subsPath, "utf8");
  const cues = parseSrt(text);
  const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text);
  const issues: SubtitleCueIssue[] = [];
  const voiceEnd = loadWordEndSec(opts.workDir);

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
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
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
    // cut mid-word heuristic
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
    // early/late first cue
    if (cues[0].start > 2.5) {
      issues.push({
        timestamp: cues[0].start,
        issue: "first_cue_late",
        evidence: [`start=${cues[0].start}`],
        severity: "info",
      });
    }
  } else {
    issues.push({
      timestamp: 0,
      issue: "timing_sync_insufficient_evidence",
      evidence: ["words.json missing or unreadable"],
      severity: "info",
    });
  }

  const warnN = issues.filter((i) => i.severity === "warning").length;
  const critN = issues.filter((i) => i.severity === "critical").length;

  const parts: BreakdownPart[] = [
    {
      id: "presence",
      score: cues.length === 0 ? 0 : Math.min(100, 40 + Math.min(60, cues.length * 8)),
      weight: 25,
      reason: `cues=${cues.length} bytes=${Buffer.byteLength(text)} vi=${hasVietnamese}`,
      evidence: [opts.subsPath, `cues=${cues.length}`],
      confidence: 0.95,
    },
    {
      id: "timing",
      score:
        voiceEnd == null
          ? null
          : Math.max(0, 100 - warnN * 12 - critN * 25 - (issues.some((i) => i.issue.includes("mismatch")) ? 20 : 0)),
      weight: 30,
      reason: voiceEnd == null ? "No words.json — timing INSUFFICIENT" : `voiceEnd=${voiceEnd}`,
      evidence: issues.filter((i) => /timing|mismatch|late|overlap/i.test(i.issue)).flatMap((i) => i.evidence),
      confidence: voiceEnd == null ? 0.2 : 0.75,
    },
    {
      id: "density",
      score: Math.max(0, 100 - dense * 15 - Math.max(0, maxChars - 70) * 2),
      weight: 25,
      reason: `denseCues=${dense} maxChars=${maxChars}`,
      evidence: [`dense=${dense}`, `maxChars=${maxChars}`],
      confidence: 0.7,
    },
    {
      id: "duplication_cuts",
      score: Math.max(
        0,
        100 -
          issues.filter((i) => i.issue.includes("duplicate") || i.issue.includes("cut")).length * 12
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
  else if (voiceEnd == null) status = "PARTIAL";
  else if (critN > 0) status = "PARTIAL";

  // If timing component null and others exist → PARTIAL not pretty COMPLETED-only
  if (parts.some((p) => p.score == null) && status === "COMPLETED") status = "PARTIAL";

  return {
    ...envelope({
      score,
      status,
      confidence: meanConfidence(parts),
      evidence: [opts.subsPath, `cues=${cues.length}`, ...issues.slice(0, 8).map((i) => `t=${i.timestamp}:${i.issue}`)],
      warnings: issues.filter((i) => i.severity !== "info").map((i) => `${i.issue}@${i.timestamp}`),
      limitations,
      breakdown: parts,
    }),
    cues: cues.length,
    issues,
    hasVietnamese,
  };
}
