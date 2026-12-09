/**
 * M5 Phase C — Knowledge Gap Intelligence Detector.
 *
 * Inspects a research package for missing prerequisites, unsupported/unverified
 * claims, contradictory evidence, missing assumptions, missing mechanisms, and
 * unmodeled domains. Decides explicitly whether to continue production, mark
 * uncertainty, simplify, research more, or BLOCK production.
 */
import crypto from "node:crypto";
import type {
  M5GapDecisionAction,
  M5KnowledgeGap,
  M5KnowledgeGapReport,
  M5ResearchPackage,
} from "./types.js";

export function analyzeKnowledgeGaps(pkg: M5ResearchPackage): M5KnowledgeGapReport {
  const gaps: M5KnowledgeGap[] = [];
  let seq = 1;
  const nextId = () => `gap-${seq++}`;

  // 1. Unsupported domain / unmapped concept → CRITICAL BLOCKER
  if (!pkg.plan.domainId || !pkg.plan.conceptId) {
    gaps.push({
      gapId: nextId(),
      category: "unsupported_domain",
      description: `Topic "${pkg.plan.topic}" has no verified domain plugin or computational model.`,
      severity: "critical",
      relatedConcept: pkg.plan.topic,
      evidence: "detectDomain() returned null or UNSUPPORTED plugin",
      suggestedAction: "Register a verified M4.2 DomainPlugin + consulted primary sources before video production.",
      blocksProduction: true,
    });
  }

  // 2. Zero consulted sources → CRITICAL BLOCKER
  const consultedSources = pkg.sources.filter((s) => s.consulted);
  if (consultedSources.length === 0) {
    gaps.push({
      gapId: nextId(),
      category: "unsupported_claim",
      description: "Zero consulted sources present in research package.",
      severity: "critical",
      relatedConcept: pkg.plan.topic,
      evidence: `sources.length=${pkg.sources.length}, consulted=0`,
      suggestedAction: "Collect and consult authoritative sources; never turn missing evidence into VERIFIED.",
      blocksProduction: true,
    });
  }

  // 3. Contradictory claims → CRITICAL BLOCKER
  for (const con of pkg.contradictions) {
    gaps.push({
      gapId: nextId(),
      category: "contradictory_evidence",
      description: `Unresolved contradiction between ${con.claimA} and ${con.claimB}: ${con.reason}`,
      severity: "critical",
      relatedConcept: pkg.plan.conceptId ?? pkg.plan.topic,
      evidence: `${con.claimA} vs ${con.claimB}`,
      suggestedAction: "Resolve scientific contradiction via Scientific Verification Agent before narration.",
      blocksProduction: true,
    });
  }

  // 4. Inspect individual claims for UNVERIFIED / CONTRADICTED / missing limitations
  const verifiedOrPartial = pkg.claims.filter(
    (c) => c.verificationStatus === "VERIFIED" || c.verificationStatus === "PARTIALLY_VERIFIED"
  );
  for (const c of pkg.claims) {
    if (c.verificationStatus === "CONTRADICTED") {
      gaps.push({
        gapId: nextId(),
        category: "contradictory_evidence",
        description: `Claim ${c.claimId} is CONTRADICTED: "${c.claimText}"`,
        severity: "critical",
        relatedConcept: c.relatedConcepts[0] ?? pkg.plan.topic,
        evidence: `verificationStatus=CONTRADICTED`,
        suggestedAction: "Exclude contradicted claim and revalidate domain model.",
        blocksProduction: true,
      });
    } else if (c.verificationStatus === "UNVERIFIED") {
      gaps.push({
        gapId: nextId(),
        category: "unsupported_claim",
        description: `Claim ${c.claimId} is UNVERIFIED and lacks consulted evidence.`,
        severity: verifiedOrPartial.length === 0 ? "critical" : "high",
        relatedConcept: c.relatedConcepts[0] ?? pkg.plan.topic,
        evidence: `sourceReferences=[${c.sourceReferences.join(",")}]`,
        suggestedAction: "Exclude from authoritative narration or gather primary evidence.",
        blocksProduction: verifiedOrPartial.length === 0,
      });
    } else if (c.verificationStatus === "PARTIALLY_VERIFIED") {
      gaps.push({
        gapId: nextId(),
        category: "missing_model_assumption",
        description: `Claim ${c.claimId} is PARTIALLY_VERIFIED and requires explicit limitation disclosure.`,
        severity: "medium",
        relatedConcept: c.relatedConcepts[0] ?? pkg.plan.topic,
        evidence: c.limitations.join("; ") || "Partial teaching model",
        suggestedAction: "Disclose model simplification/assumption explicitly in narration and visual disclaimer.",
        blocksProduction: false,
      });
    }

    if (c.limitations.length === 0) {
      gaps.push({
        gapId: nextId(),
        category: "missing_model_assumption",
        description: `Claim ${c.claimId} lacks documented scope limitations.`,
        severity: "low",
        relatedConcept: c.relatedConcepts[0] ?? pkg.plan.topic,
        evidence: "limitations=[]",
        suggestedAction: "Document boundary conditions for this scientific claim.",
        blocksProduction: false,
      });
    }
  }

  // 5. Missing prerequisites / misconceptions check
  if (pkg.plan.importantConcepts.length < 2) {
    gaps.push({
      gapId: nextId(),
      category: "missing_prerequisite",
      description: "Too few prerequisite/core concepts decomposed for structured explanation.",
      severity: "medium",
      relatedConcept: pkg.plan.topic,
      evidence: `importantConcepts.length=${pkg.plan.importantConcepts.length}`,
      suggestedAction: "Decompose topic into prerequisite concepts before scripting.",
      blocksProduction: false,
    });
  }

  const blockingGaps = gaps.filter((g) => g.blocksProduction);
  let decision: M5GapDecisionAction = "continue_production";
  let decisionRationale = "All critical scientific prerequisites and verified claims are satisfied.";

  if (blockingGaps.length > 0) {
    decision = "block_topic";
    decisionRationale = `Blocked production due to ${blockingGaps.length} critical blocking gap(s): ${blockingGaps.map((g) => g.category).join(", ")}.`;
  } else if (gaps.some((g) => g.severity === "high")) {
    decision = "research_more";
    decisionRationale = "High-severity non-blocking gap detected; recommend supplementary research before scaling.";
  } else if (gaps.some((g) => g.category === "missing_model_assumption")) {
    decision = "mark_uncertainty";
    decisionRationale = "Core model verified; partial teaching approximations will be disclosed explicitly on screen and in narration.";
  }

  return {
    version: "m5.0",
    reportId: `m5-gap-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    topic: pkg.plan.topic,
    gaps,
    blockingGapCount: blockingGaps.length,
    decision,
    decisionRationale,
    generatedAt: new Date().toISOString(),
  };
}
