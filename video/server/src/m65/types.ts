/**
 * M6.5 — Universal Knowledge Traceability Engine Domain Model (Phases B–K).
 *
 * Non-negotiable honesty invariants:
 * - Never invent scientific sources or citations.
 * - A source's existence does NOT automatically verify a claim.
 * - Never silently rewrite verified historical claims; every update is versioned.
 * - Never confuse an ANALOGY with a scientific MODEL or FACT.
 * - Human-only pedagogical judgments remain `NOT_VERIFIED`.
 * - No average score may hide a critical scientific error.
 */

export const M65_ENTITY_TYPES = [
  "TOPIC",
  "DOMAIN",
  "CONCEPT",
  "SUBCONCEPT",
  "DEFINITION",
  "SCIENTIFIC_CLAIM",
  "MATHEMATICAL_FORMULA",
  "MODEL",
  "ASSUMPTION",
  "MECHANISM",
  "PROCESS",
  "EXPERIMENT",
  "OBSERVATION",
  "SOURCE",
  "EVIDENCE",
  "MISCONCEPTION",
  "ANALOGY",
  "LIMITATION",
] as const;

export type M65EntityType = (typeof M65_ENTITY_TYPES)[number];

export const M65_RELATION_TYPES = [
  "CONTAINS",
  "DEPENDS_ON",
  "DERIVED_FROM",
  "SUPPORTS",
  "CONTRADICTS",
  "EXPLAINS",
  "IMPLEMENTS",
  "APPROXIMATES",
  "MODELS",
  "REQUIRES",
  "CAUSES",
  "PART_OF",
  "RELATED_TO",
  "VISUALIZES",
  "REFERENCES",
] as const;

export type M65RelationType = (typeof M65_RELATION_TYPES)[number];

export const M65_VERIFICATION_STATUSES = [
  "VERIFIED",
  "PARTIALLY_VERIFIED",
  "DISPUTED",
  "UNVERIFIED",
  "CONTRADICTED",
  "NOT_APPLICABLE",
  "NOT_VERIFIED",
] as const;

export type M65VerificationStatus = (typeof M65_VERIFICATION_STATUSES)[number];

export const M65_SOURCE_TYPES = [
  "PRIMARY_SOURCE",
  "REVIEW",
  "TEXTBOOK",
  "EDUCATIONAL_RESOURCE",
  "SECONDARY_REPORTING",
  "UNVERIFIED_MATERIAL",
] as const;

export type M65SourceType = (typeof M65_SOURCE_TYPES)[number];

export const M65_SCRIPT_CONTENT_CLASSES = [
  "FACT",
  "DERIVATION",
  "MODEL",
  "ASSUMPTION",
  "ANALOGY",
  "HYPOTHESIS",
  "NARRATIVE_TRANSITION",
  "OPINION",
] as const;

export type M65ScriptContentClass = (typeof M65_SCRIPT_CONTENT_CLASSES)[number];

export const M65_TRACE_STAGES = [
  "SOURCE",
  "EVIDENCE",
  "SCIENTIFIC_CLAIM",
  "KNOWLEDGE_CONCEPT",
  "EXPLANATION",
  "SCRIPT_SEGMENT",
  "STORYBOARD_PANEL",
  "SCENE",
  "VISUAL_ELEMENT",
  "ANIMATION_EVENT",
  "FINAL_VIDEO_TIMECODE",
] as const;

export type M65TraceStage = (typeof M65_TRACE_STAGES)[number];

