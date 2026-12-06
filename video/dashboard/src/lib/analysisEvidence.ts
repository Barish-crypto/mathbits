/**
 * Pure helpers for /analysis evidence UX.
 * Surfaces duration/subtitle integrity, PARTIAL vs COMPLETED, timeline coverage,
 * and confidence — never invents chart series or retention curves.
 */

/** Align with server DURATION_MATCH_TOLERANCE_SEC + DURATION_PROBE_EPSILON_SEC (~1.05). */
export const CUE_MEDIA_MATCH_TOLERANCE_SEC = 1.05;

export type EvidenceModule = {
  module: string;
  status: string;
  kind?: string;
  score?: number | null;
  summary?: string;
  findings?: string[];
  evidence?: string[];
  warnings?: string[];
  limitations?: string[];
  calibratedStatus?: string;
  qualityPassed?: boolean | null;
  breakdown?: Array<{
    id: string;
    score: number | null;
    reason: string;
    evidence: string[];
    confidence: number;
  }>;
  provenance?: {
    confidence?: number;
    status?: string;
    model?: string;
    error?: string;
  };
  data?: Record<string, unknown>;
};

export type AnalysisEvidenceJob = {
  status: string;
  qualityStatus?: string;
  modules?: EvidenceModule[];
  mp4?: {
    durationSec?: number;
    frameSamplePaths?: string[];
    frameFindings?: Array<{ timestamp: number; visualFinding: string; severity: string }>;
    gatePassed?: boolean;
  };
  performance?: {
    status?: string;
    jobMetrics?: Array<{
      jobId?: string;
      requestedDurationSec?: number;
      voiceDurationSec?: number;
      ffprobeDurationSec?: number;
      subtitleEndSec?: number;
      renderTimelineSec?: number;
      firstDivergenceStage?: string;
    }>;
  };
};

export type LifecycleHonesty = {
  jobStatus: string;
  qualityStatus: string;
  jobCompletedMeansQualityPass: false;
  note: string;
  qualityTone: "pass" | "fail" | "partial" | "unknown";
};

export type DurationSubtitleIntegrity = {
  mediaDurationSec: number | null;
  lastCueEnd: number | null;
  voiceEndSec: number | null;
  maxOverrunSec: number | null;
  cuePastMedia: boolean;
  wordsPastMedia: boolean;
  subtitleAudioEndMismatch: boolean;
  integrityLabel: "OK" | "WARN" | "FAIL" | "UNKNOWN";
  headline: string;
  details: string[];
  sourceModuleStatus: string | null;
};

export type TimelineCoverage = {
  sampleCount: number;
  stamps: number[];
  coverageLabel: "ok" | "low" | "none" | "unknown";
  insufficientCoverage: boolean;
  headline: string;
  details: string[];
};

export type ConfidenceRow = {
  module: string;
  calibratedStatus: string;
  confidence: number | null;
  score: number | null;
  kind: string;
};

