/**
 * M6.5 — Traceability Analyzers & Scientific Validators (Phases E, F, G, H, I).
 *
 * - Phase E: Script traceability analyzer (unsupported facts, numbers, equations,
 *            contradictions, missing limitations, mislabeled analogies)
 * - Phase F: Storyboard & scene traceability analyzer (contradicted claims,
 *            undisclosed illustrative scale, causal direction, missing assumptions)
 * - Phase G: M4.2/M4.4 real domain plugin visual model validator
 * - Phase H: Temporal traceability validator against actual rendered MP4 duration
 * - Phase I: Multi-category knowledge contradiction detector
 */
import crypto from "node:crypto";
import { getDomainPlugin } from "../domains/registry.js";
import type { DomainId } from "../domains/types.js";
import type {
  M65Claim,
  M65ContradictionFinding,
  M65Entity,
  M65Evidence,
  M65Relation,
  M65SceneIssue,
  M65SceneTrace,
  M65ScriptIssue,
  M65ScriptSegment,
  M65TemporalValidationIssue,
  M65TimelineInterval,
  M65VisualValidation,
} from "./types.js";

const EQUATION_RE = /(?:[A-Za-zα-ωΦΔΣ∑∫]+\s*=\s*[^,.;]{2,}|[A-Za-z]\([A-Za-z0-9]+\)\s*=|\d+\s*[A-Z][a-z]?\d*\s*\+\s*\d+\s*[A-Z][a-z]?\d*\s*(?:->|→))/;
const NUMERIC_FACT_RE = /\b\d+(?:\.\d+)?\s*(?:%|Hz|kHz|MHz|mol|kg|m\/s|V|A|T|Wb|nm|K|°C|J|W|eV|rad|deg|years|million|billion)\b/i;
const ANALOGY_CUE_RE = /\b(?:like a|as if|imagine|think of|similar to|metaphor|analogy|giống như|như thể|hãy tưởng tượng|ví như|tương tự như)\b/i;

// ── Phase E: Script Traceability Analyzer ───────────────────────────────────

