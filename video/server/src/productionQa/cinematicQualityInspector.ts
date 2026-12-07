/**
 * CinematicQualityInspector — paced/shot heuristics from storyboard + duration.
 * Scores are SUBJECTIVE/HEURISTIC capped — never sold as measured cinema IQ.
 */
import { PRODUCTION_QA_AGENT_MAP, getActiveRubric } from "./rubrics.js";
import { evidence, meanConfidence, newId, statusFromFindings } from "./helpers.js";
import type { InspectorReport, ProductionQaRunInput, QualityFinding } from "./types.js";

function shotCountFromStoryboard(sb: unknown): number | null {
  if (!sb || typeof sb !== "object") return null;
  const o = sb as Record<string, unknown>;
  if (Array.isArray(o.scenes)) return o.scenes.length;
  if (Array.isArray(o.shots)) return o.shots.length;
  if (Array.isArray(o.beats)) return o.beats.length;
  return null;
}

export async function runCinematicQualityInspector(
  input: ProductionQaRunInput
): Promise<InspectorReport> {
  const t0 = Date.now();
  const owningAgent = PRODUCTION_QA_AGENT_MAP.cinematic_quality;
  const rubric = getActiveRubric();
  const findings: QualityFinding[] = [];
  const limitations = [
    "Cinematic grade is SUBJECTIVE/HEURISTIC — not a lab measurement",
    "No optical flow / camera-tracking model connected",
    `Subjective confidence capped at ${rubric.subjectiveMaxConfidence}`,
  ];

  const shots = shotCountFromStoryboard(input.storyboardJson);
  const dur = input.expectedDurationSec;

  if (shots == null && (dur == null || !(dur > 0))) {
    return {
      inspectorId: "cinematic_quality",
      status: "INSUFFICIENT_EVIDENCE",
      score: null,
      confidence: 0,
      findings: [
        {
          id: newId("f"),
          inspectorId: "cinematic_quality",
          code: "no_cinematic_artifacts",
          severity: "info",
          status: "INSUFFICIENT_EVIDENCE",
          message: "No storyboard/duration artifacts for cinematic heuristics",
          evidence: [
            evidence({
              kind: "unavailable",
              summary: "storyboardJson and expectedDurationSec missing",
              confidence: 0,
            }),
          ],
          confidence: 0,
          correctionMode: "RECOMMEND",
        },
      ],
      evidence: [],
      limitations,
      warnings: [],
      durationMs: Date.now() - t0,
      owningAgent,
    };
  }

  if (shots != null) {
    const avg =
      dur && dur > 0 ? dur / Math.max(1, shots) : null;
    findings.push({
      id: newId("f"),
      inspectorId: "cinematic_quality",
      code: "shot_density",
      severity: "info",
      status: "PASSED",
      message:
        avg != null
          ? `Heuristic shot density: ${shots} shots / ~${avg.toFixed(1)}s avg`
          : `Storyboard shot/scene count: ${shots}`,
      evidence: [
        evidence({
          kind: "heuristic",
          summary: "shot count from storyboard JSON",
          metric: "shotCount",
          value: shots,
          confidence: 0.5,
        }),
      ],
      confidence: Math.min(0.5, rubric.subjectiveMaxConfidence),
      correctionMode: "RECOMMEND",
      suggestedAction:
        avg != null && avg > 12
          ? "Consider more cut variety for short-form pacing"
          : avg != null && avg < 1.2
            ? "Very rapid cuts — verify readability"
            : "Pacing within common short-form band (heuristic)",
    });

    if (avg != null && (avg > 18 || avg < 0.8)) {
      findings.push({
        id: newId("f"),
        inspectorId: "cinematic_quality",
        code: "pacing_outlier",
        severity: "warning",
        status: "PASSED_WITH_WARNINGS",
        message: `Pacing outlier heuristic avgShot=${avg.toFixed(2)}s`,
        evidence: [
          evidence({
            kind: "heuristic",
            summary: "avg shot length vs short-form norms",
            metric: "avgShotSec",
            value: avg,
            confidence: 0.4,
          }),
        ],
        confidence: Math.min(0.4, rubric.subjectiveMaxConfidence),
        correctionMode: "RECOMMEND",
      });
    }
  }

  findings.push({
    id: newId("f"),
    inspectorId: "cinematic_quality",
    code: "cinema_iq_not_measured",
    severity: "info",
    status: "INSUFFICIENT_EVIDENCE",
    message: "No measured cinematic IQ — recommendations only",
    evidence: [
      evidence({
        kind: "subjective",
        summary: "Cinematic beauty/composition not instrumented",
        metric: "cinematicIq",
        value: null,
        confidence: Math.min(0.35, rubric.subjectiveMaxConfidence),
      }),
    ],
    confidence: Math.min(0.35, rubric.subjectiveMaxConfidence),
    correctionMode: "RECOMMEND",
    suggestedAction: "Treat cinematic notes as editorial advice only",
  });

  const status = statusFromFindings(
    findings.filter((f) => f.code !== "cinema_iq_not_measured"),
    { insufficient: false }
  );
  const finalStatus =
    status === "PASSED" && findings.some((f) => f.severity === "warning")
      ? "PASSED_WITH_WARNINGS"
      : status === "PASSED"
        ? "PASSED_WITH_WARNINGS" // always soft: subjective layer
        : status;

  return {
    inspectorId: "cinematic_quality",
    status: finalStatus,
    score: finalStatus === "PASSED_WITH_WARNINGS" ? 62 : null,
    confidence: meanConfidence(findings.map((f) => f.confidence)),
    findings,
    evidence: findings.flatMap((f) => f.evidence),
    limitations,
    warnings: ["Do not use cinematic score as a vanity productionSuccess signal"],
    durationMs: Date.now() - t0,
    owningAgent,
  };
}