function numFromFinding(findings: string[] | undefined, key: string): number | null {
  if (!findings?.length) return null;
  const re = new RegExp(`^${key}=(-?\\d+(?:\\.\\d+)?)$`);
  for (const f of findings) {
    const m = f.match(re);
    if (!m) continue;
    const n = Number(m[1]);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function numFromEvidence(items: string[] | undefined, key: string): number | null {
  return numFromFinding(items, key);
}

function pickNum(...vals: Array<number | null | undefined>): number | null {
  for (const v of vals) {
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

function hasIssue(haystacks: Array<string[] | undefined>, needle: RegExp): boolean {
  for (const list of haystacks) {
    if (!list) continue;
    if (list.some((x) => needle.test(x))) return true;
  }
  return false;
}

export function normalizeCalibratedStatus(raw: string | undefined | null): string {
  if (!raw) return "UNKNOWN";
  return String(raw).trim().toUpperCase();
}

/** Job lifecycle completed ≠ quality COMPLETED/PASS. */
export function lifecycleHonesty(job: Pick<AnalysisEvidenceJob, "status" | "qualityStatus">): LifecycleHonesty {
  const jobStatus = String(job.status || "unknown");
  const qualityStatus = normalizeCalibratedStatus(job.qualityStatus || "UNKNOWN");
  let qualityTone: LifecycleHonesty["qualityTone"] = "unknown";
  if (qualityStatus === "PASS") qualityTone = "pass";
  else if (qualityStatus === "FAIL") qualityTone = "fail";
  else if (qualityStatus === "PARTIAL") qualityTone = "partial";

  const note =
    jobStatus.toLowerCase() === "completed" && qualityStatus === "PARTIAL"
      ? "Job COMPLETED nhưng quality PARTIAL — không đồng nghĩa quality pass."
      : jobStatus.toLowerCase() === "completed" && qualityStatus === "PASS"
        ? "Job COMPLETED và quality PASS — vẫn xem evidence từng module."
        : jobStatus.toLowerCase() === "completed" && qualityStatus === "FAIL"
          ? "Job COMPLETED nhưng quality FAIL — có module fail / timeline critical."
          : "Job lifecycle và qualityStatus là hai trục độc lập.";

  return {
    jobStatus,
    qualityStatus,
    jobCompletedMeansQualityPass: false,
    note,
    qualityTone,
  };
}

export function extractDurationSubtitleIntegrity(job: AnalysisEvidenceJob): DurationSubtitleIntegrity {
  const sub = (job.modules || []).find((m) => m.module === "subtitle");
  const findings = sub?.findings || [];
  const evidence = sub?.evidence || [];
  const warnings = sub?.warnings || [];
  const data = (sub?.data || {}) as Record<string, unknown>;
  const timing = sub?.breakdown?.find((b) => b.id === "timing");

  const mediaDurationSec = pickNum(
    typeof data.mediaDurationSec === "number" && Number.isFinite(data.mediaDurationSec)
      ? data.mediaDurationSec
      : null,
    numFromFinding(findings, "mediaDurationSec"),
    numFromEvidence(evidence, "mediaDurationSec"),
    job.mp4?.durationSec
  );

  const lastCueEnd = pickNum(
    typeof data.lastCueEnd === "number" && Number.isFinite(data.lastCueEnd) ? data.lastCueEnd : null,
    numFromFinding(findings, "lastCueEnd"),
    numFromEvidence(evidence, "lastCueEnd")
  );

  const voiceFromTiming = timing?.evidence?.find((e) => e.startsWith("voiceEnd="));
  const voiceEndSec = pickNum(
    voiceFromTiming ? Number(voiceFromTiming.slice("voiceEnd=".length)) : null,
    (() => {
      const m = (timing?.reason || "").match(/voiceEnd=(-?\d+(?:\.\d+)?)/);
      return m ? Number(m[1]) : null;
    })()
  );

  const maxOverrunSec = pickNum(
    typeof data.maxOverrunSec === "number" && Number.isFinite(data.maxOverrunSec)
      ? data.maxOverrunSec
      : null,
    (() => {
      const m = (timing?.reason || "").match(/maxOverrun=(-?\d+(?:\.\d+)?)/);
      return m ? Number(m[1]) : null;
    })()
  );

  const cuePastMedia = hasIssue([findings, evidence, warnings], /cue_past_media_duration/);
  const wordsPastMedia = hasIssue([findings, evidence, warnings], /words_past_media_duration/);
  const subtitleAudioEndMismatch = hasIssue(
    [findings, evidence, warnings],
    /subtitle_audio_end_mismatch/
  );

  let integrityLabel: DurationSubtitleIntegrity["integrityLabel"] = "UNKNOWN";
  if (!sub) {
    integrityLabel = "UNKNOWN";
  } else if (cuePastMedia) {
    integrityLabel = "FAIL";
  } else if (wordsPastMedia || subtitleAudioEndMismatch) {
    integrityLabel = "WARN";
  } else if (
    mediaDurationSec != null &&
    lastCueEnd != null &&
    Math.abs(mediaDurationSec - lastCueEnd) <= CUE_MEDIA_MATCH_TOLERANCE_SEC
  ) {
    integrityLabel = "OK";
  } else if (mediaDurationSec != null || lastCueEnd != null) {
    integrityLabel = "WARN";
  }

  const details: string[] = [];
  if (mediaDurationSec != null) details.push(`mediaDurationSec=${mediaDurationSec}`);
  if (lastCueEnd != null) details.push(`lastCueEnd=${lastCueEnd}`);
  if (voiceEndSec != null) details.push(`voiceEnd=${voiceEndSec}`);
  if (maxOverrunSec != null) details.push(`maxOverrunSec=${maxOverrunSec}`);
  if (cuePastMedia) details.push("cue_past_media_duration");
  if (wordsPastMedia) details.push("words_past_media_duration");
  if (subtitleAudioEndMismatch) details.push("subtitle_audio_end_mismatch");

  const cal = normalizeCalibratedStatus(sub?.calibratedStatus || sub?.status);
  let headline = "Chưa có module subtitle — không suy diễn integrity.";
  if (sub) {
    if (integrityLabel === "FAIL") {
      headline = "Subtitle timeline FAIL: cue vượt media duration.";
    } else if (integrityLabel === "WARN" && wordsPastMedia) {
      headline = "Subtitle PARTIAL: words/voice vượt media (cue đã clip).";
    } else if (integrityLabel === "WARN") {
      headline = "Subtitle timing có lệch — xem evidence, không phải chart giả.";
    } else if (integrityLabel === "OK") {
      headline = "Subtitle end ≈ media duration (tolerance ≤1s).";
    } else {
      headline = `Subtitle ${cal} — thiếu số liệu duration.`;
    }
  }

  return {
    mediaDurationSec,
    lastCueEnd,
    voiceEndSec,
    maxOverrunSec,
    cuePastMedia,
    wordsPastMedia,
    subtitleAudioEndMismatch,
    integrityLabel,
    headline,
    details,
    sourceModuleStatus: sub ? cal : null,
  };
}

export function extractTimelineCoverage(job: AnalysisEvidenceJob): TimelineCoverage {
  const mp4 = (job.modules || []).find((m) => m.module === "mp4");
  const coveragePart = mp4?.breakdown?.find((b) => b.id === "sample_coverage");
  const findings = mp4?.findings || [];
  const warnings = mp4?.warnings || [];

  const sampleFromFinding = numFromFinding(findings, "frames");
  const sampleCount = pickNum(
    sampleFromFinding,
    coveragePart ? Number((coveragePart.reason.match(/samples=(\d+)/) || [])[1]) : null,
    job.mp4?.frameFindings?.length,
    job.mp4?.frameSamplePaths?.length,
    coveragePart?.evidence?.length
  ) ?? 0;

  const stamps: number[] = [];
  if (coveragePart?.evidence?.length) {
    for (const e of coveragePart.evidence) {
      const m = e.match(/^t=(-?\d+(?:\.\d+)?)$/);
      if (m) {
        const t = Number(m[1]);
        if (Number.isFinite(t)) stamps.push(t);
      }
    }
  }
  if (!stamps.length && job.mp4?.frameFindings?.length) {
    for (const f of job.mp4.frameFindings) {
      if (typeof f.timestamp === "number" && Number.isFinite(f.timestamp)) stamps.push(f.timestamp);
    }
  }

  const sampleCoverageFinding = findings.find((f) => f.startsWith("sampleCoverage="));
  const sampleCoverageVal = sampleCoverageFinding?.split("=")[1];
  const insufficientCoverage =
    warnings.some((w) => /insufficient_timeline_coverage/i.test(w)) ||
    sampleCoverageVal === "low" ||
    (sampleCount > 0 && sampleCount < 4);

  let coverageLabel: TimelineCoverage["coverageLabel"] = "unknown";
  if (!mp4) coverageLabel = "unknown";
  else if (sampleCount === 0) coverageLabel = "none";
  else if (insufficientCoverage) coverageLabel = "low";
  else coverageLabel = "ok";

  const details: string[] = [];
  details.push(`samples=${sampleCount}`);
  if (stamps.length) details.push(`stamps=${stamps.map((t) => t.toFixed(2)).join(",")}`);
  if (sampleCoverageVal) details.push(`sampleCoverage=${sampleCoverageVal}`);
  if (insufficientCoverage) details.push("insufficient_timeline_coverage");
  if (typeof job.mp4?.durationSec === "number" && Number.isFinite(job.mp4.durationSec)) {
    details.push(`mp4DurationSec=${job.mp4.durationSec}`);
  }

  let headline = "Chưa có module mp4 — không vẽ coverage giả.";
  if (mp4) {
    if (coverageLabel === "ok") headline = `Timeline coverage OK · ${sampleCount} samples (≥4).`;
    else if (coverageLabel === "low")
      headline = `Timeline coverage LOW · ${sampleCount} samples (<4) → PARTIAL.`;
    else if (coverageLabel === "none") headline = "Không extract được frame — INSUFFICIENT_EVIDENCE.";
    else headline = "Coverage chưa xác định.";
  }

  return {
    sampleCount,
    stamps,
    coverageLabel,
    insufficientCoverage,
    headline,
    details,
  };
}

export function confidenceRows(job: AnalysisEvidenceJob): ConfidenceRow[] {
  return (job.modules || []).map((m) => ({
    module: m.module,
    calibratedStatus: normalizeCalibratedStatus(m.calibratedStatus || m.status),
    confidence:
      typeof m.provenance?.confidence === "number" && Number.isFinite(m.provenance.confidence)
        ? m.provenance.confidence
        : null,
    score: typeof m.score === "number" && Number.isFinite(m.score) ? m.score : null,
    kind: m.kind || "?",
  }));
}

/** Format confidence as plain percent text — no fake gauge/chart. */
export function formatConfidence(c: number | null | undefined): string {
  if (c == null || !Number.isFinite(c)) return "—";
  // Accept 0–1 fractions or already-percent values (>1) without inventing 7900%.
  const pct = c > 1 ? c : c * 100;
  return `${Math.round(pct)}%`;
}

/** Optional metric cell — never print `NaN` from corrupt CSV/job rows. */
export function formatOptionalMetric(v: unknown, empty = "—"): string {
  if (typeof v !== "number" || !Number.isFinite(v)) return empty;
  return String(v);
}

export function moduleStatusTone(status: string): "completed" | "partial" | "failed" | "other" {
  const s = normalizeCalibratedStatus(status);
  if (s === "COMPLETED" || s === "PASS") return "completed";
  if (s === "PARTIAL" || s === "INSUFFICIENT_EVIDENCE" || s === "NOT_CONNECTED") return "partial";
  if (s === "FAILED" || s === "FAIL") return "failed";
  return "other";
}

/** Prefer integrity/timeline findings in the evidence column — never invent values. */
export function evidencePreview(m: EvidenceModule, max = 3): string {
  const preferred = (m.findings || []).filter((f) =>
    /cue_past_media|words_past_media|mediaDuration|lastCueEnd|sampleCoverage|frames=|durationSec=|HEURISTIC|insufficient_timeline/i.test(
      f
    )
  );
  const bits = (preferred.length ? preferred : m.evidence || []).slice(0, max);
  return bits.join(" · ") || "—";
}
