import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CUE_MEDIA_MATCH_TOLERANCE_SEC,
  confidenceRows,
  evidencePreview,
  extractDurationSubtitleIntegrity,
  extractTimelineCoverage,
  formatConfidence,
  formatOptionalMetric,
  lifecycleHonesty,
  moduleStatusTone,
  normalizeCalibratedStatus,
  type AnalysisEvidenceJob,
} from "./analysisEvidence.js";

/** Fixture shaped like VP-60 90s analysis (job completed + quality PARTIAL). */
function vp60LikeJob(): AnalysisEvidenceJob {
  return {
    status: "completed",
    qualityStatus: "PARTIAL",
    mp4: {
      durationSec: 90.033333,
      frameSamplePaths: ["a", "b", "c", "d", "e", "f", "g", "h"],
      frameFindings: [
        { timestamp: 0, visualFinding: "ok", severity: "info" },
        { timestamp: 12.8, visualFinding: "ok", severity: "info" },
        { timestamp: 25.7, visualFinding: "ok", severity: "info" },
        { timestamp: 38.5, visualFinding: "ok", severity: "info" },
        { timestamp: 51.4, visualFinding: "ok", severity: "info" },
        { timestamp: 64.3, visualFinding: "ok", severity: "info" },
        { timestamp: 77.1, visualFinding: "ok", severity: "info" },
        { timestamp: 90, visualFinding: "ok", severity: "info" },
      ],
      gatePassed: true,
    },
    modules: [
      {
        module: "fact",
        status: "insufficient_evidence",
        calibratedStatus: "INSUFFICIENT_EVIDENCE",
        kind: "FACT",
        score: null,
        provenance: { confidence: 0.55 },
        findings: ["claims=11", "verified=0"],
        evidence: ["claims=11"],
      },
      {
        module: "subtitle",
        status: "partial",
        calibratedStatus: "PARTIAL",
        kind: "TECHNICAL",
        score: 72,
        findings: [
          "cues=48",
          "mediaDurationSec=90.033333",
          "lastCueEnd=90",
          "t=94.128:words_past_media_duration",
          "t=90:subtitle_audio_end_mismatch",
        ],
        evidence: [
          "mediaDurationSec=90.033333",
          "lastCueEnd=90",
          "t=94.128:words_past_media_duration",
        ],
        warnings: ["words_past_media_duration@94.128", "subtitle_audio_end_mismatch@90"],
        breakdown: [
          {
            id: "timing",
            score: 55,
            reason: "mediaDur=90.033333 voiceEnd=94.128 pastMedia=0 maxOverrun=0.000",
            evidence: ["mediaDurationSec=90.033333", "voiceEnd=94.128", "lastCueEnd=90"],
            confidence: 0.9,
          },
        ],
        provenance: { confidence: 0.79 },
        data: {
          mediaDurationSec: 90.033333,
          lastCueEnd: 90,
          maxOverrunSec: 0,
        },
      },
      {
        module: "mp4",
        status: "partial",
        calibratedStatus: "PARTIAL",
        kind: "TECHNICAL",
        score: 88,
        findings: ["frames=8", "durationSec=90.033333", "sampleCoverage=ok"],
        evidence: ["sample"],
        warnings: [],
        breakdown: [
          {
            id: "sample_coverage",
            score: 100,
            reason: "samples=8 stamps=0,12.8,25.7,38.5,51.4,64.3,77.1,90",
            evidence: ["t=0", "t=12.8", "t=25.7", "t=38.5", "t=51.4", "t=64.3", "t=77.1", "t=90"],
            confidence: 0.9,
          },
        ],
        provenance: { confidence: 0.75 },
      },
    ],
  };
}

