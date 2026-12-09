/**
 * M6.5 — Universal Knowledge Traceability Engine Core (Phases B–K).
 *
 * Unifies:
 * - Typed 18-entity / 15-relation Knowledge Graph (Phase B)
 * - Source, Evidence & Claim Provenance with zero invented citations (Phase C)
 * - Many-to-Many 11-stage Claim-to-Video Traceability Mappings (Phase D)
 * - Script, Storyboard/Scene, M4.2/M4.4 Visual & MP4 Temporal Traceability (Phases E–H)
 * - Contradiction Detection & M6.4-integrated Claim-Change Impact Analysis (Phase I)
 * - Immutable Knowledge Versioning & Historical Video Reconstruction (Phase J)
 * - Configurable Scientific Review Gates (Phase K)
 */
import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import type { DomainId } from "../domains/types.js";
import { authorizeM6JobAccess } from "../m6/securityGuard.js";
import type { UniversalArtifactRegistry } from "../m64/registry.js";
import type { AuthUser } from "../security/authMiddleware.js";
import {
  analyzeSceneTraces,
  analyzeScriptSegments,
  detectKnowledgeContradictions,
  validateDomainVisualization,
  validateTemporalTraceability,
} from "./analyzers.js";
import { ensureM65Schema, runM65Tx } from "./dbAdapter.js";
import { evaluateScientificGate } from "./scientificGate.js";
import {
  M65_ENTITY_TYPES,
  M65_RELATION_TYPES,
  M65_SOURCE_TYPES,
  M65_VERIFICATION_STATUSES,
  type M65Claim,
  type M65ClaimImpactReport,
  type M65ContradictionFinding,
  type M65Entity,
  type M65EntityType,
  type M65Evidence,
  type M65KnowledgeVersionRecord,
  type M65Relation,
  type M65RelationType,
  type M65SceneTrace,
  type M65ScientificGateConfig,
  type M65ScientificGateResult,
  type M65ScriptSegment,
  type M65Source,
  type M65SourceType,
  type M65TimelineInterval,
  type M65TraceMapping,
  type M65TraceStage,
  type M65VerificationStatus,
  type M65VideoKnowledgeSnapshot,
  type M65VisualValidation,
} from "./types.js";

const ENTITY_TYPE_SET = new Set<string>(M65_ENTITY_TYPES);
const RELATION_TYPE_SET = new Set<string>(M65_RELATION_TYPES);
const SOURCE_TYPE_SET = new Set<string>(M65_SOURCE_TYPES);
const VERIFICATION_SET = new Set<string>(M65_VERIFICATION_STATUSES);

export interface UniversalKnowledgeTraceabilityOptions {
  db?: DatabaseSync;
  dbPath?: string;
  artifactRegistry?: UniversalArtifactRegistry;
}

export class UniversalKnowledgeTraceabilityEngine {
  public readonly db: DatabaseSync;
  private readonly artifactRegistry?: UniversalArtifactRegistry;

  constructor(opts?: UniversalKnowledgeTraceabilityOptions) {
    this.db = opts?.db ?? getDb(opts?.dbPath);
    ensureM65Schema(this.db);
    this.artifactRegistry = opts?.artifactRegistry;
  }

