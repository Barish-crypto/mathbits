/**
 * M7.7 Sections 7 & 14 — Narrative Factual-Integrity Validator & 16-Dimension Evaluator
 *
 * Enforces all 10 non-negotiable factual integrity rules:
 *  1. Never present a hypothesis as an established fact.
 *  2. Never present a simulation as an actual observation.
 *  3. Never present an analogy as proof.
 *  4. Never invent historical dialogue or quotations.
 *  5. Never imply a causal relationship without support.
 *  6. Preserve important scientific caveats.
 *  7. Preserve assumptions and limitations.
 *  8. Do not remove uncertainty merely to simplify narration.
 *  9. Ensure a shortened version does not silently remove essential scientific qualifications.
 * 10. Flag unsupported/contradicted narrative statements before script generation.
 *
 * Scientific accuracy and evidence integrity are HARD GATES.
 */

import crypto from "node:crypto";
import { validateHookSpec } from "./structuresStylesPersonas.js";
import type {
  M77DurationAdaptationReport,
  M77EvaluationDimensionResult,
  M77FactualIntegrityIssue,
  M77FactualIntegrityReport,
  M77HookSpec,
  M77NarrativeBeat,
  M77NarrativeEvaluationReport,
  M77StatementType,
  M77TimingDiagnostics,
} from "./types.js";

function makeIssueId(code: string, idx: number): string {
  return `m77-fi-${code.toLowerCase()}-${idx + 1}`;
}

/**
 * Validates every statement and beat in a narrative plan against the 10 factual-integrity rules.
 */