describe("analysisEvidence — lifecycle honesty", () => {
  it("separates job COMPLETED from quality PARTIAL", () => {
    const h = lifecycleHonesty(vp60LikeJob());
    assert.equal(h.jobStatus, "completed");
    assert.equal(h.qualityStatus, "PARTIAL");
    assert.equal(h.jobCompletedMeansQualityPass, false);
    assert.equal(h.qualityTone, "partial");
    assert.match(h.note, /PARTIAL/);
  });

  it("normalizeCalibratedStatus uppercases", () => {
    assert.equal(normalizeCalibratedStatus("partial"), "PARTIAL");
    assert.equal(normalizeCalibratedStatus("COMPLETED"), "COMPLETED");
  });
});

describe("analysisEvidence — duration/subtitle integrity", () => {
  it("flags words_past_media as WARN without inventing cue_past", () => {
    const d = extractDurationSubtitleIntegrity(vp60LikeJob());
    assert.equal(d.mediaDurationSec, 90.033333);
    assert.equal(d.lastCueEnd, 90);
    assert.equal(d.voiceEndSec, 94.128);
    assert.equal(d.maxOverrunSec, 0);
    assert.equal(d.cuePastMedia, false);
    assert.equal(d.wordsPastMedia, true);
    assert.equal(d.subtitleAudioEndMismatch, true);
    assert.equal(d.integrityLabel, "WARN");
    assert.equal(d.sourceModuleStatus, "PARTIAL");
    assert.ok(d.details.includes("words_past_media_duration"));
  });

  it("FAIL when cue_past_media_duration present", () => {
    const job = vp60LikeJob();
    const sub = job.modules!.find((m) => m.module === "subtitle")!;
    sub.findings = [...(sub.findings || []), "t=33.774:cue_past_media_duration"];
    const d = extractDurationSubtitleIntegrity(job);
    assert.equal(d.cuePastMedia, true);
    assert.equal(d.integrityLabel, "FAIL");
  });

  it("exports cue/media tolerance aligned with server ±1s+epsilon", () => {
    assert.equal(CUE_MEDIA_MATCH_TOLERANCE_SEC, 1.05);
  });

  it("OK when cue end ≈ media and no past-media issues", () => {
    const job: AnalysisEvidenceJob = {
      status: "completed",
      qualityStatus: "PASS",
      modules: [
        {
          module: "subtitle",
          status: "completed",
          calibratedStatus: "COMPLETED",
          findings: ["mediaDurationSec=30", "lastCueEnd=29.8"],
          evidence: ["mediaDurationSec=30", "lastCueEnd=29.8"],
          data: { mediaDurationSec: 30, lastCueEnd: 29.8, maxOverrunSec: 0 },
        },
      ],
    };
    const d = extractDurationSubtitleIntegrity(job);
    assert.equal(d.integrityLabel, "OK");
    assert.equal(d.cuePastMedia, false);
    assert.equal(d.wordsPastMedia, false);
  });
});

describe("analysisEvidence — timeline coverage", () => {
  it("reports OK coverage from sample_coverage breakdown", () => {
    const c = extractTimelineCoverage(vp60LikeJob());
    assert.equal(c.sampleCount, 8);
    assert.equal(c.coverageLabel, "ok");
    assert.equal(c.insufficientCoverage, false);
    assert.ok(c.stamps.length >= 4);
    assert.match(c.headline, /OK/);
  });

  it("marks low coverage when samples < 4", () => {
    const job: AnalysisEvidenceJob = {
      status: "completed",
      qualityStatus: "PARTIAL",
      modules: [
        {
          module: "mp4",
          status: "partial",
          calibratedStatus: "PARTIAL",
          findings: ["frames=2", "sampleCoverage=low"],
          warnings: ["insufficient_timeline_coverage"],
          breakdown: [
            {
              id: "sample_coverage",
              score: 40,
              reason: "samples=2 stamps=0,10",
              evidence: ["t=0", "t=10"],
              confidence: 0.9,
            },
          ],
        },
      ],
    };
    const c = extractTimelineCoverage(job);
    assert.equal(c.sampleCount, 2);
    assert.equal(c.coverageLabel, "low");
    assert.equal(c.insufficientCoverage, true);
  });

  it("skips non-finite frame timestamps in stamp list", () => {
    const job: AnalysisEvidenceJob = {
      status: "completed",
      qualityStatus: "PARTIAL",
      modules: [{ module: "mp4", status: "partial", calibratedStatus: "PARTIAL", findings: ["frames=1"] }],
      mp4: {
        frameFindings: [
          { timestamp: Number.NaN, visualFinding: "x", severity: "info" },
          { timestamp: 1.5, visualFinding: "ok", severity: "info" },
        ],
      },
    };
    const c = extractTimelineCoverage(job);
    assert.deepEqual(c.stamps, [1.5]);
    assert.match(c.details.join(" "), /stamps=1\.50/);
  });
});

