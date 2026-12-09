/**
 * M6.4 — Universal Artifact Registry Domain Model (Phase B).
 *
 * Strictly separates:
 * - Registration (`REGISTERED`)
 * - Physical file existence (`PRESENT | MISSING`)
 * - Cryptographic integrity (`UNVERIFIED | VERIFIED | MISMATCH | MISSING | CORRUPTED | UNSUPPORTED`)
 * - Semantic / scientific validation (`UNVALIDATED | SEMANTICALLY_VALIDATED | SCIENTIFICALLY_VALIDATED | INVALID`)
 * - Reuse / human approval (`NOT_APPROVED | APPROVED_FOR_REUSE | HUMAN_APPROVED | REJECTED`)
 * - Lifecycle state (`CREATED | REGISTERED | VALIDATING | VALID | INVALID | ARCHIVED | DELETION_PENDING | DELETED`)
 */

export const UNIVERSAL_ARTIFACT_TYPES = [
  "RESEARCH_DOCUMENT",
  "SOURCE_REFERENCE",
  "EVIDENCE_RECORD",
  "SCIENTIFIC_CLAIM",
  "KNOWLEDGE_GRAPH",
  "EXPLANATION_PLAN",
  "SCRIPT",
  "STORYBOARD",
  "SCENE_GRAPH",
  "VISUALIZATION",
  "ANIMATION",
  "IMAGE_FRAME",
  "AUDIO",
  "SUBTITLE",
  "VIDEO_CLIP",
  "FINAL_VIDEO",
  "QC_REPORT",
  "EXPERIMENT_REPORT",
  "OTHER",
] as const;

export type UniversalArtifactType = (typeof UNIVERSAL_ARTIFACT_TYPES)[number];

export type ArtifactIntegrityStatus =
  | "UNVERIFIED"
  | "VERIFIED"
  | "MISMATCH"
  | "MISSING"
  | "CORRUPTED"
  | "UNSUPPORTED";

export type ArtifactValidationStatus =
  | "UNVALIDATED"
  | "SEMANTICALLY_VALIDATED"
  | "SCIENTIFICALLY_VALIDATED"
  | "INVALID";

export type ArtifactApprovalStatus =
  | "NOT_APPROVED"
  | "APPROVED_FOR_REUSE"
  | "HUMAN_APPROVED"
  | "REJECTED";

export type ArtifactLifecycleStatus =
  | "CREATED"
  | "REGISTERED"
  | "VALIDATING"
  | "VALID"
  | "INVALID"
  | "ARCHIVED"
  | "DELETION_PENDING"
  | "DELETED";

export type ArtifactStorageClass =
  | "temporary"
  | "validated"
  | "production"
  | "final_deliverable"
  | "archived";

export type ArtifactPhysicalPresence = "PRESENT" | "MISSING";

export interface VideoMediaMetadata {
  kind: "video";
  container_format?: string;
  video_codec?: string;
  audio_codec?: string;
  width?: number;
  height?: number;
  fps?: number;
  duration_sec?: number;
  video_bitrate_bps?: number;
  audio_bitrate_bps?: number;
  sample_rate_hz?: number;
  channels?: number;
  file_size_bytes: number;
  probed_by: "ffprobe";
  probed_at: string;
}

export interface AudioMediaMetadata {
  kind: "audio";
  codec?: string;
  duration_sec?: number;
  sample_rate_hz?: number;
  channels?: number;
  bitrate_bps?: number;
  file_size_bytes: number;
  probed_by: "ffprobe" | "header_parser";
  probed_at: string;
}

export interface ImageMediaMetadata {
  kind: "image";
  format: string;
  width?: number;
  height?: number;
  color_profile?: string;
  file_size_bytes: number;
  probed_by: "header_parser" | "ffprobe";
  probed_at: string;
}

export interface SubtitleMediaMetadata {
  kind: "subtitle";
  format: "srt" | "vtt" | "ass" | "unknown";
  language?: string;
  cue_count: number;
  duration_sec?: number;
  encoding: string;
  file_size_bytes: number;
  probed_by: "subtitle_parser";
  probed_at: string;
}

export type ArtifactMediaMetadata =
  | VideoMediaMetadata
  | AudioMediaMetadata
  | ImageMediaMetadata
  | SubtitleMediaMetadata;

/**
 * Validated typed metadata envelope — rejects arbitrary untyped keys beyond
 * well-defined typed extensions.
 */
export interface ArtifactTypedMetadata {
  schema_version: "1.0";
  logical_key?: string;
  domain?: string;
  topic?: string;
  language?: string;
  config_hash?: string;
  producer_version?: string;
  change_description?: string;
  tags?: string[];
  source_origin?: "generated" | "imported" | "user_upload" | "existing_project_file";
  cacheable?: boolean;
  /** Optional typed scientific/QC metadata fields */
  claim_count?: number;
  verified_claim_count?: number;
  qa_verdict?: string;
  /** Explicit allow-listed extra string/number/boolean attributes */
  attributes?: Record<string, string | number | boolean | null>;
}

export interface ArtifactStorageLocation {
  adapter: "local_cas" | "existing_project_fs";
  /** Relative safe key within adapter root (never raw arbitrary path on public API) */
  relative_key: string;
  /** Internal resolved absolute path (stripped by sanitizeArtifactForApi) */
  absolute_path: string;
  /** True when pointing at a user/project file that must NEVER be auto-deleted */
  external_protected: boolean;
  blob_hash: string;
}