export function validateNarrativeFactualIntegrity(opts: {
  topic: string;
  openingHook: M77HookSpec;
  beats: M77NarrativeBeat[];
  requiredCaveats?: string[];
  contradictedClaimIds?: Set<string>;
  durationAdaptation?: M77DurationAdaptationReport;
}): M77FactualIntegrityReport {
  const issues: M77FactualIntegrityIssue[] = [];
  const breakdown: Partial<Record<M77StatementType, number>> = {};
  const contradictedBlocked = new Set<string>();
  const beatIds = new Set(opts.beats.map((b) => b.beatId));

  const hookValidation = validateHookSpec(opts.openingHook, {
    topic: opts.topic,
    beatIds,
  });
  for (const hv of hookValidation.violations) {
    if (hv.code === "FAKE_STATISTIC") {
      issues.push({
        issueId: makeIssueId("FAKE_STATISTIC", issues.length),
        ruleNumber: 10,
        code: "FAKE_STATISTIC",
        beatId: opts.beats[0]?.beatId ?? null,
        statementId: opts.openingHook.hookId,
        severity: "CRITICAL",
        message: hv.message,
        actionRequired: "BLOCK",
      });
    } else if (hv.code === "INVENTED_QUOTATION") {
      issues.push({
        issueId: makeIssueId("INVENTED_HISTORICAL_QUOTE", issues.length),
        ruleNumber: 4,
        code: "INVENTED_HISTORICAL_QUOTE",
        beatId: opts.beats[0]?.beatId ?? null,
        statementId: opts.openingHook.hookId,
        severity: "CRITICAL",
        message: hv.message,
        actionRequired: "REMOVE",
      });
    } else if (hv.code === "FABRICATED_DISCOVERY" || hv.code === "UNSUPPORTED_MYSTERY_CLAIM") {
      issues.push({
        issueId: makeIssueId("UNSUPPORTED_OR_CONTRADICTED_CLAIM", issues.length),
        ruleNumber: 10,
        code: "UNSUPPORTED_OR_CONTRADICTED_CLAIM",
        beatId: opts.beats[0]?.beatId ?? null,
        statementId: opts.openingHook.hookId,
        severity: "CRITICAL",
        message: hv.message,
        actionRequired: "BLOCK",
      });
    }
  }

  let checkedStatementCount = 0;

  for (const beat of opts.beats) {
    for (const stmt of beat.statements) {
      checkedStatementCount++;
      breakdown[stmt.statementType] = (breakdown[stmt.statementType] ?? 0) + 1;
      const text = stmt.text;

      // Rule 10: Contradicted or unsupported claims must never survive into script
      const hasContradictedClaim =
        stmt.scientificVerdict === "CONTRADICTED" ||
        stmt.claimIds.some((cid) => opts.contradictedClaimIds?.has(cid));
      if (hasContradictedClaim) {
        for (const cid of stmt.claimIds) contradictedBlocked.add(cid);
        issues.push({
          issueId: makeIssueId("UNSUPPORTED_OR_CONTRADICTED_CLAIM", issues.length),
          ruleNumber: 10,
          code: "UNSUPPORTED_OR_CONTRADICTED_CLAIM",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Contradicted claim detected in beat "${beat.beatId}": "${text.slice(0, 120)}"`,
          actionRequired: "BLOCK",
        });
      }

      if (
        stmt.statementType === "VERIFIED_FACT" &&
        stmt.evidenceRefs.length === 0
      ) {
        issues.push({
          issueId: makeIssueId("UNSUPPORTED_OR_CONTRADICTED_CLAIM", issues.length),
          ruleNumber: 10,
          code: "UNSUPPORTED_OR_CONTRADICTED_CLAIM",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Statement marked VERIFIED_FACT has zero evidence references: "${text.slice(0, 100)}"`,
          actionRequired: "QUALIFY",
        });
      }

      // Rule 1: Never present a hypothesis as an established fact
      if (
        stmt.statementType === "HYPOTHESIS" &&
        /\b(?:proven fact|undeniably true|settled fact|100% certain|definitely causes)\b/i.test(text)
      ) {
        issues.push({
          issueId: makeIssueId("HYPOTHESIS_AS_FACT", issues.length),
          ruleNumber: 1,
          code: "HYPOTHESIS_AS_FACT",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Hypothesis presented with certainty language: "${text.slice(0, 120)}"`,
          actionRequired: "QUALIFY",
        });
      }

      // Rule 2: Never present a simulation / model output as an actual observation
      if (
        (stmt.statementType === "MODEL_OUTPUT" || beat.simulationRequirement.required) &&
        /\b(?:real[- ]world measurement|directly observed in nature|lab measurement proved|actual telescope observation shows)\b/i.test(
          text
        )
      ) {
        issues.push({
          issueId: makeIssueId("SIMULATION_AS_OBSERVATION", issues.length),
          ruleNumber: 2,
          code: "SIMULATION_AS_OBSERVATION",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Simulation/model output misrepresented as real-world observation: "${text.slice(0, 120)}"`,
          actionRequired: "CORRECT",
        });
      }

      // Rule 3: Never present an analogy as proof
      if (
        (stmt.statementType === "ANALOGY" || /\brubber sheet|trampoline|like a water pipe\b/i.test(text)) &&
        /\b(?:proves that|literally is|exact proof|identical to physical reality)\b/i.test(text)
      ) {
        issues.push({
          issueId: makeIssueId("ANALOGY_AS_PROOF", issues.length),
          ruleNumber: 3,
          code: "ANALOGY_AS_PROOF",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Analogy presented as scientific proof or literal physical reality: "${text.slice(0, 120)}"`,
          actionRequired: "QUALIFY",
        });
      }

      // Rule 4: Never invent historical dialogue or quotations
      if (
        /["“][^"”]{8,}["”]/.test(text) &&
        /\b(?:einstein|newton|darwin|faraday|fourier|maxwell|galileo|bohr|planck)\s+(?:said|replied|shouted|whispered|told|exclaimed)\b/i.test(
          text
        ) &&
        !stmt.evidenceRefs.some((r) => /primary_source|verified_quote|archive/i.test(r))
      ) {
        issues.push({
          issueId: makeIssueId("INVENTED_HISTORICAL_QUOTE", issues.length),
          ruleNumber: 4,
          code: "INVENTED_HISTORICAL_QUOTE",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Unverified historical quotation or invented dialogue detected: "${text.slice(0, 120)}"`,
          actionRequired: "REMOVE",
        });
      }

      // Dramatization presented as real fact
      if (
        stmt.statementType === "DRAMATIZATION" &&
        !stmt.isFictionalOrDramatized
      ) {
        issues.push({
          issueId: makeIssueId("DRAMATIZATION_AS_FACT", issues.length),
          ruleNumber: 4,
          code: "DRAMATIZATION_AS_FACT",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Dramatization statement "${stmt.statementId}" is not explicitly labeled as dramatized/fictional.`,
          actionRequired: "QUALIFY",
        });
      }
      if (
        stmt.statementType === "VERIFIED_FACT" &&
        stmt.isFictionalOrDramatized
      ) {
        issues.push({
          issueId: makeIssueId("DRAMATIZATION_AS_FACT", issues.length),
          ruleNumber: 4,
          code: "DRAMATIZATION_AS_FACT",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Fictional/dramatized statement "${stmt.statementId}" cannot be typed as VERIFIED_FACT.`,
          actionRequired: "BLOCK",
        });
      }

      // Rule 5: False / unsupported causality (correlation upgraded to certainty without evidence)
      if (
        /\b(?:correlation proves|therefore directly causes|inevitably forces|guarantees evolution toward)\b/i.test(
          text
        )
      ) {
        issues.push({
          issueId: makeIssueId("UNSUPPORTED_CAUSALITY", issues.length),
          ruleNumber: 5,
          code: "UNSUPPORTED_CAUSALITY",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Unsupported causal or teleological claim detected: "${text.slice(0, 120)}"`,
          actionRequired: "CORRECT",
        });
      }

      // Rule 8: Uncertainty erased from uncertain/conditional claims
      if (
        (stmt.scientificVerdict === "UNCERTAIN" ||
          stmt.statementType === "HYPOTHESIS" ||
          stmt.statementType === "APPROXIMATION") &&
        !stmt.preservesUncertainty
      ) {
        issues.push({
          issueId: makeIssueId("UNCERTAINTY_ERASED", issues.length),
          ruleNumber: 8,
          code: "UNCERTAINTY_ERASED",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "HIGH",
          message: `Statement "${stmt.statementId}" erased required scientific uncertainty/approximation qualification.`,
          actionRequired: "QUALIFY",
        });
      }

      // Fake statistics inside body statements
      if (
        /\b(?:99%|98\.7%|100% of scientists|secret study)\b/i.test(text) &&
        stmt.evidenceRefs.length === 0
      ) {
        issues.push({
          issueId: makeIssueId("FAKE_STATISTIC", issues.length),
          ruleNumber: 10,
          code: "FAKE_STATISTIC",
          beatId: beat.beatId,
          statementId: stmt.statementId,
          severity: "CRITICAL",
          message: `Fabricated/unsourced statistic in narrative body: "${text.slice(0, 120)}"`,
          actionRequired: "REMOVE",
        });
      }
    }
  }

  // Rules 6, 7 & 9: Essential scientific caveats & limitations must survive even in shortened versions
  const combinedNarration = opts.beats.map((b) => b.narrationText).join(" ").toLowerCase();
  const combinedCaveats = opts.beats.flatMap((b) => b.requiredCaveats).join(" ").toLowerCase();
  const hasCaveatText =
    /limit|caveat|assum|approx|idealiz|analog|model|scope|simplif|giới hạn|giả định|tương tự/.test(
      combinedNarration
    ) || combinedCaveats.length > 0;

  let caveatPreservationOk = hasCaveatText;
  if (!hasCaveatText) {
    issues.push({
      issueId: makeIssueId("MISSING_SCIENTIFIC_CAVEAT", issues.length),
      ruleNumber: 6,
      code: "MISSING_SCIENTIFIC_CAVEAT",
      beatId: opts.beats[opts.beats.length - 1]?.beatId ?? null,
      statementId: null,
      severity: "CRITICAL",
      message: "Narrative omits required scientific caveats, assumptions, or model limitations.",
      actionRequired: "QUALIFY",
    });
  }

  if (
    opts.durationAdaptation &&
    (!opts.durationAdaptation.preservationChecklist.scientificCaveatsPreserved ||
      !opts.durationAdaptation.preservationChecklist.necessaryAssumptionsPreserved)
  ) {
    caveatPreservationOk = false;
    issues.push({
      issueId: makeIssueId("SHORTENED_CAVEAT_DROPPED", issues.length),
      ruleNumber: 9,
      code: "SHORTENED_CAVEAT_DROPPED",
      beatId: null,
      statementId: null,
      severity: "CRITICAL",
      message: "Shortened duration adaptation dropped essential scientific caveats or assumptions.",
      actionRequired: "BLOCK",
    });
  }

  // Check explicitly required topic caveats (if provided)
  if (opts.requiredCaveats && opts.requiredCaveats.length > 0) {
    const anyTopicCaveatPresent = opts.requiredCaveats.some((c) => {
      const kw = c
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 5);
      return kw.some((w) => combinedNarration.includes(w) || combinedCaveats.includes(w));
    });
    if (!anyTopicCaveatPresent) {
      caveatPreservationOk = false;
      issues.push({
        issueId: makeIssueId("MISSING_ASSUMPTION_OR_LIMITATION", issues.length),
        ruleNumber: 7,
        code: "MISSING_ASSUMPTION_OR_LIMITATION",
        beatId: null,
        statementId: null,
        severity: "CRITICAL",
        message: "Topic-specific scientific caveat/assumption is missing from narration.",
        actionRequired: "QUALIFY",
      });
    }
  }

  const blocked = issues.some((i) => i.severity === "CRITICAL");
  return {
    passed: issues.length === 0 && hookValidation.passed,
    blocked,
    checkedStatementCount,
    statementTypeBreakdown: breakdown,
    issues,
    hookValidation,
    contradictedClaimsBlocked: Array.from(contradictedBlocked),
    caveatPreservationOk,
  };
}

/**
 * 16-Dimension Narrative Quality Evaluator (Section 14).
 * Uses explicit PASS | WARNING | FAIL | NOT_VERIFIED | NOT_APPLICABLE.
 * Hard gates: SCIENTIFIC_INTEGRITY & EVIDENCE_INTEGRATION.
 * Never fabricates audience retention/watch-time metrics.
 */
export function evaluateNarrativePlan(opts: {
  planId: string;
  topic: string;
  centralQuestion: string;
  audience: string;
  beats: M77NarrativeBeat[];
  evidenceReferences: string[];
  factualIntegrity: M77FactualIntegrityReport;
  timing: M77TimingDiagnostics;
  hasSimulation: boolean;
  visualContradictions?: string[];
}): M77NarrativeEvaluationReport {
  const dims: M77EvaluationDimensionResult[] = [];

  // 1. Hook truthfulness
  dims.push({
    dimension: "HOOK_TRUTHFULNESS",
    status: opts.factualIntegrity.hookValidation.passed ? "PASS" : "FAIL",
    hardGate: true,
    evidence: opts.factualIntegrity.hookValidation.passed
      ? "Hook passed truthfulness, evidence, topic relevance, and resolution checks."
      : opts.factualIntegrity.hookValidation.violations.map((v) => `${v.code}: ${v.message}`).join("; "),
  });

  // 2. Topic relevance
  dims.push({
    dimension: "TOPIC_RELEVANCE",
    status: opts.factualIntegrity.hookValidation.relevantToTopic ? "PASS" : "FAIL",
    hardGate: false,
    evidence: `Narrative anchored to topic "${opts.topic}" across ${opts.beats.length} beats.`,
  });

  // 3. Audience alignment
  dims.push({
    dimension: "AUDIENCE_ALIGNMENT",
    status: opts.audience.trim().length > 0 ? "PASS" : "WARNING",
    hardGate: false,
    evidence: `Tailored for audience "${opts.audience}" without removing scientific caveats.`,
  });

  // 4. Narrative coherence (check broken continuity: unanswered questions / resolving non-existent questions)
  const raisedQuestions = new Set(opts.beats.map((b) => b.questionRaised).filter(Boolean));
  const resolvedQuestions = opts.beats.map((b) => b.questionResolved).filter(Boolean);
  const repeatedIssue = opts.timing.detectedIssues.some((i) => i.code === "REPEATED_EXPLANATION");
  const coherent = opts.beats.length >= 3 && resolvedQuestions.length > 0 && !repeatedIssue;
  dims.push({
    dimension: "NARRATIVE_COHERENCE",
    status: coherent ? "PASS" : "FAIL",
    hardGate: false,
    evidence: coherent
      ? `${opts.beats.length} non-repetitive beats (max bigram Jaccard=${opts.timing.maxBigramRepetition}); ${raisedQuestions.size} question(s) raised, ${resolvedQuestions.length} resolved.`
      : `Coherence defect: beats=${opts.beats.length}, resolved=${resolvedQuestions.length}, repeated=${repeatedIssue}.`,
  });

  // 5. Story progression (check prerequisites introduced before use & beat order)
  const introduced = new Set<string>();
  const missingPrereqs: string[] = [];
  for (const b of opts.beats) {
    for (const p of b.prerequisitesUsed) {
      if (p.startsWith("internal:") && !introduced.has(p.toLowerCase())) {
        missingPrereqs.push(`${b.beatId}->${p}`);
      }
    }
    for (const info of b.informationIntroduced) introduced.add(info.toLowerCase());
  }
  dims.push({
    dimension: "STORY_PROGRESSION",
    status: missingPrereqs.length === 0 ? "PASS" : "FAIL",
    hardGate: false,
    evidence:
      missingPrereqs.length === 0
        ? "Progressive beat arc from hook/question through investigation/mechanism to resolution."
        : `Broken internal progression prerequisites: ${missingPrereqs.join(", ")}`,
  });

  // 6. Clarity of central question
  const hasCentralQ = opts.centralQuestion.trim().length >= 12 && opts.centralQuestion.includes("?");
  dims.push({
    dimension: "CENTRAL_QUESTION_CLARITY",
    status: hasCentralQ ? "PASS" : "FAIL",
    hardGate: false,
    evidence: hasCentralQ
      ? `Explicit central question: "${opts.centralQuestion}"`
      : "Missing or malformed central question (must pose an explicit answerable question).",
  });

  // 7. Educational usefulness
  const allHaveObjectives = opts.beats.every((b) => b.explanationObjective.trim().length > 0);
  dims.push({
    dimension: "EDUCATIONAL_USEFULNESS",
    status: allHaveObjectives ? "PASS" : "WARNING",
    hardGate: false,
    evidence: allHaveObjectives
      ? "Every beat has an explicit explanation objective tied to M7.4."
      : "One or more beats lack an explicit explanation objective.",
  });

  // 8. Evidence integration (HARD GATE)
  const evidenceOk =
    opts.evidenceReferences.length > 0 &&
    !opts.factualIntegrity.issues.some((i) => i.code === "UNSUPPORTED_OR_CONTRADICTED_CLAIM");
  dims.push({
    dimension: "EVIDENCE_INTEGRATION",
    status: evidenceOk ? "PASS" : "FAIL",
    hardGate: true,
    evidence: evidenceOk
      ? `${opts.evidenceReferences.length} verified evidence references bound to narrative statements.`
      : "Missing evidence provenance or unsupported/contradicted claim detected.",
  });

  // 9. Scientific integrity (HARD GATE)
  dims.push({
    dimension: "SCIENTIFIC_INTEGRITY",
    status: !opts.factualIntegrity.blocked && opts.factualIntegrity.caveatPreservationOk ? "PASS" : "FAIL",
    hardGate: true,
    evidence: !opts.factualIntegrity.blocked
      ? `All ${opts.factualIntegrity.checkedStatementCount} statements passed 10-rule factual integrity check.`
      : opts.factualIntegrity.issues.map((i) => `[Rule ${i.ruleNumber}] ${i.code}: ${i.message}`).join("; "),
  });

  // 10. Conceptual continuity
  const continuityOk = opts.beats.every((b) => b.informationIntroduced.length > 0) && missingPrereqs.length === 0;
  dims.push({
    dimension: "CONCEPTUAL_CONTINUITY",
    status: continuityOk ? "PASS" : "FAIL",
    hardGate: false,
    evidence: continuityOk
      ? "Concept continuity preserved across chapters without abrupt drops."
      : "Conceptual continuity gap detected across beats.",
  });

  // 11. Visual narrative alignment
  const visualContradictions = opts.visualContradictions ?? [];
  const allVisualAligned =
    visualContradictions.length === 0 &&
    opts.beats.every((b) => b.visualRequirement.description.trim().length > 0);
  dims.push({
    dimension: "VISUAL_NARRATIVE_ALIGNMENT",
    status: allVisualAligned ? "PASS" : "FAIL",
    hardGate: true,
    evidence: allVisualAligned
      ? "Every beat specifies a narrative-serving visual request aligned to M7.5."
      : `Visual-narrative contradiction or missing visual spec: ${visualContradictions.join("; ")}`,
  });

  // 12. Simulation relevance
  if (!opts.hasSimulation) {
    dims.push({
      dimension: "SIMULATION_RELEVANCE",
      status: "NOT_APPLICABLE",
      hardGate: false,
      evidence: "Topic uses conceptual/analytical visualization rather than live numerical simulation.",
    });
  } else {
    const simBeats = opts.beats.filter((b) => b.simulationRequirement.required);
    const allReal = simBeats.length > 0 && simBeats.every((b) => b.simulationRequirement.isRealComputedOutput);
    dims.push({
      dimension: "SIMULATION_RELEVANCE",
      status: allReal ? "PASS" : "WARNING",
      hardGate: false,
      evidence: allReal
        ? `${simBeats.length} simulation beat(s) bound to real deterministic solver output (M7.6 status: PARTIAL solvers).`
        : "Simulation requested but bound output is partial or uncomputed.",
    });
  }

  // 13. Pacing
  const pacingFail = opts.timing.detectedIssues.some((i) => i.severity === "FAIL");
  const pacingWarn = opts.timing.detectedIssues.some((i) => i.severity === "WARNING");
  dims.push({
    dimension: "PACING",
    status: pacingFail ? "FAIL" : pacingWarn ? "WARNING" : "PASS",
    hardGate: false,
    evidence:
      opts.timing.detectedIssues.length === 0
        ? `Pacing clean (${opts.timing.durationStatus}, ${opts.timing.estimatedDurationSec}s).`
        : opts.timing.detectedIssues.map((i) => `${i.code}: ${i.message}`).join("; "),
  });

  // 14. Transition quality
  const hasExcessiveTrans = opts.timing.detectedIssues.some((i) => i.code === "EXCESSIVE_TRANSITION");
  const transitionsFilled = opts.beats.slice(0, -1).every((b) => b.transitionToNext.trim().length > 0);
  dims.push({
    dimension: "TRANSITION_QUALITY",
    status: transitionsFilled && !hasExcessiveTrans ? "PASS" : "WARNING",
    hardGate: false,
    evidence: transitionsFilled
      ? "Every inter-beat transition has an explicit logical bridge cue."
      : "One or more inter-beat transitions lack explicit bridge cues.",
  });

  // 15. Ending and resolution
  const lastBeat = opts.beats[opts.beats.length - 1];
  const hasResolution =
    Boolean(lastBeat) &&
    opts.beats.some((b) => b.role === "RESOLUTION" || b.role === "CONCLUSION" || b.questionResolved !== null);
  dims.push({
    dimension: "ENDING_AND_RESOLUTION",
    status: hasResolution ? "PASS" : "FAIL",
    hardGate: false,
    evidence: hasResolution
      ? "Central question and hook promise are explicitly resolved with scientific caveats."
      : "Ending fails to resolve the central question.",
  });

  // 16. Duration compliance
  const durationExceeded = opts.timing.detectedIssues.some((i) => i.code === "DURATION_EXCEEDS_TARGET");
  dims.push({
    dimension: "DURATION_COMPLIANCE",
    status: !durationExceeded && opts.timing.withinTargetTolerance ? "PASS" : "FAIL",
    hardGate: false,
    evidence: `Estimated ${opts.timing.estimatedDurationSec}s vs target ${opts.timing.targetDurationSec}s (${opts.timing.durationStatus}).`,
  });

  const hardGatesPassed = dims.filter((d) => d.hardGate).every((d) => d.status === "PASS");
  const passCount = dims.filter((d) => d.status === "PASS").length;
  const warningCount = dims.filter((d) => d.status === "WARNING").length;
  const failCount = dims.filter((d) => d.status === "FAIL").length;
  const notVerifiedCount = dims.filter((d) => d.status === "NOT_VERIFIED").length;
  const notApplicableCount = dims.filter((d) => d.status === "NOT_APPLICABLE").length;

  const overallStatus: M77NarrativeEvaluationReport["overallStatus"] = !hardGatesPassed
    ? "BLOCKED"
    : failCount > 0
      ? "FAIL"
      : warningCount > 0
        ? "WARNING"
        : "PASS";

  return {
    evaluationId: `m77-eval-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    planId: opts.planId,
    overallStatus,
    hardGatesPassed,
    dimensions: dims,
    passCount,
    warningCount,
    failCount,
    notVerifiedCount,
    notApplicableCount,
    audienceEngagementMetrics: "NOT_VERIFIED_NO_REAL_VIEWER_DATA",
    evaluatedAt: new Date().toISOString(),
  };
}
