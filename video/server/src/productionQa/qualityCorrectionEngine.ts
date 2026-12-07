/**
 * QualityCorrectionEngine — RECOMMEND / AUTO_FIX_SAFE / REQUIRES_APPROVAL.
 * Uses M18 checkpoint + heal idempotency patterns; never destructive regen from
 * low-confidence subjective recommendations.
 */
import fs from "node:fs";
import path from "node:path";
import { saveCheckpoint } from "../ops/jobCheckpoints.js";
import { getActiveRubric } from "./rubrics.js";
import { evidence, newId } from "./helpers.js";
import type {
  CorrectionAction,
  CorrectionMode,
  ProductionQaRunInput,
  QualityFinding,
} from "./types.js";

const executedKeys = new Map<string, number>();
const DEDUPE_TTL_MS = 120_000;

function dedupe(key: string): boolean {
  const now = Date.now();
  for (const [k, ts] of executedKeys) {
    if (now - ts > DEDUPE_TTL_MS) executedKeys.delete(k);
  }
  if (executedKeys.has(key)) return true;
  executedKeys.set(key, now);
  return false;
}

/** Clamp cue ends that overrun media duration — safe, reversible (writes .bak). */
export function clampSubtitleCuesToMedia(opts: {
  subsPath: string;
  mediaDurationSec: number;
  slackSec?: number;
}): { changed: boolean; clamped: number; backupPath?: string; detail: string } {
  const slack = opts.slackSec ?? 0.05;
  const limit = Math.max(0.2, opts.mediaDurationSec - slack);
  if (!fs.existsSync(opts.subsPath)) {
    return { changed: false, clamped: 0, detail: "subs missing" };
  }
  const text = fs.readFileSync(opts.subsPath, "utf8");
  const blocks = text.replace(/\r/g, "").split(/\n\n+/);
  const toSec = (t: string) => {
    const m = t.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) return 0;
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
  };
  const toRaw = (sec: number) => {
    const ms = Math.max(0, Math.round(sec * 1000));
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const s = Math.floor((ms % 60_000) / 1000);
    const frac = ms % 1000;
    const pad = (n: number, w = 2) => String(n).padStart(w, "0");
    return `${pad(h)}:${pad(m)}:${pad(s)},${pad(frac, 3)}`;
  };

  let clamped = 0;
  const next: string[] = [];
  for (const b of blocks) {
    const lines = b.split("\n");
    if (lines.length < 2) {
      if (b.trim()) next.push(b);
      continue;
    }
    const tm = lines[1].match(/(.+?)\s*-->\s*(.+)/);
    if (!tm) {
      next.push(b);
      continue;
    }
    let start = toSec(tm[1]);
    let end = toSec(tm[2]);
    if (end > limit + 0.001) {
      end = limit;
      if (start >= end) start = Math.max(0, end - 0.2);
      lines[1] = `${toRaw(start)} --> ${toRaw(end)}`;
      clamped++;
    }
    next.push(lines.join("\n"));
  }

  if (!clamped) return { changed: false, clamped: 0, detail: "no overrun cues" };
  const backupPath = `${opts.subsPath}.bak`;
  fs.copyFileSync(opts.subsPath, backupPath);
  fs.writeFileSync(opts.subsPath, next.join("\n\n").trimEnd() + "\n", "utf8");
  return {
    changed: true,
    clamped,
    backupPath,
    detail: `clamped ${clamped} cues to ≤${limit.toFixed(3)}s; backup ${path.basename(backupPath)}`,
  };
}

function decideMode(finding: QualityFinding, rubricAutoMin: number): CorrectionMode {
  if (finding.correctionMode) {
    if (
      finding.correctionMode === "AUTO_FIX_SAFE" &&
      finding.confidence < rubricAutoMin
    ) {
      return "REQUIRES_APPROVAL";
    }
    if (
      finding.correctionMode === "AUTO_FIX_SAFE" &&
      finding.evidence.some((e) => e.kind === "subjective" || e.kind === "heuristic") &&
      finding.confidence < 0.8
    ) {
      return "RECOMMEND";
    }
    return finding.correctionMode;
  }
  if (finding.severity === "info") return "RECOMMEND";
  return "REQUIRES_APPROVAL";
}

export async function planAndMaybeApplyCorrections(opts: {
  findings: QualityFinding[];
  input: ProductionQaRunInput;
  mediaDurationSec?: number | null;
  applySafeFixes?: boolean;
}): Promise<CorrectionAction[]> {
  const rubric = getActiveRubric();
  const actions: CorrectionAction[] = [];
  const apply = opts.applySafeFixes === true && opts.input.mocked !== true;

  for (const finding of opts.findings) {
    if (
      finding.severity === "info" &&
      finding.status !== "FAILED" &&
      !finding.correctionMode
    ) {
      continue;
    }
    const mode = decideMode(finding, rubric.autoFixMinConfidence);
    const idempotencyKey = `m20fix:${opts.input.videoJobId || "adhoc"}:${finding.code}:${finding.id}`;
    const action: CorrectionAction = {
      id: newId("fix"),
      findingId: finding.id,
      mode,
      code: finding.code,
      description: finding.suggestedAction || finding.message,
      idempotencyKey,
      confidence: finding.confidence,
      executed: false,
    };

    if (mode === "RECOMMEND" || mode === "REQUIRES_APPROVAL") {
      actions.push(action);
      continue;
    }

    // AUTO_FIX_SAFE
    if (!apply) {
      action.detail = "AUTO_FIX_SAFE planned but applySafeFixes=false";
      actions.push(action);
      continue;
    }

    if (dedupe(idempotencyKey)) {
      action.detail = "duplicate suppressed (idempotency TTL)";
      action.executed = true;
      action.success = true;
      actions.push(action);
      continue;
    }

    if (
      (finding.code === "cue_past_media_duration" ||
        finding.code === "subtitle_timeline_failed") &&
      opts.mediaDurationSec &&
      opts.mediaDurationSec > 0
    ) {
      const subsPath =
        opts.input.subsPath && fs.existsSync(opts.input.subsPath)
          ? opts.input.subsPath
          : opts.input.workDir
            ? ["subs.srt", "subtitles.srt", "final.srt"]
                .map((n) => path.join(opts.input.workDir!, n))
                .find((p) => fs.existsSync(p))
            : undefined;
      if (subsPath) {
        if (opts.input.videoJobId) {
          try {
            saveCheckpoint({
              jobId: opts.input.videoJobId,
              stage: "qa",
              status: "running",
              idempotencyKey,
              payload: {
                correction: "clamp_subtitles",
                evidence: evidence({
                  kind: "measured",
                  summary: "M20 AUTO_FIX_SAFE subtitle clamp",
                  path: subsPath,
                }),
              },
            });
            action.checkpointStage = "qa";
          } catch {
            // checkpoint optional when DB not ready in unit tests
          }
        }
        const result = clampSubtitleCuesToMedia({
          subsPath,
          mediaDurationSec: opts.mediaDurationSec,
        });
        action.executed = true;
        action.success = result.changed || result.clamped === 0;
        action.detail = result.detail;
        actions.push(action);
        continue;
      }
    }

    action.mode = "REQUIRES_APPROVAL";
    action.detail = "No safe local fixer bound for this code — escalated";
    actions.push(action);
  }

  return actions;
}

/** Test helper — clear idempotency map between cases. */
export function resetCorrectionDedupeForTests(): void {
  executedKeys.clear();
}