export interface UniversalArtifact {
  id: string;
  type: UniversalArtifactType;
  name: string;
  description: string;
  logical_key: string;
  job_id: string;
  owner_id: string;
  tenant_id: string;
  workflow_execution_id: string | null;
  workflow_node_id: string | null;
  producer: string;
  producer_version: string;
  version: number;
  parent_version: number | null;
  parent_artifact_ids: string[];
  dependency_artifact_ids: string[];
  storage_location: ArtifactStorageLocation;
  storage_class: ArtifactStorageClass;
  content_hash: string;
  hash_algorithm: "sha256";
  size_bytes: number;
  mime_type: string;
  detected_mime_type: string;
  media_metadata: ArtifactMediaMetadata | null;
  /** Distinct multi-axis status fields */
  registration_status: "REGISTERED";
  physical_presence: ArtifactPhysicalPresence;
  integrity_status: ArtifactIntegrityStatus;
  integrity_verified_at: string | null;
  validation_status: ArtifactValidationStatus;
  approval_status: ArtifactApprovalStatus;
  lifecycle_status: ArtifactLifecycleStatus;
  deduplicated_from_blob: boolean;
  created_at: string;
  updated_at: string;
  metadata: ArtifactTypedMetadata;
}

export interface SanitizedUniversalArtifact extends Omit<UniversalArtifact, "storage_location"> {
  storage_location: Omit<ArtifactStorageLocation, "absolute_path">;
}

export interface ArtifactVersionRecord {
  version_id: string;
  artifact_id: string;
  logical_key: string;
  job_id: string;
  version: number;
  content_hash: string;
  size_bytes: number;
  parent_version: number | null;
  producer: string;
  producer_version: string;
  config_hash: string | null;
  change_description: string;
  validation_status: ArtifactValidationStatus;
  integrity_status: ArtifactIntegrityStatus;
  created_at: string;
}

export interface ArtifactVersionComparison {
  logical_key: string;
  job_id: string;
  from_version: number;
  to_version: number;
  from_artifact_id: string;
  to_artifact_id: string;
  content_changed: boolean;
  from_hash: string;
  to_hash: string;
  size_delta_bytes: number;
  metadata_diff_keys: string[];
}

export type DependencyRelationshipType = "PARENT_CHILD" | "INPUT_DEPENDENCY" | "OUTPUT_DEPENDENCY";

export interface ArtifactDependencyEdge {
  edge_id: string;
  source_artifact_id: string;
  target_artifact_id: string;
  source_version: number;
  target_version: number;
  relationship_type: DependencyRelationshipType;
  created_at: string;
}

export interface ArtifactIntegrityReport {
  artifact_id: string;
  checked_at: string;
  physical_presence: ArtifactPhysicalPresence;
  integrity_status: ArtifactIntegrityStatus;
  expected_hash: string;
  actual_hash: string | null;
  expected_size_bytes: number;
  actual_size_bytes: number | null;
  detected_mime_type: string | null;
  reason: string;
}

export interface ArtifactStaleImpactItem {
  artifact_id: string;
  name: string;
  type: UniversalArtifactType;
  version: number;
  depth: number;
  dependency_path: string[];
  reason: string;
}

export interface ArtifactStaleImpactReport {
  changed_artifact_id: string;
  changed_version: number;
  checked_at: string;
  stale_downstream: ArtifactStaleImpactItem[];
  unaffected_count: number;
}

export interface ArtifactGraphValidationReport {
  valid: boolean;
  cycles: string[][];
  missing_dependencies: Array<{ artifact_id: string; missing_dependency_id: string }>;
  node_count: number;
  edge_count: number;
}

export interface ArtifactBlobRecord {
  content_hash: string;
  adapter: "local_cas" | "existing_project_fs";
  relative_key: string;
  absolute_path: string;
  size_bytes: number;
  mime_type: string;
  ref_count: number;
  external_protected: boolean;
  created_at: string;
  last_referenced_at: string;
}

export interface ArtifactCacheLookupInput {
  cache_key: string;
  config_hash: string;
  input_dependency_hashes: Record<string, string>;
  producer: string;
  producer_version: string;
  require_validation?: ArtifactValidationStatus[];
}

export interface ArtifactCacheLookupResult {
  hit: boolean;
  reason: string;
  artifact: UniversalArtifact | null;
  integrity_verified: boolean;
  cache_key: string;
}

export interface ArtifactCacheStats {
  total_entries: number;
  valid_entries: number;
  hits: number;
  misses: number;
  invalidations: number;
  total_cached_bytes: number;
  max_cache_bytes: number;
  scheduler_free_ram_mb: number | null;
}

export interface ArtifactAuditEvent {
  event_id: string;
  artifact_id: string;
  job_id: string;
  actor: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface StorageUsageSummary {
  total_artifacts: number;
  active_artifacts: number;
  archived_artifacts: number;
  deleted_artifacts: number;
  unique_blobs: number;
  logical_bytes: number;
  physical_dedup_bytes: number;
  dedup_savings_bytes: number;
  by_type: Record<string, number>;
  by_integrity: Record<string, number>;
  by_lifecycle: Record<string, number>;
  disk_free_bytes: number | null;
}