  private recordVersion(opts: {
    record_kind: M65KnowledgeVersionRecord["record_kind"];
    target_id: string;
    previous_version: number | null;
    new_version: number;
    reason: string;
    supporting_evidence_ids?: string[];
    actor: string;
    affected_artifact_ids?: string[];
    snapshot: Record<string, unknown>;
  }): M65KnowledgeVersionRecord {
    const id = `kver-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO m65_knowledge_versions
         (version_record_id, record_kind, target_id, previous_version, new_version, reason,
          supporting_evidence_ids_json, actor, affected_artifact_ids_json, snapshot_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        opts.record_kind,
        opts.target_id,
        opts.previous_version,
        opts.new_version,
        opts.reason,
        JSON.stringify(opts.supporting_evidence_ids ?? []),
        opts.actor,
        JSON.stringify(opts.affected_artifact_ids ?? []),
        JSON.stringify(opts.snapshot),
        now
      );
    return {
      version_record_id: id,
      record_kind: opts.record_kind,
      target_id: opts.target_id,
      previous_version: opts.previous_version,
      new_version: opts.new_version,
      reason: opts.reason,
      supporting_evidence_ids: opts.supporting_evidence_ids ?? [],
      actor: opts.actor,
      affected_artifact_ids: opts.affected_artifact_ids ?? [],
      snapshot_json: opts.snapshot,
      created_at: now,
    };
  }

  // ── Phase B: Typed Knowledge Graph Entities & Relations ───────────────────

  createEntity(input: {
    id?: string;
    entity_type: M65EntityType;
    canonical_name: string;
    description: string;
    domain: string;
    provenance: string;
    verification_status?: M65VerificationStatus;
    metadata?: Record<string, unknown>;
    actor?: string;
  }): M65Entity {
    if (!ENTITY_TYPE_SET.has(input.entity_type)) {
      throw new Error(`Invalid M6.5 entity_type: ${String(input.entity_type)}`);
    }
    const verStatus = input.verification_status ?? "UNVERIFIED";
    if (!VERIFICATION_SET.has(verStatus)) {
      throw new Error(`Invalid verification_status: ${String(verStatus)}`);
    }
    return runM65Tx(this.db, () => {
      const id = input.id ?? `ent-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const now = new Date().toISOString();
      const entity: M65Entity = {
        id,
        entity_type: input.entity_type,
        canonical_name: input.canonical_name.trim(),
        description: input.description.trim(),
        domain: input.domain.trim(),
        version: 1,
        provenance: input.provenance.trim(),
        verification_status: verStatus,
        metadata: input.metadata ?? {},
        created_at: now,
        updated_at: now,
      };
      this.db
        .prepare(
          `INSERT INTO m65_entities
           (id, entity_type, canonical_name, description, domain, version, provenance, verification_status, metadata_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`
        )
        .run(
          entity.id,
          entity.entity_type,
          entity.canonical_name,
          entity.description,
          entity.domain,
          entity.provenance,
          entity.verification_status,
          JSON.stringify(entity.metadata),
          now,
          now
        );
      this.recordVersion({
        record_kind: "ENTITY",
        target_id: entity.id,
        previous_version: null,
        new_version: 1,
        reason: "Initial entity creation",
        actor: input.actor ?? "system",
        snapshot: entity as unknown as Record<string, unknown>,
      });
      return entity;
    });
  }

  getEntity(id: string): M65Entity | null {
    const r = this.db.prepare(`SELECT * FROM m65_entities WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      entity_type: String(r.entity_type) as M65EntityType,
      canonical_name: String(r.canonical_name),
      description: String(r.description),
      domain: String(r.domain),
      version: Number(r.version),
      provenance: String(r.provenance),
      verification_status: String(r.verification_status) as M65VerificationStatus,
      metadata: JSON.parse(String(r.metadata_json || "{}")),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  }

  listEntities(filter?: { entity_type?: M65EntityType; domain?: string; search?: string }): M65Entity[] {
    const where: string[] = [];
    const params: string[] = [];
    if (filter?.entity_type) {
      where.push("entity_type = ?");
      params.push(filter.entity_type);
    }
    if (filter?.domain) {
      where.push("domain = ?");
      params.push(filter.domain);
    }
    if (filter?.search?.trim()) {
      const q = `%${filter.search.trim()}%`;
      where.push("(canonical_name LIKE ? OR description LIKE ?)");
      params.push(q, q);
    }
    const sql = `SELECT * FROM m65_entities ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC`;
    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      entity_type: String(r.entity_type) as M65EntityType,
      canonical_name: String(r.canonical_name),
      description: String(r.description),
      domain: String(r.domain),
      version: Number(r.version),
      provenance: String(r.provenance),
      verification_status: String(r.verification_status) as M65VerificationStatus,
      metadata: JSON.parse(String(r.metadata_json || "{}")),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  updateEntityVersion(
    entityId: string,
    patch: { description?: string; verification_status?: M65VerificationStatus; metadata?: Record<string, unknown> },
    opts: { reason: string; supporting_evidence_ids?: string[]; actor: string; affected_artifact_ids?: string[] }
  ): M65Entity {
    return runM65Tx(this.db, () => {
      const cur = this.getEntity(entityId);
      if (!cur) throw new Error(`Entity not found: ${entityId}`);
      const nextVer = cur.version + 1;
      const now = new Date().toISOString();
      const updated: M65Entity = {
        ...cur,
        description: patch.description ?? cur.description,
        verification_status: patch.verification_status ?? cur.verification_status,
        metadata: patch.metadata ? { ...cur.metadata, ...patch.metadata } : cur.metadata,
        version: nextVer,
        updated_at: now,
      };
      this.db
        .prepare(
          `UPDATE m65_entities SET description = ?, verification_status = ?, metadata_json = ?, version = ?, updated_at = ? WHERE id = ?`
        )
        .run(updated.description, updated.verification_status, JSON.stringify(updated.metadata), nextVer, now, entityId);

      this.recordVersion({
        record_kind: "ENTITY",
        target_id: entityId,
        previous_version: cur.version,
        new_version: nextVer,
        reason: opts.reason,
        supporting_evidence_ids: opts.supporting_evidence_ids,
        actor: opts.actor,
        affected_artifact_ids: opts.affected_artifact_ids,
        snapshot: updated as unknown as Record<string, unknown>,
      });
      return updated;
    });
  }

  createRelation(input: {
    source_entity_id: string;
    target_entity_id: string;
    relation_type: M65RelationType;
    evidence_references?: string[];
    evidence_strength?: number;
    verification_status?: M65VerificationStatus;
    provenance: string;
    actor?: string;
  }): M65Relation {
    if (!RELATION_TYPE_SET.has(input.relation_type)) {
      throw new Error(`Invalid M6.5 relation_type: ${String(input.relation_type)}`);
    }
    if (input.source_entity_id === input.target_entity_id) {
      throw new Error("Self-referential relation rejected");
    }
    if (!this.getEntity(input.source_entity_id) || !this.getEntity(input.target_entity_id)) {
      throw new Error(`Relation endpoints must exist: ${input.source_entity_id} -> ${input.target_entity_id}`);
    }
    const evRefs = input.evidence_references ?? [];
    const requestedStatus = input.verification_status ?? (evRefs.length > 0 ? "PARTIALLY_VERIFIED" : "UNVERIFIED");
    // Cannot claim VERIFIED on an evidentiary relation without evidence references!
    if (
      requestedStatus === "VERIFIED" &&
      (input.relation_type === "CAUSES" || input.relation_type === "SUPPORTS" || input.relation_type === "CONTRADICTS") &&
      evRefs.length === 0
    ) {
      throw new Error(`Cannot mark ${input.relation_type} relation VERIFIED with zero evidence references`);
    }

    return runM65Tx(this.db, () => {
      const id = `rel-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const now = new Date().toISOString();
      const rel: M65Relation = {
        id,
        source_entity_id: input.source_entity_id,
        target_entity_id: input.target_entity_id,
        relation_type: input.relation_type,
        evidence_references: evRefs,
        evidence_strength: Math.max(0, Math.min(1, Number(input.evidence_strength ?? (evRefs.length > 0 ? 0.7 : 0)))),
        verification_status: requestedStatus,
        provenance: input.provenance,
        version: 1,
        created_at: now,
        updated_at: now,
      };
      this.db
        .prepare(
          `INSERT INTO m65_relations
           (id, source_entity_id, target_entity_id, relation_type, evidence_references_json, evidence_strength, verification_status, provenance, version, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
        )
        .run(
          rel.id,
          rel.source_entity_id,
          rel.target_entity_id,
          rel.relation_type,
          JSON.stringify(rel.evidence_references),
          rel.evidence_strength,
          rel.verification_status,
          rel.provenance,
          now,
          now
        );
      this.recordVersion({
        record_kind: "RELATION",
        target_id: rel.id,
        previous_version: null,
        new_version: 1,
        reason: "Initial relation creation",
        supporting_evidence_ids: evRefs,
        actor: input.actor ?? "system",
        snapshot: rel as unknown as Record<string, unknown>,
      });
      return rel;
    });
  }

  listRelations(entityId?: string): M65Relation[] {
    const rows = entityId
      ? (this.db
          .prepare(`SELECT * FROM m65_relations WHERE source_entity_id = ? OR target_entity_id = ? ORDER BY created_at DESC`)
          .all(entityId, entityId) as Array<Record<string, unknown>>)
      : (this.db.prepare(`SELECT * FROM m65_relations ORDER BY created_at DESC`).all() as Array<Record<string, unknown>>);
    return rows.map((r) => ({
      id: String(r.id),
      source_entity_id: String(r.source_entity_id),
      target_entity_id: String(r.target_entity_id),
      relation_type: String(r.relation_type) as M65RelationType,
      evidence_references: JSON.parse(String(r.evidence_references_json || "[]")),
      evidence_strength: Number(r.evidence_strength),
      verification_status: String(r.verification_status) as M65VerificationStatus,
      provenance: String(r.provenance),
      version: Number(r.version),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  // ── Phase C: Source, Evidence & Claim Provenance ──────────────────────────

  registerSource(input: {
    id?: string;
    title: string;
    author_or_org?: string | null;
    publication_date?: string | null;
    location_ref: string;
    source_type: M65SourceType;
    relevant_location?: string;
    reliability_assessment?: M65Source["reliability_assessment"];
    content_hash?: string | null;
    consulted: boolean;
  }): M65Source {
    if (!SOURCE_TYPE_SET.has(input.source_type)) {
      throw new Error(`Invalid M6.5 source_type: ${String(input.source_type)}`);
    }
    if (!input.title.trim() || !input.location_ref.trim()) {
      throw new Error("Source title and location_ref are required");
    }
    const id = input.id ?? `src-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();
    const src: M65Source = {
      id,
      title: input.title.trim(),
      author_or_org: input.author_or_org ?? null,
      publication_date: input.publication_date ?? null,
      location_ref: input.location_ref.trim(),
      source_type: input.source_type,
      access_timestamp: now,
      relevant_location: input.relevant_location ?? "",
      reliability_assessment: input.reliability_assessment ?? "UNASSESSED",
      content_hash: input.content_hash ?? null,
      consulted: Boolean(input.consulted),
      created_at: now,
    };
    this.db
      .prepare(
        `INSERT INTO m65_sources
         (id, title, author_or_org, publication_date, location_ref, source_type, access_timestamp, relevant_location, reliability_assessment, content_hash, consulted, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        src.id,
        src.title,
        src.author_or_org,
        src.publication_date,
        src.location_ref,
        src.source_type,
        src.access_timestamp,
        src.relevant_location,
        src.reliability_assessment,
        src.content_hash,
        src.consulted ? 1 : 0,
        now
      );
    return src;
  }

  getSource(id: string): M65Source | null {
    const r = this.db.prepare(`SELECT * FROM m65_sources WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      title: String(r.title),
      author_or_org: r.author_or_org ? String(r.author_or_org) : null,
      publication_date: r.publication_date ? String(r.publication_date) : null,
      location_ref: String(r.location_ref),
      source_type: String(r.source_type) as M65SourceType,
      access_timestamp: String(r.access_timestamp),
      relevant_location: String(r.relevant_location ?? ""),
      reliability_assessment: String(r.reliability_assessment) as M65Source["reliability_assessment"],
      content_hash: r.content_hash ? String(r.content_hash) : null,
      consulted: Number(r.consulted) === 1,
      created_at: String(r.created_at),
    };
  }

  listSources(): M65Source[] {
    const rows = this.db.prepare(`SELECT * FROM m65_sources ORDER BY created_at DESC`).all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      author_or_org: r.author_or_org ? String(r.author_or_org) : null,
      publication_date: r.publication_date ? String(r.publication_date) : null,
      location_ref: String(r.location_ref),
      source_type: String(r.source_type) as M65SourceType,
      access_timestamp: String(r.access_timestamp),
      relevant_location: String(r.relevant_location ?? ""),
      reliability_assessment: String(r.reliability_assessment) as M65Source["reliability_assessment"],
      content_hash: r.content_hash ? String(r.content_hash) : null,
      consulted: Number(r.consulted) === 1,
      created_at: String(r.created_at),
    }));
  }

  registerEvidence(input: {
    id?: string;
    source_id: string;
    source_location: string;
    finding: string;
    evidence_type: M65Evidence["evidence_type"];
    supporting_claim_ids?: string[];
    contradicting_claim_ids?: string[];
    verification_status?: M65VerificationStatus;
    actor?: string;
  }): M65Evidence {
    const source = this.getSource(input.source_id);
    if (!source) {
      throw new Error(`Cannot register evidence for missing source_id: ${input.source_id}`);
    }
    // Unconsulted or unverified sources cannot auto-verify evidence
    let status = input.verification_status ?? "UNVERIFIED";
    if (status === "VERIFIED" && (!source.consulted || source.source_type === "UNVERIFIED_MATERIAL")) {
      throw new Error(`Cannot mark evidence VERIFIED when source ${source.id} is unconsulted or UNVERIFIED_MATERIAL`);
    }
    return runM65Tx(this.db, () => {
      const id = input.id ?? `ev-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const now = new Date().toISOString();
      const ev: M65Evidence = {
        id,
        source_id: input.source_id,
        source_location: input.source_location,
        finding: input.finding,
        evidence_type: input.evidence_type,
        supporting_claim_ids: input.supporting_claim_ids ?? [],
        contradicting_claim_ids: input.contradicting_claim_ids ?? [],
        verification_status: status,
        version: 1,
        collected_at: now,
        updated_at: now,
      };
      this.db
        .prepare(
          `INSERT INTO m65_evidence
           (id, source_id, source_location, finding, evidence_type, supporting_claim_ids_json, contradicting_claim_ids_json, verification_status, version, collected_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
        )
        .run(
          ev.id,
          ev.source_id,
          ev.source_location,
          ev.finding,
          ev.evidence_type,
          JSON.stringify(ev.supporting_claim_ids),
          JSON.stringify(ev.contradicting_claim_ids),
          ev.verification_status,
          now,
          now
        );
      this.recordVersion({
        record_kind: "EVIDENCE",
        target_id: ev.id,
        previous_version: null,
        new_version: 1,
        reason: "Initial evidence collection",
        actor: input.actor ?? "system",
        snapshot: ev as unknown as Record<string, unknown>,
      });
      return ev;
    });
  }

  listEvidence(): M65Evidence[] {
    const rows = this.db.prepare(`SELECT * FROM m65_evidence ORDER BY collected_at DESC`).all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      source_id: String(r.source_id),
      source_location: String(r.source_location),
      finding: String(r.finding),
      evidence_type: String(r.evidence_type) as M65Evidence["evidence_type"],
      supporting_claim_ids: JSON.parse(String(r.supporting_claim_ids_json || "[]")),
      contradicting_claim_ids: JSON.parse(String(r.contradicting_claim_ids_json || "[]")),
      verification_status: String(r.verification_status) as M65VerificationStatus,
      version: Number(r.version),
      collected_at: String(r.collected_at),
      updated_at: String(r.updated_at),
    }));
  }

  registerClaim(input: {
    id?: string;
    claim_text: string;
    canonical_concept: string;
    claim_type: M65Claim["claim_type"];
    domain: string;
    critical?: boolean;
    source_references?: string[];
    evidence_references?: string[];
    verification_status?: M65VerificationStatus;
    verification_method?: string;
    limitations?: string[];
    contradictory_claim_ids?: string[];
    actor?: string;
  }): M65Claim {
    const srcRefs = input.source_references ?? [];
    const evRefs = input.evidence_references ?? [];

    // Validate all referenced sources exist
    for (const sid of srcRefs) {
      if (!this.getSource(sid)) {
        throw new Error(`Claim references non-existent source_id: ${sid}`);
      }
    }

    // Source existence alone does NOT verify a claim — verified evidence records are required!
    const evMap = new Map(this.listEvidence().map((e) => [e.id, e]));
    let status = input.verification_status ?? "UNVERIFIED";
    if (status === "VERIFIED") {
      const hasVerifiedEv = evRefs.some((eid) => {
        const ev = evMap.get(eid);
        return ev && (ev.verification_status === "VERIFIED" || ev.verification_status === "PARTIALLY_VERIFIED");
      });
      if (!hasVerifiedEv) {
        throw new Error(
          `Refusing VERIFIED claim status: source existence alone does not verify a claim; at least one verified evidence record is required`
        );
      }
    }

    return runM65Tx(this.db, () => {
      const id = input.id ?? `clm-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const now = new Date().toISOString();
      const claim: M65Claim = {
        id,
        claim_text: input.claim_text.trim(),
        canonical_concept: input.canonical_concept.trim(),
        claim_type: input.claim_type,
        domain: input.domain.trim(),
        critical: input.critical !== false,
        source_references: srcRefs,
        evidence_references: evRefs,
        verification_status: status,
        verification_method: input.verification_method ?? (evRefs.length > 0 ? "evidence_audit" : "unverified"),
        limitations: input.limitations ?? [],
        contradictory_claim_ids: input.contradictory_claim_ids ?? [],
        version: 1,
        last_verified_at: status === "VERIFIED" || status === "PARTIALLY_VERIFIED" ? now : null,
        created_at: now,
        updated_at: now,
      };
      this.db
        .prepare(
          `INSERT INTO m65_claims
           (id, claim_text, canonical_concept, claim_type, domain, critical, source_references_json, evidence_references_json,
            verification_status, verification_method, limitations_json, contradictory_claim_ids_json, version, last_verified_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
        )
        .run(
          claim.id,
          claim.claim_text,
          claim.canonical_concept,
          claim.claim_type,
          claim.domain,
          claim.critical ? 1 : 0,
          JSON.stringify(claim.source_references),
          JSON.stringify(claim.evidence_references),
          claim.verification_status,
          claim.verification_method,
          JSON.stringify(claim.limitations),
          JSON.stringify(claim.contradictory_claim_ids),
          claim.last_verified_at,
          now,
          now
        );
      this.recordVersion({
        record_kind: "CLAIM",
        target_id: claim.id,
        previous_version: null,
        new_version: 1,
        reason: "Initial claim registration",
        supporting_evidence_ids: evRefs,
        actor: input.actor ?? "system",
        snapshot: claim as unknown as Record<string, unknown>,
      });
      return claim;
    });
  }

  getClaim(id: string): M65Claim | null {
    const r = this.db.prepare(`SELECT * FROM m65_claims WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      claim_text: String(r.claim_text),
      canonical_concept: String(r.canonical_concept),
      claim_type: String(r.claim_type) as M65Claim["claim_type"],
      domain: String(r.domain),
      critical: Number(r.critical) === 1,
      source_references: JSON.parse(String(r.source_references_json || "[]")),
      evidence_references: JSON.parse(String(r.evidence_references_json || "[]")),
      verification_status: String(r.verification_status) as M65VerificationStatus,
      verification_method: String(r.verification_method),
      limitations: JSON.parse(String(r.limitations_json || "[]")),
      contradictory_claim_ids: JSON.parse(String(r.contradictory_claim_ids_json || "[]")),
      version: Number(r.version),
      last_verified_at: r.last_verified_at ? String(r.last_verified_at) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  }

  listClaims(filter?: { domain?: string; concept?: string; search?: string }): M65Claim[] {
    const where: string[] = [];
    const params: string[] = [];
    if (filter?.domain) {
      where.push("domain = ?");
      params.push(filter.domain);
    }
    if (filter?.concept) {
      where.push("canonical_concept LIKE ?");
      params.push(`%${filter.concept}%`);
    }
    if (filter?.search?.trim()) {
      const q = `%${filter.search.trim()}%`;
      where.push("(claim_text LIKE ? OR canonical_concept LIKE ?)");
      params.push(q, q);
    }
    const rows = this.db
      .prepare(`SELECT * FROM m65_claims ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC`)
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      claim_text: String(r.claim_text),
      canonical_concept: String(r.canonical_concept),
      claim_type: String(r.claim_type) as M65Claim["claim_type"],
      domain: String(r.domain),
      critical: Number(r.critical) === 1,
      source_references: JSON.parse(String(r.source_references_json || "[]")),
      evidence_references: JSON.parse(String(r.evidence_references_json || "[]")),
      verification_status: String(r.verification_status) as M65VerificationStatus,
      verification_method: String(r.verification_method),
      limitations: JSON.parse(String(r.limitations_json || "[]")),
      contradictory_claim_ids: JSON.parse(String(r.contradictory_claim_ids_json || "[]")),
      version: Number(r.version),
      last_verified_at: r.last_verified_at ? String(r.last_verified_at) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  /**
   * Immutable claim update (Phase J) + automatic impact report (Phase I).
   * Never silently rewrites history; never auto-deletes/rewrites dependent artifacts.
   */
  updateClaimVersion(
    claimId: string,
    patch: {
      claim_text?: string;
      verification_status?: M65VerificationStatus;
      evidence_references?: string[];
      limitations?: string[];
      contradictory_claim_ids?: string[];
    },
    opts: { reason: string; supporting_evidence_ids?: string[]; actor: string }
  ): { claim: M65Claim; impact: M65ClaimImpactReport } {
    return runM65Tx(this.db, () => {
      const cur = this.getClaim(claimId);
      if (!cur) throw new Error(`Claim not found: ${claimId}`);

      const nextVer = cur.version + 1;
      const now = new Date().toISOString();
      const updated: M65Claim = {
        ...cur,
        claim_text: patch.claim_text ?? cur.claim_text,
        verification_status: patch.verification_status ?? cur.verification_status,
        evidence_references: patch.evidence_references ?? cur.evidence_references,
        limitations: patch.limitations ?? cur.limitations,
        contradictory_claim_ids: patch.contradictory_claim_ids ?? cur.contradictory_claim_ids,
        version: nextVer,
        last_verified_at:
          patch.verification_status === "VERIFIED" || patch.verification_status === "PARTIALLY_VERIFIED"
            ? now
            : cur.last_verified_at,
        updated_at: now,
      };

      this.db
        .prepare(
          `UPDATE m65_claims
           SET claim_text = ?, verification_status = ?, evidence_references_json = ?, limitations_json = ?,
               contradictory_claim_ids_json = ?, version = ?, last_verified_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          updated.claim_text,
          updated.verification_status,
          JSON.stringify(updated.evidence_references),
          JSON.stringify(updated.limitations),
          JSON.stringify(updated.contradictory_claim_ids),
          nextVer,
          updated.last_verified_at,
          now,
          claimId
        );

      const impact = this.analyzeClaimChangeImpact(claimId, cur.version, nextVer);

      this.recordVersion({
        record_kind: "CLAIM",
        target_id: claimId,
        previous_version: cur.version,
        new_version: nextVer,
        reason: opts.reason,
        supporting_evidence_ids: opts.supporting_evidence_ids ?? updated.evidence_references,
        actor: opts.actor,
        affected_artifact_ids: impact.stale_artifact_ids,
        snapshot: updated as unknown as Record<string, unknown>,
      });

      return { claim: updated, impact };
    });
  }

  getVersionHistory(recordKind: M65KnowledgeVersionRecord["record_kind"], targetId: string): M65KnowledgeVersionRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM m65_knowledge_versions WHERE record_kind = ? AND target_id = ? ORDER BY new_version ASC`
      )
      .all(recordKind, targetId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      version_record_id: String(r.version_record_id),
      record_kind: String(r.record_kind) as M65KnowledgeVersionRecord["record_kind"],
      target_id: String(r.target_id),
      previous_version: r.previous_version !== null && r.previous_version !== undefined ? Number(r.previous_version) : null,
      new_version: Number(r.new_version),
      reason: String(r.reason),
      supporting_evidence_ids: JSON.parse(String(r.supporting_evidence_ids_json || "[]")),
      actor: String(r.actor),
      affected_artifact_ids: JSON.parse(String(r.affected_artifact_ids_json || "[]")),
      snapshot_json: JSON.parse(String(r.snapshot_json || "{}")),
      created_at: String(r.created_at),
    }));
  }

  // ── Phase D: Many-to-Many Claim-to-Video Mappings ─────────────────────────

  addTraceMapping(input: {
    source_entity_id: string;
    source_stage: M65TraceStage;
    target_entity_id: string;
    target_stage: M65TraceStage;
    mapping_type: string;
    supporting_evidence_ids?: string[];
    verification_status?: M65VerificationStatus;
    job_id: string;
    owner_id: string;
    workflow_execution_id?: string | null;
    artifact_id?: string | null;
    scene_id?: string | null;
    time_start_sec?: number | null;
    time_end_sec?: number | null;
  }): M65TraceMapping {
    if (input.artifact_id && this.artifactRegistry) {
      const art = this.artifactRegistry.getArtifact(input.artifact_id);
      if (!art) {
        throw new Error(`Broken artifact_id reference in trace mapping: ${input.artifact_id}`);
      }
    }
    const id = `tmap-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();
    const mapping: M65TraceMapping = {
      id,
      source_entity_id: input.source_entity_id,
      source_stage: input.source_stage,
      target_entity_id: input.target_entity_id,
      target_stage: input.target_stage,
      mapping_type: input.mapping_type,
      supporting_evidence_ids: input.supporting_evidence_ids ?? [],
      verification_status: input.verification_status ?? "PARTIALLY_VERIFIED",
      job_id: input.job_id,
      owner_id: input.owner_id,
      workflow_execution_id: input.workflow_execution_id ?? null,
      artifact_id: input.artifact_id ?? null,
      scene_id: input.scene_id ?? null,
      time_start_sec: input.time_start_sec ?? null,
      time_end_sec: input.time_end_sec ?? null,
      created_at: now,
    };
    this.db
      .prepare(
        `INSERT INTO m65_trace_mappings
         (id, source_entity_id, source_stage, target_entity_id, target_stage, mapping_type,
          supporting_evidence_ids_json, verification_status, job_id, owner_id, workflow_execution_id,
          artifact_id, scene_id, time_start_sec, time_end_sec, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        mapping.id,
        mapping.source_entity_id,
        mapping.source_stage,
        mapping.target_entity_id,
        mapping.target_stage,
        mapping.mapping_type,
        JSON.stringify(mapping.supporting_evidence_ids),
        mapping.verification_status,
        mapping.job_id,
        mapping.owner_id,
        mapping.workflow_execution_id,
        mapping.artifact_id,
        mapping.scene_id,
        mapping.time_start_sec,
        mapping.time_end_sec,
        now
      );
    return mapping;
  }

  listTraceMappings(filter?: { job_id?: string; source_entity_id?: string; target_entity_id?: string; scene_id?: string; artifact_id?: string }): M65TraceMapping[] {
    const where: string[] = [];
    const params: string[] = [];
    if (filter?.job_id) {
      where.push("job_id = ?");
      params.push(filter.job_id);
    }
    if (filter?.source_entity_id) {
      where.push("source_entity_id = ?");
      params.push(filter.source_entity_id);
    }
    if (filter?.target_entity_id) {
      where.push("target_entity_id = ?");
      params.push(filter.target_entity_id);
    }
    if (filter?.scene_id) {
      where.push("scene_id = ?");
      params.push(filter.scene_id);
    }
    if (filter?.artifact_id) {
      where.push("artifact_id = ?");
      params.push(filter.artifact_id);
    }
    const rows = this.db
      .prepare(`SELECT * FROM m65_trace_mappings ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at ASC`)
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      source_entity_id: String(r.source_entity_id),
      source_stage: String(r.source_stage) as M65TraceStage,
      target_entity_id: String(r.target_entity_id),
      target_stage: String(r.target_stage) as M65TraceStage,
      mapping_type: String(r.mapping_type),
      supporting_evidence_ids: JSON.parse(String(r.supporting_evidence_ids_json || "[]")),
      verification_status: String(r.verification_status) as M65VerificationStatus,
      job_id: String(r.job_id),
      owner_id: String(r.owner_id),
      workflow_execution_id: r.workflow_execution_id ? String(r.workflow_execution_id) : null,
      artifact_id: r.artifact_id ? String(r.artifact_id) : null,
      scene_id: r.scene_id ? String(r.scene_id) : null,
      time_start_sec: r.time_start_sec !== null && r.time_start_sec !== undefined ? Number(r.time_start_sec) : null,
      time_end_sec: r.time_end_sec !== null && r.time_end_sec !== undefined ? Number(r.time_end_sec) : null,
      created_at: String(r.created_at),
    }));
  }

  // ── Phases E, F, G, H Persistence Helpers ─────────────────────────────────

  saveScriptSegments(segments: M65ScriptSegment[]): void {
    runM65Tx(this.db, () => {
      const now = new Date().toISOString();
      const stmt = this.db.prepare(
        `INSERT OR REPLACE INTO m65_script_segments (segment_id, job_id, owner_id, order_index, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const s of segments) {
        stmt.run(s.segment_id, s.job_id, s.owner_id, s.order_index, JSON.stringify(s), now);
      }
    });
  }

  listScriptSegments(jobId: string): M65ScriptSegment[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM m65_script_segments WHERE job_id = ? ORDER BY order_index ASC`)
      .all(jobId) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as M65ScriptSegment);
  }

  saveSceneTraces(scenes: M65SceneTrace[]): void {
    runM65Tx(this.db, () => {
      const now = new Date().toISOString();
      const stmt = this.db.prepare(
        `INSERT OR REPLACE INTO m65_scene_traces (scene_id, job_id, owner_id, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const sc of scenes) {
        stmt.run(sc.scene_id, sc.job_id, sc.owner_id, JSON.stringify(sc), now);
      }
    });
  }

  listSceneTraces(jobId: string): M65SceneTrace[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM m65_scene_traces WHERE job_id = ? ORDER BY created_at ASC`)
      .all(jobId) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as M65SceneTrace);
  }

  runAndSaveVisualValidation(opts: {
    jobId: string;
    sceneId?: string | null;
    domainId: DomainId;
    topic: string;
    durationSec?: number;
  }): M65VisualValidation {
    const val = validateDomainVisualization(opts);
    this.db
      .prepare(
        `INSERT INTO m65_visual_validations (validation_id, job_id, scene_id, domain_id, concept_id, payload_json, validated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(val.validation_id, val.job_id, val.scene_id, val.domain_id, val.concept_id, JSON.stringify(val), val.validated_at);
    return val;
  }

  listVisualValidations(jobId: string): M65VisualValidation[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM m65_visual_validations WHERE job_id = ? ORDER BY validated_at DESC`)
      .all(jobId) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as M65VisualValidation);
  }

  saveTimelineIntervals(intervals: M65TimelineInterval[]): void {
    runM65Tx(this.db, () => {
      const now = new Date().toISOString();
      const stmt = this.db.prepare(
        `INSERT OR REPLACE INTO m65_timeline_intervals (interval_id, job_id, video_artifact_id, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const iv of intervals) {
        stmt.run(iv.interval_id, iv.job_id, iv.video_artifact_id, JSON.stringify(iv), now);
      }
    });
  }

  listTimelineIntervals(jobId: string): M65TimelineInterval[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM m65_timeline_intervals WHERE job_id = ? ORDER BY created_at ASC`)
      .all(jobId) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as M65TimelineInterval);
  }

  // ── Phase I: Claim-Change Impact Analysis (M6.4 Integrated) ───────────────

  analyzeClaimChangeImpact(claimId: string, prevVersion: number, newVersion: number): M65ClaimImpactReport {
    const allMappings = this.listTraceMappings();
    const adj = new Map<string, M65TraceMapping[]>();
    for (const m of allMappings) {
      const list = adj.get(m.source_entity_id) ?? [];
      list.push(m);
      adj.set(m.source_entity_id, list);
    }

    const explanations = new Set<string>();
    const scripts = new Set<string>();
    const storyboards = new Set<string>();
    const scenes = new Set<string>();
    const visuals = new Set<string>();
    const videos = new Set<string>();
    const artifactIds = new Set<string>();

    // BFS downstream from changed claim across all trace mapping stages
    const visited = new Set<string>([claimId]);
    const queue = [claimId];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const m of adj.get(cur) ?? []) {
        if (m.artifact_id) artifactIds.add(m.artifact_id);
        if (m.scene_id) scenes.add(m.scene_id);
        if (m.target_stage === "EXPLANATION") explanations.add(m.target_entity_id);
        if (m.target_stage === "SCRIPT_SEGMENT") scripts.add(m.target_entity_id);
        if (m.target_stage === "STORYBOARD_PANEL") storyboards.add(m.target_entity_id);
        if (m.target_stage === "SCENE") scenes.add(m.target_entity_id);
        if (m.target_stage === "VISUAL_ELEMENT" || m.target_stage === "ANIMATION_EVENT") visuals.add(m.target_entity_id);
        if (m.target_stage === "FINAL_VIDEO_TIMECODE") videos.add(m.artifact_id ?? m.target_entity_id);
        if (!visited.has(m.target_entity_id)) {
          visited.add(m.target_entity_id);
          queue.push(m.target_entity_id);
        }
      }
    }

    // Also inspect script segments and scene traces directly citing claimId
    const segRows = this.db.prepare(`SELECT payload_json FROM m65_script_segments`).all() as Array<{ payload_json: string }>;
    for (const r of segRows) {
      const s = JSON.parse(r.payload_json) as M65ScriptSegment;
      if (s.claim_ids.includes(claimId)) scripts.add(s.segment_id);
    }
    const scRows = this.db.prepare(`SELECT payload_json FROM m65_scene_traces`).all() as Array<{ payload_json: string }>;
    for (const r of scRows) {
      const sc = JSON.parse(r.payload_json) as M65SceneTrace;
      if (sc.claim_ids.includes(claimId)) {
        scenes.add(sc.scene_id);
        storyboards.add(sc.storyboard_panel_id);
      }
    }

    // Integrate with M6.4 UniversalArtifactRegistry dependency graph to find transitive stale artifacts
    if (this.artifactRegistry) {
      for (const aid of Array.from(artifactIds)) {
        const art = this.artifactRegistry.getArtifact(aid);
        if (art) {
          const downstream = this.artifactRegistry.analyzeStaleDownstream(aid);
          for (const st of downstream.stale_downstream) {
            artifactIds.add(st.artifact_id);
            if (st.type === "FINAL_VIDEO") videos.add(st.artifact_id);
          }
        }
      }
    }

    return {
      changed_claim_id: claimId,
      previous_version: prevVersion,
      new_version: newVersion,
      generated_at: new Date().toISOString(),
      dependent_explanations: Array.from(explanations),
      dependent_script_segments: Array.from(scripts),
      dependent_storyboard_panels: Array.from(storyboards),
      dependent_scenes: Array.from(scenes),
      dependent_visualizations: Array.from(visuals),
      affected_video_versions: Array.from(videos),
      stale_artifact_ids: Array.from(artifactIds),
      auto_modified_artifacts: false,
    };
  }

  // ── Phase J: Historical Video Knowledge Reconstruction ────────────────────

  captureVideoKnowledgeSnapshot(opts: {
    jobId: string;
    videoArtifactId?: string | null;
    videoSha256?: string | null;
    topic: string;
    domain: string;
  }): M65VideoKnowledgeSnapshot {
    const entities = this.listEntities({ domain: opts.domain });
    const claims = this.listClaims({ domain: opts.domain });
    const evidence = this.listEvidence();
    const sources = this.listSources();
    const relations = this.listRelations();

    const snapshot: M65VideoKnowledgeSnapshot = {
      snapshot_id: `ksnap-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      job_id: opts.jobId,
      video_artifact_id: opts.videoArtifactId ?? null,
      video_sha256: opts.videoSha256 ?? null,
      topic: opts.topic,
      domain: opts.domain,
      captured_at: new Date().toISOString(),
      entity_versions: Object.fromEntries(entities.map((e) => [e.id, e.version])),
      claim_versions: Object.fromEntries(claims.map((c) => [c.id, c.version])),
      evidence_versions: Object.fromEntries(evidence.map((e) => [e.id, e.version])),
      source_ids: sources.map((s) => s.id),
      snapshot_payload: { entities, claims, evidence, sources, relations },
    };

    this.db
      .prepare(
        `INSERT INTO m65_video_knowledge_snapshots
         (snapshot_id, job_id, video_artifact_id, video_sha256, topic, domain, captured_at, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        snapshot.snapshot_id,
        snapshot.job_id,
        snapshot.video_artifact_id,
        snapshot.video_sha256,
        snapshot.topic,
        snapshot.domain,
        snapshot.captured_at,
        JSON.stringify(snapshot)
      );

    return snapshot;
  }

  reconstructVideoKnowledgeState(jobIdOrSnapshotId: string): M65VideoKnowledgeSnapshot | null {
    const row = this.db
      .prepare(
        `SELECT payload_json FROM m65_video_knowledge_snapshots
         WHERE snapshot_id = ? OR job_id = ? ORDER BY captured_at DESC LIMIT 1`
      )
      .get(jobIdOrSnapshotId, jobIdOrSnapshotId) as { payload_json: string } | undefined;
    return row ? (JSON.parse(row.payload_json) as M65VideoKnowledgeSnapshot) : null;
  }

  // ── Full Job Traceability Evaluation + Scientific Gate (Phases E–K) ───────

  evaluateJobTraceability(jobId: string, gateConfig?: Partial<M65ScientificGateConfig>): {
    job_id: string;
    entities: M65Entity[];
    relations: M65Relation[];
    sources: M65Source[];
    evidence: M65Evidence[];
    claims: M65Claim[];
    mappings: M65TraceMapping[];
    script_segments: M65ScriptSegment[];
    scene_traces: M65SceneTrace[];
    visual_validations: M65VisualValidation[];
    timeline_intervals: M65TimelineInterval[];
    script_issues: ReturnType<typeof analyzeScriptSegments>;
    scene_issues: ReturnType<typeof analyzeSceneTraces>;
    temporal_issues: ReturnType<typeof validateTemporalTraceability>;
    contradictions: M65ContradictionFinding[];
    scientific_gate: M65ScientificGateResult;
  } {
    const mappings = this.listTraceMappings({ job_id: jobId });
    const scriptSegments = this.listScriptSegments(jobId);
    const sceneTraces = this.listSceneTraces(jobId);
    const visualValidations = this.listVisualValidations(jobId);
    const timelineIntervals = this.listTimelineIntervals(jobId);

    const allClaims = this.listClaims();
    const claimsById = new Map(allClaims.map((c) => [c.id, c]));
    const allEvidence = this.listEvidence();
    const evidenceById = new Map(allEvidence.map((e) => [e.id, e]));

    // Scope claims referenced by this job
    const jobClaimIds = new Set<string>();
    for (const s of scriptSegments) for (const cid of s.claim_ids) jobClaimIds.add(cid);
    for (const sc of sceneTraces) for (const cid of sc.claim_ids) jobClaimIds.add(cid);
    for (const iv of timelineIntervals) for (const cid of iv.claim_ids) jobClaimIds.add(cid);
    for (const m of mappings) {
      if (m.source_stage === "SCIENTIFIC_CLAIM") jobClaimIds.add(m.source_entity_id);
      if (m.target_stage === "SCIENTIFIC_CLAIM") jobClaimIds.add(m.target_entity_id);
    }

    const jobClaims = Array.from(jobClaimIds)
      .map((id) => claimsById.get(id))
      .filter((c): c is M65Claim => Boolean(c));

    const entities = this.listEntities();
    const relations = this.listRelations();
    const sources = this.listSources();

    const scriptIssues = analyzeScriptSegments(scriptSegments, claimsById, evidenceById);
    const sceneIssues = analyzeSceneTraces(sceneTraces, claimsById, evidenceById);
    const temporalIssues = validateTemporalTraceability(timelineIntervals);
    const contradictions = detectKnowledgeContradictions({
      entities,
      relations,
      claims: jobClaims.length > 0 ? jobClaims : allClaims,
      evidence: allEvidence,
      visualValidations,
    });

    const scientificGate = evaluateScientificGate({
      claims: jobClaims,
      scriptIssues,
      sceneIssues,
      visualValidations,
      temporalIssues,
      contradictions,
      config: gateConfig,
    });

    return {
      job_id: jobId,
      entities,
      relations,
      sources,
      evidence: allEvidence,
      claims: jobClaims,
      mappings,
      script_segments: scriptSegments,
      scene_traces: sceneTraces,
      visual_validations: visualValidations,
      timeline_intervals: timelineIntervals,
      script_issues: scriptIssues,
      scene_issues: sceneIssues,
      temporal_issues: temporalIssues,
      contradictions,
      scientific_gate: scientificGate,
    };
  }

  searchTraceability(query: string): {
    entities: M65Entity[];
    claims: M65Claim[];
    sources: M65Source[];
    mappings: M65TraceMapping[];
  } {
    const q = query.trim().toLowerCase();
    const entities = this.listEntities({ search: query });
    const claims = this.listClaims({ search: query });
    const sources = this.listSources().filter(
      (s) => s.title.toLowerCase().includes(q) || s.location_ref.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
    );
    const mappings = this.listTraceMappings().filter(
      (m) =>
        m.job_id.toLowerCase().includes(q) ||
        m.source_entity_id.toLowerCase().includes(q) ||
        m.target_entity_id.toLowerCase().includes(q) ||
        (m.scene_id?.toLowerCase().includes(q) ?? false) ||
        (m.artifact_id?.toLowerCase().includes(q) ?? false)
    );
    return { entities, claims, sources, mappings };
  }

  authorizeJobRead(user: AuthUser | undefined, jobId: string): { allowed: boolean; reason: string } {
    const mappings = this.listTraceMappings({ job_id: jobId });
    const ownerId = mappings[0]?.owner_id ?? "local-system";
    return authorizeM6JobAccess(user, ownerId);
  }
}