export function analyzeScriptSegments(
  segments: M65ScriptSegment[],
  claimsById: Map<string, M65Claim>,
  evidenceById: Map<string, M65Evidence>
): M65ScriptIssue[] {
  const issues: M65ScriptIssue[] = [];
  const referencedClaimIds = new Set<string>();

  for (const seg of segments) {
    const isMaterialClass =
      seg.content_class === "FACT" ||
      seg.content_class === "DERIVATION" ||
      seg.content_class === "MODEL" ||
      seg.content_class === "ASSUMPTION";

    // 1. Material factual/mathematical segments must cite at least one claim
    if (isMaterialClass && seg.claim_ids.length === 0) {
      issues.push({
        segment_id: seg.segment_id,
        severity: "CRITICAL",
        code: "FACTUAL_STATEMENT_MISSING_CLAIM",
        message: `${seg.content_class} segment lacks any linked scientific claim reference`,
      });
    }

    // 2. Equations must be backed by a claim
    if (EQUATION_RE.test(seg.spoken_text) && seg.claim_ids.length === 0) {
      issues.push({
        segment_id: seg.segment_id,
        severity: "CRITICAL",
        code: "UNSUPPORTED_EQUATION",
        message: `Mathematical/chemical equation in segment lacks linked claim reference`,
      });
    }

    // 3. Numerical statements with physical/quantitative units must be backed by a claim
    if (NUMERIC_FACT_RE.test(seg.spoken_text) && seg.claim_ids.length === 0 && seg.content_class !== "NARRATIVE_TRANSITION") {
      issues.push({
        segment_id: seg.segment_id,
        severity: "CRITICAL",
        code: "UNSUPPORTED_NUMERICAL_STATEMENT",
        message: `Quantitative statement in segment lacks linked claim reference`,
      });
    }

    // 4. Analogy presented as FACT without clear illustrative distinction
    if (seg.content_class === "FACT" && ANALOGY_CUE_RE.test(seg.spoken_text) && seg.uncertainty_markers.length === 0) {
      issues.push({
        segment_id: seg.segment_id,
        severity: "CRITICAL",
        code: "ANALOGY_PRESENTED_AS_FACT",
        message: `Segment uses analogy/metaphor language while classified as FACT instead of ANALOGY`,
      });
    }

    // 5. Check every referenced claim for evidence, contradiction, and limitations
    for (const cid of seg.claim_ids) {
      referencedClaimIds.add(cid);
      const claim = claimsById.get(cid);
      if (!claim) {
        issues.push({
          segment_id: seg.segment_id,
          severity: "CRITICAL",
          code: "CLAIM_WITHOUT_EVIDENCE",
          message: `Referenced claim ${cid} does not exist in knowledge registry`,
        });
        continue;
      }
      const hasValidEvidence =
        claim.evidence_references.some((eid) => evidenceById.has(eid)) ||
        seg.evidence_ids.some((eid) => evidenceById.has(eid));
      if (!hasValidEvidence) {
        issues.push({
          segment_id: seg.segment_id,
          severity: "CRITICAL",
          code: "CLAIM_WITHOUT_EVIDENCE",
          message: `Claim ${cid} referenced by segment has zero supporting evidence records`,
        });
      }
      if (claim.verification_status === "CONTRADICTED") {
        issues.push({
          segment_id: seg.segment_id,
          severity: "CRITICAL",
          code: "CONTRADICTORY_SCRIPT_STATEMENT",
          message: `Segment cites contradicted claim ${cid}`,
        });
      }
      if (claim.limitations.length > 0 && !seg.limitations_disclosed && seg.content_class === "MODEL") {
        issues.push({
          segment_id: seg.segment_id,
          severity: "WARNING",
          code: "MISSING_LIMITATIONS",
          message: `MODEL segment cites claim ${cid} with ${claim.limitations.length} limitation(s) not disclosed in segment`,
        });
      }
    }
  }

  // 6. Cross-segment contradiction check (two segments citing contradictory claims)
  for (const seg of segments) {
    for (const cid of seg.claim_ids) {
      const claim = claimsById.get(cid);
      if (!claim) continue;
      for (const contraId of claim.contradictory_claim_ids) {
        if (referencedClaimIds.has(contraId)) {
          issues.push({
            segment_id: seg.segment_id,
            severity: "CRITICAL",
            code: "CONTRADICTORY_SCRIPT_STATEMENT",
            message: `Script references mutually contradictory claims (${cid} vs ${contraId})`,
          });
        }
      }
    }
  }

  return issues;
}

// ── Phase F: Storyboard & Scene Traceability Analyzer ───────────────────────

export function analyzeSceneTraces(
  scenes: M65SceneTrace[],
  claimsById: Map<string, M65Claim>,
  evidenceById: Map<string, M65Evidence>
): M65SceneIssue[] {
  const issues: M65SceneIssue[] = [];

  for (const sc of scenes) {
    if (sc.claim_ids.length === 0) {
      issues.push({
        scene_id: sc.scene_id,
        severity: "CRITICAL",
        code: "UNSUPPORTED_VISUAL_REPRESENTATION",
        message: `Scene ${sc.scene_id} has zero linked scientific claims`,
      });
    }

    for (const cid of sc.claim_ids) {
      const claim = claimsById.get(cid);
      if (!claim) {
        issues.push({
          scene_id: sc.scene_id,
          severity: "CRITICAL",
          code: "UNSUPPORTED_VISUAL_REPRESENTATION",
          message: `Scene ${sc.scene_id} references unknown claim ${cid}`,
        });
        continue;
      }
      if (claim.verification_status === "CONTRADICTED") {
        issues.push({
          scene_id: sc.scene_id,
          severity: "CRITICAL",
          code: "SCENE_REPRESENTS_CONTRADICTED_CLAIM",
          message: `Scene ${sc.scene_id} visualizes contradicted claim ${cid}`,
        });
      }
      const hasEv =
        sc.evidence_ids.some((eid) => evidenceById.has(eid)) ||
        claim.evidence_references.some((eid) => evidenceById.has(eid));
      if (!hasEv) {
        issues.push({
          scene_id: sc.scene_id,
          severity: "CRITICAL",
          code: "UNSUPPORTED_VISUAL_REPRESENTATION",
          message: `Scene ${sc.scene_id} lacks supporting evidence for claim ${cid}`,
        });
      }
    }

    if (!sc.causal_direction_verified) {
      issues.push({
        scene_id: sc.scene_id,
        severity: "CRITICAL",
        code: "INCORRECT_CAUSAL_DIRECTION",
        message: `Scene ${sc.scene_id} depicts an unverified or inverted causal direction`,
      });
    }

    if (sc.scale_is_illustrative && !sc.illustrative_disclosure_present) {
      issues.push({
        scene_id: sc.scene_id,
        severity: "WARNING",
        code: "MISLEADING_SCALE_UNDISCLOSED",
        message: `Scene ${sc.scene_id} uses non-physical illustrative scale without explicit disclosure label`,
      });
    }

    if (sc.scene_assumptions.length === 0) {
      issues.push({
        scene_id: sc.scene_id,
        severity: "WARNING",
        code: "MISSING_MODEL_ASSUMPTIONS",
        message: `Scene ${sc.scene_id} does not document underlying model assumptions`,
      });
    }
  }

  return issues;
}

