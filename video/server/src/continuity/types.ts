/**
 * M23 Advanced Character & World Continuity — shared types.
 * Never fabricate visual similarity scores; vision dims → UNAVAILABLE.
 * Do not pretend 2D images are 3D continuity.
 */

export const CONTINUITY_ENGINE_VERSION = "continuity-1.0.0";
export const CONTINUITY_PACKAGE_VERSION = "1.0";

/** Honest evidence / claim provenance (aligned with M22). */
export type EvidenceStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "ESTIMATED"
  | "HYPOTHESIS"
  | "INSUFFICIENT_EVIDENCE"
  | "UNAVAILABLE";

export type ContinuityMode = "2d" | "true3d" | "mixed";
export type RelationshipKind =
  | "ally"
  | "antagonist"
  | "mentor"
  | "at_location"
  | "owns_prop"
  | "related";

export interface CharacterIdentity {
  characterId: string;
  name: string;
  aliases: string[];
  role: string;
  voiceId?: string;
  status: EvidenceStatus;
  sources: string[];
}

export interface CharacterAppearance {
  characterId: string;
  description: string;
  outfit?: string;
  palette: string[];
  distinguishingFeatures: string[];
  /** Deterministic metadata hash of text descriptors (+ optional ref bytes). */
  appearanceHash: string;
  /** Path/URL if a reference image exists — never implies vision similarity. */
  referencePath?: string;
  referenceHash?: string;
  /** Always UNAVAILABLE unless a real vision/embedding provider is wired. */
  visualSimilarityStatus: EvidenceStatus;
  visualSimilarityScore: null;
  status: EvidenceStatus;
  sources: string[];
}

export interface WorldIdentity {
  worldId: string;
  name: string;
  theme: string;
  era: string;
  tone: string;
  rules: string[];
  status: EvidenceStatus;
  sources: string[];
}

export interface LocationEntity {
  locationId: string;
  worldId: string;
  name: string;
  description: string;
  /** Optional bind to M19 layer / object ids (scene-local). */
  m19LayerIds: string[];
  m19ObjectIds: string[];
  status: EvidenceStatus;
  sources: string[];
}

export interface PropEntity {
  propId: string;
  name: string;
  description: string;
  /** Optional M13 cache key / M19 assetId bindings. */
  m13CacheKey?: string;
  m19AssetId?: string;
  ownerCharacterId?: string;
  status: EvidenceStatus;
  sources: string[];
}

export interface RelationshipEdge {
  id: string;
  fromId: string;
  toId: string;
  kind: RelationshipKind;
  note: string;
  status: EvidenceStatus;
}

export interface WorldStateSnapshot {
  worldId: string;
  episodeKey: string;
  sceneNumber: number;
  presentCharacterIds: string[];
  locationId?: string;
  activePropIds: string[];
  notes: string[];
  status: EvidenceStatus;
}

export interface CharacterBible {
  characterId: string;
  identity: CharacterIdentity;
  appearance: CharacterAppearance;
  locked: boolean;
}

export interface WorldBible {
  world: WorldIdentity;
  locations: LocationEntity[];
  props: PropEntity[];
  relationships: RelationshipEdge[];
}

export interface ContinuityFinding {
  code: string;
  severity: "info" | "warn" | "error";
  message: string;
  entityIds: string[];
  status: EvidenceStatus;
  suggestedFix?: string;
}

export interface ContinuityValidationReport {
  ok: boolean;
  findings: ContinuityFinding[];
  appearanceSimilarityStatus: EvidenceStatus;
  appearanceSimilarityScore: null;
  mode: ContinuityMode;
  honestyNote: string;
}

export interface ContinuityCorrectionResult {
  applied: boolean;
  remaps: Array<{ from: string; to: string; reason: string }>;
  promptPatches: Array<{ entityId: string; field: string; value: string }>;
  findingsResolved: string[];
  status: EvidenceStatus;
}

export interface ReferenceBinding {
  characterId?: string;
  locationId?: string;
  propId?: string;
  sceneNumber: number;
  promptFragment: string;
  m19ObjectId?: string;
  m13Hint?: string;
  status: EvidenceStatus;
}

export interface PromptContinuityHints {
  used: boolean;
  source: string;
  visualHint?: string;
  storyboardHint?: string;
  characterHint?: string;
}

export interface CharacterProfileFeed {
  name: string;
  description: string;
  outfit?: string;
  voiceId?: string;
  visualReferenceUrl?: string;
  characterId: string;
}

export interface ContinuityPackage {
  id: string;
  version: string;
  engineVersion: string;
  createdAt: string;
  seedTopic: string;
  language: string;
  mode: ContinuityMode;
  faceless: boolean;
  characters: CharacterBible[];
  worldBible: WorldBible;
  worldStates: WorldStateSnapshot[];
  references: ReferenceBinding[];
  validation: ContinuityValidationReport;
  correction?: ContinuityCorrectionResult;
  promptHints: PromptContinuityHints;
  characterProfiles: CharacterProfileFeed[];
  agentMapping: Record<string, string>;
  limitations: string[];
  spendCents: 0;
}