export interface M65Entity {
  id: string;
  entity_type: M65EntityType;
  canonical_name: string;
  description: string;
  domain: string;
  version: number;
  provenance: string;
  verification_status: M65VerificationStatus;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface M65Relation {
  id: string;
  source_entity_id: string;
  target_entity_id: string;
  relation_type: M65RelationType;
  evidence_references: string[];
  evidence_strength: number; // 0..1 measured/assessed strength, never LLM confidence as certainty
  verification_status: M65VerificationStatus;
  provenance: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface M65Source {
  id: string;
  title: string;
  author_or_org: string | null; // null if unknown — never invented
  publication_date: string | null; // null if unknown — never invented
  location_ref: string; // URL or local document reference
  source_type: M65SourceType;
  access_timestamp: string;
  relevant_location: string;
  reliability_assessment: "HIGH" | "MEDIUM" | "LOW" | "UNASSESSED";
  content_hash: string | null;
  consulted: boolean;
  created_at: string;
}

export interface M65Evidence {
  id: string;
  source_id: string;
  source_location: string;
  finding: string;
  evidence_type:
    | "mathematical_derivation"
    | "computational_simulation"
    | "experimental_measurement"
    | "observational"
    | "textbook_reference"
    | "conflicting_finding"
    | "educational_synthesis";
  supporting_claim_ids: string[];
  contradicting_claim_ids: string[];
  verification_status: M65VerificationStatus;
  version: number;
  collected_at: string;
  updated_at: string;
}

export interface M65Claim {
  id: string;
  claim_text: string;
  canonical_concept: string;
  claim_type: "fact" | "definition" | "formula" | "derivation" | "model" | "assumption" | "mechanism" | "empirical" | "hypothesis";
  domain: string;
  critical: boolean;
  source_references: string[];
  evidence_references: string[];
  verification_status: M65VerificationStatus;
  verification_method: string;
  limitations: string[];
  contradictory_claim_ids: string[];
  version: number;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface M65TraceMapping {
  id: string;
  source_entity_id: string;
  source_stage: M65TraceStage;
  target_entity_id: string;
  target_stage: M65TraceStage;
  mapping_type: string;
  supporting_evidence_ids: string[];
  verification_status: M65VerificationStatus;
  job_id: string;
  owner_id: string;
  workflow_execution_id: string | null;
  artifact_id: string | null;
  scene_id: string | null;
  time_start_sec: number | null;
  time_end_sec: number | null;
  created_at: string;
}

export interface M65ScriptSegment {
  segment_id: string;
  job_id: string;
  owner_id: string;
  order_index: number;
  spoken_text: string;
  content_class: M65ScriptContentClass;
  start_sec: number | null;
  end_sec: number | null;
  concept_ids: string[];
  claim_ids: string[];
  evidence_ids: string[];
  explanation_strategy: string;
  verification_status: M65VerificationStatus;
  required_visual_support: string;
  uncertainty_markers: string[];
  limitations_disclosed: boolean;
}

export interface M65ScriptIssue {
  segment_id: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  code:
    | "FACTUAL_STATEMENT_MISSING_CLAIM"
    | "CLAIM_WITHOUT_EVIDENCE"
    | "UNSUPPORTED_NUMERICAL_STATEMENT"
    | "UNSUPPORTED_EQUATION"
    | "CONTRADICTORY_SCRIPT_STATEMENT"
    | "MISSING_LIMITATIONS"
    | "ANALOGY_PRESENTED_AS_FACT";
  message: string;
}

export interface M65SceneTrace {
  scene_id: string;
  job_id: string;
  owner_id: string;
  storyboard_panel_id: string;
  scene_purpose: string;
  concept_ids: string[];
  claim_ids: string[];
  evidence_ids: string[];
  script_segment_ids: string[];
  visual_elements: Array<{ element_id: string; kind: string; label: string; represents_quantity?: string }>;
  animation_events: Array<{ event_id: string; action: string; start_sec: number; end_sec: number }>;
  scene_assumptions: string[];
  scene_limitations: string[];
  scale_is_illustrative: boolean;
  illustrative_disclosure_present: boolean;
  causal_direction_verified: boolean;
  validation_status: M65VerificationStatus;
}

export interface M65SceneIssue {
  scene_id: string;
  severity: "CRITICAL" | "WARNING";
  code:
    | "SCENE_REPRESENTS_CONTRADICTED_CLAIM"
    | "UNSUPPORTED_VISUAL_REPRESENTATION"
    | "INCORRECT_CAUSAL_DIRECTION"
    | "MISLEADING_SCALE_UNDISCLOSED"
    | "MISSING_MODEL_ASSUMPTIONS";
  message: string;
}

export interface M65VisualValidation {
  validation_id: string;
  job_id: string;
  scene_id: string | null;
  domain_id: string;
  concept_id: string;
  model_id: string;
  input_parameters: Record<string, number | string>;
  assumptions: string[];
  units: Record<string, string>;
  state_generator_version: string;
  validation_rules: string[];
  known_limitations: string[];
  states_match_model: boolean;
  geometry_consistent: boolean;
  labels_match_quantities: boolean;
  simplifications_documented: boolean;
  issues: Array<{ severity: "error" | "warning" | "info"; code: string; message: string }>;
  verdict: M65VerificationStatus;
  validated_at: string;
}

export interface M65TimelineInterval {
  interval_id: string;
  job_id: string;
  video_artifact_id: string;
  actual_video_duration_sec: number;
  scene_id: string;
  scene_start_sec: number;
  scene_end_sec: number;
  script_segment_id: string;
  script_start_sec: number;
  script_end_sec: number;
  subtitle_cue_start_sec: number | null;
  subtitle_cue_end_sec: number | null;
  subtitle_scene_id: string | null;
  animation_event_start_sec: number | null;
  animation_event_end_sec: number | null;
  claim_ids: string[];
  claim_start_sec: number;
  claim_end_sec: number;
}

export interface M65TemporalValidationIssue {
  interval_id: string;
  severity: "CRITICAL" | "WARNING";
  code:
    | "EXCEEDS_ACTUAL_VIDEO_DURATION"
    | "INVALID_TIME_RANGE"
    | "CLAIM_OUTSIDE_EXPLANATION_WINDOW"
    | "SUBTITLE_WRONG_SCENE_ATTRIBUTION"
    | "VISUAL_NARRATION_DESYNC"
    | "UNRENDERED_VIDEO_DURATION";
  message: string;
}

export interface M65ContradictionFinding {
  finding_id: string;
  category:
    | "CONFLICTING_CLAIMS"
    | "INCOMPATIBLE_DEFINITIONS"
    | "CONFLICTING_EQUATIONS"
    | "CONTRADICTORY_ASSUMPTIONS"
    | "INCONSISTENT_UNITS"
    | "OUTDATED_EVIDENCE"
    | "UNSUPPORTED_CAUSAL_RELATION";
  severity: "CRITICAL" | "WARNING";
  entity_ids: string[];
  description: string;
}

export interface M65ClaimImpactReport {
  changed_claim_id: string;
  previous_version: number;
  new_version: number;
  generated_at: string;
  dependent_explanations: string[];
  dependent_script_segments: string[];
  dependent_storyboard_panels: string[];
  dependent_scenes: string[];
  dependent_visualizations: string[];
  affected_video_versions: string[];
  stale_artifact_ids: string[];
  auto_modified_artifacts: false;
}

export interface M65KnowledgeVersionRecord {
  version_record_id: string;
  record_kind: "ENTITY" | "CLAIM" | "EVIDENCE" | "RELATION" | "SOURCE";
  target_id: string;
  previous_version: number | null;
  new_version: number;
  reason: string;
  supporting_evidence_ids: string[];
  actor: string;
  affected_artifact_ids: string[];
  snapshot_json: Record<string, unknown>;
  created_at: string;
}

export interface M65VideoKnowledgeSnapshot {
  snapshot_id: string;
  job_id: string;
  video_artifact_id: string | null;
  video_sha256: string | null;
  topic: string;
  domain: string;
  captured_at: string;
  entity_versions: Record<string, number>;
  claim_versions: Record<string, number>;
  evidence_versions: Record<string, number>;
  source_ids: string[];
  snapshot_payload: {
    entities: M65Entity[];
    claims: M65Claim[];
    evidence: M65Evidence[];
    sources: M65Source[];
    relations: M65Relation[];
  };
}

export interface M65ScientificGateConfig {
  block_on_critical_contradiction: boolean;
  block_on_unsupported_critical_claim: boolean;
  require_analogy_distinction: boolean;
  require_model_assumptions_visible: boolean;
  require_temporal_integrity: boolean;
}

export interface M65ScientificGateResult {
  gate_decision: "PASS" | "PASS_WITH_LABELS" | "NEEDS_RESEARCH" | "BLOCKED";
  verdict: M65VerificationStatus;
  human_review_status: "NOT_VERIFIED";
  critical_blockers: string[];
  warnings: string[];
  required_labels: string[];
  evaluated_at: string;
}