describe("analysisEvidence — confidence + previews (no fake charts)", () => {
  it("lists per-module confidence as numbers only", () => {
    const rows = confidenceRows(vp60LikeJob());
    assert.ok(rows.some((r) => r.module === "subtitle" && r.confidence === 0.79));
    assert.equal(formatConfidence(0.79), "79%");
    assert.equal(formatConfidence(79), "79%");
    assert.equal(formatConfidence(1), "100%");
    assert.equal(formatConfidence(null), "—");
    assert.equal(formatConfidence(Number.NaN), "—");
    assert.equal(formatOptionalMetric(12.5), "12.5");
    assert.equal(formatOptionalMetric(Number.NaN), "—");
    assert.equal(formatOptionalMetric(undefined), "—");
  });

  it("confidenceRows drops non-finite module scores", () => {
    const rows = confidenceRows({
      status: "completed",
      qualityStatus: "PARTIAL",
      modules: [
        {
          module: "mp4",
          status: "partial",
          calibratedStatus: "PARTIAL",
          score: Number.NaN,
          provenance: { confidence: 0.5 },
        },
      ],
    });
    assert.equal(rows[0]!.score, null);
    assert.equal(rows[0]!.confidence, 0.5);
  });

  it("evidencePreview prefers integrity findings", () => {
    const sub = vp60LikeJob().modules!.find((m) => m.module === "subtitle")!;
    const preview = evidencePreview(sub, 2);
    assert.match(preview, /mediaDuration|words_past_media|lastCueEnd/);
  });

  it("moduleStatusTone maps PARTIAL vs COMPLETED", () => {
    assert.equal(moduleStatusTone("PARTIAL"), "partial");
    assert.equal(moduleStatusTone("COMPLETED"), "completed");
    assert.equal(moduleStatusTone("FAILED"), "failed");
  });

  it("duration findings reject non-finite Number() overflow", () => {
    const job: AnalysisEvidenceJob = {
      status: "completed",
      qualityStatus: "PARTIAL",
      modules: [
        {
          module: "subtitle",
          status: "partial",
          calibratedStatus: "PARTIAL",
          findings: [`mediaDurationSec=${"9".repeat(400)}`, "lastCueEnd=1"],
          evidence: [`mediaDurationSec=${"9".repeat(400)}`],
        },
      ],
    };
    const d = extractDurationSubtitleIntegrity(job);
    assert.equal(d.mediaDurationSec, null);
    assert.equal(d.lastCueEnd, 1);
  });

  it("empty modules → UNKNOWN integrity without inventing metrics", () => {
    const job: AnalysisEvidenceJob = { status: "completed", qualityStatus: "NOT_CONNECTED", modules: [] };
    const d = extractDurationSubtitleIntegrity(job);
    assert.equal(d.integrityLabel, "UNKNOWN");
    assert.equal(d.mediaDurationSec, null);
    const life = lifecycleHonesty(job);
    assert.equal(life.qualityStatus, "NOT_CONNECTED");
    assert.equal(life.jobCompletedMeansQualityPass, false);
  });

  it("NOT_CONNECTED quality tone is unknown (not pass)", () => {
    const life = lifecycleHonesty({
      status: "completed",
      qualityStatus: "NOT_CONNECTED",
    });
    assert.equal(life.qualityTone, "unknown");
    assert.equal(life.jobCompletedMeansQualityPass, false);
  });
});