// ── Phase G: M4.2 / M4.4 Visual Model Validation ────────────────────────────

export function validateDomainVisualization(opts: {
  jobId: string;
  sceneId?: string | null;
  domainId: DomainId;
  topic: string;
  durationSec?: number;
  stateGeneratorVersion?: string;
}): M65VisualValidation {
  const plugin = getDomainPlugin(opts.domainId);
  const now = new Date().toISOString();
  const validationId = `visval-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  if (!plugin) {
    return {
      validation_id: validationId,
      job_id: opts.jobId,
      scene_id: opts.sceneId ?? null,
      domain_id: opts.domainId,
      concept_id: "unknown",
      model_id: `unsupported:${opts.domainId}`,
      input_parameters: {},
      assumptions: [],
      units: {},
      state_generator_version: opts.stateGeneratorVersion ?? "m4.2",
      validation_rules: ["domain_plugin_present"],
      known_limitations: [`Domain plugin "${opts.domainId}" is not implemented`],
      states_match_model: false,
      geometry_consistent: false,
      labels_match_quantities: false,
      simplifications_documented: false,
      issues: [{ severity: "error", code: "UNSUPPORTED_DOMAIN", message: `No domain plugin registered for ${opts.domainId}` }],
      verdict: "UNVERIFIED",
      validated_at: now,
    };
  }

  const input = { topic: opts.topic };
  const inputCheck = plugin.validateInput(input);
  const model = plugin.buildModel(input);
  const states = plugin.generateStates(model);
  const frames = plugin.buildVisualization(model, states);
  const timeline = plugin.buildTimeline(model, frames, opts.durationSec ?? 52);
  const sciCheck = plugin.validateScientificConsistency(model, states, frames);
  const issues = [...inputCheck.issues, ...sciCheck.issues];

  // Validate deterministic monotonic timeline & non-empty frames/primitives
  let statesMatch = timeline.states.length > 0 && timeline.frames.length > 0;
  let lastT = -1;
  for (const st of timeline.states) {
    if (!Number.isFinite(st.tSec) || st.tSec < lastT) {
      statesMatch = false;
      issues.push({
        severity: "error",
        code: "NON_MONOTONIC_STATE_TIME",
        message: `State ${st.id} has non-monotonic timestamp ${st.tSec} < ${lastT}`,
        stateId: st.id,
      });
    }
    lastT = st.tSec;
  }

  let geometryConsistent = true;
  let labelsMatchQuantities = true;
  let hasSimplificationNote = false;

  for (const frame of timeline.frames) {
    if (frame.simplificationNote) hasSimplificationNote = true;
    for (const p of frame.primitives) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        geometryConsistent = false;
        issues.push({
          severity: "error",
          code: "INVALID_PRIMITIVE_GEOMETRY",
          message: `Primitive ${p.id} has non-finite coordinates`,
          stateId: frame.stateId,
        });
      }
      if (p.points) {
        for (const pt of p.points) {
          if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
            geometryConsistent = false;
            issues.push({
              severity: "error",
              code: "INVALID_CURVE_POINT",
              message: `Curve primitive ${p.id} contains non-finite vertex`,
              stateId: frame.stateId,
            });
            break;
          }
        }
      }
      if (p.kind === "label" && (!p.text || !p.text.trim())) {
        labelsMatchQuantities = false;
      }
    }
  }

  const conceptStatus = plugin.conceptStatus?.[model.conceptId] ?? plugin.capability;
  const knownLimitations = model.assumptions.filter((a) => /giản lược|không mô phỏng|simplified|idealized|không/i.test(a));
  const hasErrors = issues.some((i) => i.severity === "error");

  return {
    validation_id: validationId,
    job_id: opts.jobId,
    scene_id: opts.sceneId ?? null,
    domain_id: model.domainId,
    concept_id: model.conceptId,
    model_id: `${model.domainId}:${model.conceptId}`,
    input_parameters: { ...model.parameters },
    assumptions: [...model.assumptions],
    units: { ...model.units },
    state_generator_version: opts.stateGeneratorVersion ?? "m4.2.0",
    validation_rules: [
      "plugin_input_valid",
      "monotonic_state_transitions",
      "finite_primitive_geometry",
      "non_empty_labels",
      "assumptions_present",
    ],
    known_limitations: knownLimitations.length > 0 ? knownLimitations : [`Capability status: ${conceptStatus}`],
    states_match_model: statesMatch,
    geometry_consistent: geometryConsistent,
    labels_match_quantities: labelsMatchQuantities,
    simplifications_documented: hasSimplificationNote || model.assumptions.length > 0,
    issues,
    verdict: hasErrors
      ? "CONTRADICTED"
      : conceptStatus === "IMPLEMENTED"
        ? "VERIFIED"
        : "PARTIALLY_VERIFIED",
    validated_at: now,
  };
}

// ── Phase H: Temporal Traceability Validator ────────────────────────────────

export function validateTemporalTraceability(intervals: M65TimelineInterval[]): M65TemporalValidationIssue[] {
  const issues: M65TemporalValidationIssue[] = [];

  for (const iv of intervals) {
    if (!Number.isFinite(iv.actual_video_duration_sec) || iv.actual_video_duration_sec <= 0) {
      issues.push({
        interval_id: iv.interval_id,
        severity: "CRITICAL",
        code: "UNRENDERED_VIDEO_DURATION",
        message: `Actual rendered MP4 duration is missing or non-positive (${iv.actual_video_duration_sec}); cannot infer from unrendered storyboard`,
      });
      continue;
    }

    const dur = iv.actual_video_duration_sec + 0.05; // 50ms container rounding tolerance

    const checkRange = (label: string, s: number, e: number) => {
      if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e <= s) {
        issues.push({
          interval_id: iv.interval_id,
          severity: "CRITICAL",
          code: "INVALID_TIME_RANGE",
          message: `${label} has invalid time range [${s}, ${e}]`,
        });
      } else if (e > dur) {
        issues.push({
          interval_id: iv.interval_id,
          severity: "CRITICAL",
          code: "EXCEEDS_ACTUAL_VIDEO_DURATION",
          message: `${label} end (${e}s) exceeds actual rendered MP4 duration (${iv.actual_video_duration_sec}s)`,
        });
      }
    };

    checkRange("Scene", iv.scene_start_sec, iv.scene_end_sec);
    checkRange("Script segment", iv.script_start_sec, iv.script_end_sec);
    checkRange("Claim interval", iv.claim_start_sec, iv.claim_end_sec);

    if (iv.subtitle_cue_start_sec !== null && iv.subtitle_cue_end_sec !== null) {
      checkRange("Subtitle cue", iv.subtitle_cue_start_sec, iv.subtitle_cue_end_sec);
      if (iv.subtitle_scene_id && iv.subtitle_scene_id !== iv.scene_id) {
        issues.push({
          interval_id: iv.interval_id,
          severity: "CRITICAL",
          code: "SUBTITLE_WRONG_SCENE_ATTRIBUTION",
          message: `Subtitle cue attributed to scene ${iv.subtitle_scene_id} instead of ${iv.scene_id}`,
        });
      }
    }

    // Claim appearance must overlap its intended explanation script window
    if (iv.claim_end_sec <= iv.script_start_sec || iv.claim_start_sec >= iv.script_end_sec) {
      issues.push({
        interval_id: iv.interval_id,
        severity: "CRITICAL",
        code: "CLAIM_OUTSIDE_EXPLANATION_WINDOW",
        message: `Claim interval [${iv.claim_start_sec}s, ${iv.claim_end_sec}s] does not overlap explanation window [${iv.script_start_sec}s, ${iv.script_end_sec}s]`,
      });
    }

    // Visual animation event should overlap narration window
    if (iv.animation_event_start_sec !== null && iv.animation_event_end_sec !== null) {
      checkRange("Animation event", iv.animation_event_start_sec, iv.animation_event_end_sec);
      if (iv.animation_event_end_sec <= iv.script_start_sec || iv.animation_event_start_sec >= iv.script_end_sec) {
        issues.push({
          interval_id: iv.interval_id,
          severity: "WARNING",
          code: "VISUAL_NARRATION_DESYNC",
          message: `Animation event [${iv.animation_event_start_sec}s, ${iv.animation_event_end_sec}s] does not overlap narration [${iv.script_start_sec}s, ${iv.script_end_sec}s]`,
        });
      }
    }
  }

  return issues;
}

// ── Phase I: Knowledge Contradiction Detector ───────────────────────────────

export function detectKnowledgeContradictions(opts: {
  entities: M65Entity[];
  relations: M65Relation[];
  claims: M65Claim[];
  evidence: M65Evidence[];
  visualValidations?: M65VisualValidation[];
}): M65ContradictionFinding[] {
  const findings: M65ContradictionFinding[] = [];
  const mkId = () => `contra-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;

  // 1. Explicit CONTRADICTS relations
  for (const r of opts.relations) {
    if (r.relation_type === "CONTRADICTS") {
      findings.push({
        finding_id: mkId(),
        category: "CONFLICTING_CLAIMS",
        severity: "CRITICAL",
        entity_ids: [r.source_entity_id, r.target_entity_id],
        description: `Explicit CONTRADICTS relation (${r.id}) between ${r.source_entity_id} and ${r.target_entity_id}`,
      });
    }
    // 2. Unsupported causal relationships
    if (r.relation_type === "CAUSES" && r.evidence_references.length === 0) {
      findings.push({
        finding_id: mkId(),
        category: "UNSUPPORTED_CAUSAL_RELATION",
        severity: "CRITICAL",
        entity_ids: [r.source_entity_id, r.target_entity_id],
        description: `CAUSES relation (${r.id}) between ${r.source_entity_id} and ${r.target_entity_id} has zero supporting evidence`,
      });
    }
  }

  // 3. Conflicting claims & evidence contradictions
  for (const c of opts.claims) {
    if (c.contradictory_claim_ids.length > 0) {
      findings.push({
        finding_id: mkId(),
        category: "CONFLICTING_CLAIMS",
        severity: c.critical ? "CRITICAL" : "WARNING",
        entity_ids: [c.id, ...c.contradictory_claim_ids],
        description: `Claim ${c.id} conflicts with claim(s): ${c.contradictory_claim_ids.join(", ")}`,
      });
    }
  }
  for (const ev of opts.evidence) {
    if (ev.contradicting_claim_ids.length > 0 && ev.supporting_claim_ids.length > 0) {
      findings.push({
        finding_id: mkId(),
        category: "CONFLICTING_CLAIMS",
        severity: "CRITICAL",
        entity_ids: [ev.id, ...ev.supporting_claim_ids, ...ev.contradicting_claim_ids],
        description: `Evidence ${ev.id} supports ${ev.supporting_claim_ids.join(",")} while contradicting ${ev.contradicting_claim_ids.join(",")}`,
      });
    }
    if (ev.verification_status === "CONTRADICTED") {
      findings.push({
        finding_id: mkId(),
        category: "OUTDATED_EVIDENCE",
        severity: "WARNING",
        entity_ids: [ev.id],
        description: `Evidence record ${ev.id} is marked CONTRADICTED/outdated`,
      });
    }
  }

  // 4. Incompatible definitions (same canonical_name + DEFINITION with divergent descriptions)
  const defsByName = new Map<string, M65Entity[]>();
  const formulasByName = new Map<string, M65Entity[]>();
  const assumptionsByDomain = new Map<string, M65Entity[]>();

  for (const e of opts.entities) {
    const key = `${e.domain}::${e.canonical_name.toLowerCase().trim()}`;
    if (e.entity_type === "DEFINITION") {
      const list = defsByName.get(key) ?? [];
      list.push(e);
      defsByName.set(key, list);
    }
    if (e.entity_type === "MATHEMATICAL_FORMULA") {
      const list = formulasByName.get(key) ?? [];
      list.push(e);
      formulasByName.set(key, list);
    }
    if (e.entity_type === "ASSUMPTION") {
      const list = assumptionsByDomain.get(e.domain) ?? [];
      list.push(e);
      assumptionsByDomain.set(e.domain, list);
    }
  }

  for (const [k, list] of defsByName.entries()) {
    const uniqueDescs = new Set(list.map((d) => d.description.trim().toLowerCase()));
    if (uniqueDescs.size > 1) {
      findings.push({
        finding_id: mkId(),
        category: "INCOMPATIBLE_DEFINITIONS",
        severity: "CRITICAL",
        entity_ids: list.map((d) => d.id),
        description: `Multiple incompatible definitions found for ${k}`,
      });
    }
  }

  for (const [k, list] of formulasByName.entries()) {
    const uniqueExprs = new Set(list.map((f) => String(f.metadata.formula ?? f.description).trim()));
    if (uniqueExprs.size > 1) {
      findings.push({
        finding_id: mkId(),
        category: "CONFLICTING_EQUATIONS",
        severity: "CRITICAL",
        entity_ids: list.map((f) => f.id),
        description: `Conflicting equations registered for ${k}: ${Array.from(uniqueExprs).join(" vs ")}`,
      });
    }
  }

  // 5. Contradictory model assumptions (e.g. "frictionless" vs "with friction" in same domain scope)
  for (const [dom, list] of assumptionsByDomain.entries()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!.description.toLowerCase();
        const b = list[j]!.description.toLowerCase();
        const contradicts =
          (a.includes("no friction") && b.includes("with friction")) ||
          (a.includes("frictionless") && b.includes("non-zero friction")) ||
          (a.includes("closed system") && b.includes("open system")) ||
          (a.includes("constant") && b.includes("time-varying") && list[i]!.canonical_name === list[j]!.canonical_name);
        if (contradicts) {
          findings.push({
            finding_id: mkId(),
            category: "CONTRADICTORY_ASSUMPTIONS",
            severity: "WARNING",
            entity_ids: [list[i]!.id, list[j]!.id],
            description: `Contradictory model assumptions in domain ${dom}: "${list[i]!.description}" vs "${list[j]!.description}"`,
          });
        }
      }
    }
  }

  // 6. Inconsistent units across visual validations for the same quantity key within the same concept
  if (opts.visualValidations && opts.visualValidations.length > 1) {
    const unitMap = new Map<string, { unit: string; id: string }>();
    for (const vv of opts.visualValidations) {
      for (const [qty, unit] of Object.entries(vv.units)) {
        const key = `${vv.concept_id}::${qty}`;
        const prev = unitMap.get(key);
        if (prev && prev.unit !== unit) {
          findings.push({
            finding_id: mkId(),
            category: "INCONSISTENT_UNITS",
            severity: "CRITICAL",
            entity_ids: [prev.id, vv.validation_id],
            description: `Inconsistent units for ${key}: "${prev.unit}" vs "${unit}"`,
          });
        } else if (!prev) {
          unitMap.set(key, { unit, id: vv.validation_id });
        }
      }
    }
  }

  return findings;
}
