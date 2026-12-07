/**
 * NarrativeQualityInspector — script/content gates; no invented narrative grade.
 */
import { PRODUCTION_QA_AGENT_MAP } from "./rubrics.js";
import { evidence, meanConfidence, newId, statusFromFindings } from "./helpers.js";
import type { InspectorReport, ProductionQaRunInput, QualityFinding } from "./types.js";

export async function runNarrativeQualityInspector(
  input: ProductionQaRunInput
): Promise<InspectorReport> {
  const t0 = Date.now();
  const owningAgent = PRODUCTION_QA_AGENT_MAP.narrative_quality;
  const findings: QualityFinding[] = [];
  const limitations = [
    "Narrative polish is editorial — not a measured lab metric",
    "Fact verification remains M15 factCalibrated (may be INSUFFICIENT_EVIDENCE without sources)",
  ];

  const script = (input.script || "").trim();
  if (!script && !(input.contentFailReasons && input.contentFailReasons.length)) {
    if (input.virtualStudio) {
      return {
        inspectorId: "narrative_quality",
        status: "SKIPPED",
        score: null,
        confidence: 0.7,
        findings: [
          {
            id: newId("f"),
            inspectorId: "narrative_quality",
            code: "narrative_skipped_vp",
            severity: "info",
            status: "SKIPPED",
            message: "No script on VP path — narrative inspect skipped",
            evidence: [
              evidence({ kind: "unavailable", summary: "script empty", confidence: 0 }),
            ],
            confidence: 0.7,
          },
        ],
        evidence: [],
        limitations,
        warnings: [],
        durationMs: Date.now() - t0,
        owningAgent,
      };
    }
    return {
      inspectorId: "narrative_quality",
      status: "INSUFFICIENT_EVIDENCE",
      score: null,
      confidence: 0,
      findings: [
        {
          id: newId("f"),
          inspectorId: "narrative_quality",
          code: "no_script",
          severity: "info",
          status: "INSUFFICIENT_EVIDENCE",
          message: "No script/content artifacts for narrative QA",
          evidence: [
            evidence({ kind: "unavailable", summary: "script/content missing", confidence: 0 }),
          ],
          confidence: 0,
        },
      ],
      evidence: [],
      limitations,
      warnings: [],
      durationMs: Date.now() - t0,
      owningAgent,
    };
  }

  if (script) {
    const words = script.split(/\s+/).filter(Boolean).length;
    findings.push({
      id: newId("f"),
      inspectorId: "narrative_quality",
      code: "script_present",
      severity: "info",
      status: "PASSED",
      message: `Script length ~${words} words`,
      evidence: [
        evidence({
          kind: "measured",
          summary: "script word count",
          metric: "wordCount",
          value: words,
          confidence: 0.95,
        }),
      ],
      confidence: 0.9,
    });
    if (words < 12) {
      findings.push({
        id: newId("f"),
        inspectorId: "narrative_quality",
        code: "script_too_short",
        severity: "warning",
        status: "PASSED_WITH_WARNINGS",
        message: "Script unusually short for a narrated reel",
        evidence: [
          evidence({
            kind: "heuristic",
            summary: "wordCount threshold",
            metric: "wordCount",
            value: words,
            confidence: 0.5,
          }),
        ],
        confidence: 0.5,
        correctionMode: "RECOMMEND",
      });
    }
  }

  if (input.contentPassed === false || (input.contentFailReasons && input.contentFailReasons.length)) {
    findings.push({
      id: newId("f"),
      inspectorId: "narrative_quality",
      code: "content_gates_failed",
      severity: "failure",
      status: "FAILED",
      message: `Content gates failed: ${(input.contentFailReasons || []).join(", ") || "contentPassed=false"}`,
      evidence: [
        evidence({
          kind: "measured",
          summary: "pipeline contentFailReasons",
          metric: "contentPassed",
          value: false,
          confidence: 0.9,
        }),
      ],
      confidence: 0.9,
      correctionMode: "REQUIRES_APPROVAL",
      suggestedAction: "Revise hook/stats via ScriptwriterAgent — do not auto-regen from low confidence",
    });
  }

  const status = statusFromFindings(findings);
  const score = status === "FAILED" ? 30 : status === "PASSED_WITH_WARNINGS" ? 58 : 78;

  return {
    inspectorId: "narrative_quality",
    status,
    score,
    confidence: meanConfidence(findings.map((f) => f.confidence)),
    findings,
    evidence: findings.flatMap((f) => f.evidence),
    limitations,
    warnings: [],
    durationMs: Date.now() - t0,
    owningAgent,
  };
}
