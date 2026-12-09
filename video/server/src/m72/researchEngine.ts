/**
 * M7.2 Phase M & P — Universal Deep Research Intelligence Engine Orchestrator
 *
 * Connects:
 *   M7.1 TopicUnderstandingPlan
 *     → ResearchPlan & ResearchTask DAG (validated via existing M6.2 DAG validator)
 *     → Multi-Provider Source Discovery & Retrieval (OpenAlex, Crossref, arXiv, PubMed, Wikipedia, Local/PDF)
 *     → Evidence Extraction, 12-Dimension Source Quality Evaluation, Duplicate/Lineage Detection & Claim Linking
 *     → Cross-Source Synthesis, 9-Category Contradiction Detection, Citation Validation & 17-Section Document
 *     → Persistence in EXISTING M6.5 Traceability Graph (`registerSource`/`registerEvidence`/`registerClaim`)
 *       + EXISTING M6.4 Artifact Registry (`RESEARCH_BUNDLE` SHA256 immutable blob)
 *       + EXISTING M6.8 Observability telemetry spans & provider-failure logs
 *       + Canonical M1 Skill Registry verification (honest `NOT_AVAILABLE` when host-native agent dispatch absent)
 */

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { getSharedM64Registry, type UniversalArtifactRegistry } from "../m64/index.js";
import { getSharedM65Engine, type UniversalKnowledgeTraceabilityEngine } from "../m65/index.js";
import type { M65SourceType } from "../m65/types.js";
import { M68TelemetryStore } from "../m68/telemetryStore.js";
import { getSharedM71Engine, type UniversalTopicUnderstandingEngine } from "../m71/index.js";
import type { AuthUser } from "../security/authMiddleware.js";
import {
  deduplicateSourcesAndDetectLineage,
  evaluateSourceQuality,
  extractAndLinkClaims,
  extractEvidenceFromSource,
} from "./evidenceAndQuality.js";
import {
  buildAndValidateM62ResearchDag,
  buildResearchPlanFromUnderstanding,
  decomposeResearchTasks,
} from "./planner.js";
import {
  ingestLocalDocument,
  listBuiltinResearchProviders,
  queryResearchProvider,
} from "./providers.js";
import {
  buildResearchSynthesisDocument,
  detectContradictions,
  evaluateResearchCompleteness,
  synthesizeAcrossSources,
} from "./synthesisAndGaps.js";
import {
  M72_SCHEMA_VERSION,
  type M72EvidenceItem,
  type M72ResearchRun,
  type M72ResearchRunInput,
  type M72SkillLifecycleEntry,
  type M72SourceQualityEvaluation,
  type M72SourceRecord,
  type ProviderCapabilityRecord,
  type ResearchPlan,
  type ResearchTask,
} from "./types.js";

const DEFAULT_SKILLS_REGISTRY_PATH = path.resolve(
  "C:/Project/.cursor/universal-education-ai/data/skills.registry.json"
);

interface M1SkillEntry {
  skill_id: string;
  name: string;
  skill_file?: string;
}

function loadM1SkillRegistry(): M1SkillEntry[] {
  try {
    if (fs.existsSync(DEFAULT_SKILLS_REGISTRY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DEFAULT_SKILLS_REGISTRY_PATH, "utf8")) as {
        skills?: M1SkillEntry[];
      };
      if (Array.isArray(parsed.skills)) return parsed.skills;
    }
  } catch {
    /* fallback */
  }
  return [];
}

/**
 * Phase P: Select canonical M1 skills honestly — NEVER fabricating host agent receipts.
 * When host-native multi-agent dispatch is unavailable, sequential/local research services run
 * and `agent_execution_status` is explicitly marked `NOT_AVAILABLE`.
 */
export function selectM72CanonicalSkills(plan: ResearchPlan): M72SkillLifecycleEntry[] {
  const registry = loadM1SkillRegistry();
  const byName = new Map<string, M1SkillEntry>();
  for (const s of registry) {
    if (s.name) byName.set(s.name, s);
    if (s.skill_id) byName.set(s.skill_id, s);
  }

  const skillIds = [
    "supreme-ai-orchestrator",
    "algorithm-researcher",
    "scientific-accuracy-fact-checker",
    "educational-scriptwriter",
  ];
  if (plan.domain === "mathematics" || plan.secondary_domains.includes("mathematics")) {
    skillIds.push("mathematics-visualizer");
  }
  if (plan.domain === "physics" || plan.secondary_domains.includes("physics")) {
    skillIds.push("physics-simulator");
  }

  return skillIds.map((id) => {
    const rec = byName.get(id);
    const skillPath = path.resolve("C:/Project/.cursor/skills", id, "SKILL.md");
    const resolvedFile = rec?.skill_file ?? (fs.existsSync(skillPath) ? skillPath : null);
    return {
      skill_id: id,
      canonical_name: rec ? `${rec.skill_id}:${rec.name}` : id,
      registry_verified: Boolean(rec),
      skill_file: resolvedFile,
      task_brief: {
        research_objective: plan.research_objective,
        permitted_source_scope: [...plan.preferred_source_types],
        required_evidence_format: "M72EvidenceItem (exact_quote_or_paraphrase + source_id + data_location + scope)",
        citation_requirements: "Zero fabricated URLs/DOIs/pages; distinguish abstract-only from full-text inspection.",
      },
      lifecycle: {
        skill_selected: true,
        agent_requested: false,
        host_dispatched: false,
        host_completed: false,
        output_received: false,
        output_validated: false,
      },
      agent_execution_status: "NOT_AVAILABLE",
      execution_note:
        "Host-native agent dispatch unavailable inside Node runtime; executed via real deterministic M7.2 research services without fabricating host execution receipts.",
    };
  });
}

function mapSourceTypeToM65(s: M72SourceRecord): M65SourceType {
  if (s.source_category === "PRIMARY_SOURCE") return "PRIMARY_SOURCE";
  if (s.source_category === "SECONDARY_SOURCE") return "REVIEW";
  if (s.source_category === "TERTIARY_SOURCE") return "EDUCATIONAL_RESOURCE";
  if (s.source_category === "LOCAL_DOCUMENT") return "TEXTBOOK";
  return "SECONDARY_REPORTING";
}

function mapQualityToM65Reliability(
  q: M72SourceQualityEvaluation["overall_assessment"]
): "HIGH" | "MEDIUM" | "LOW" | "UNASSESSED" {
  if (q === "HIGH_CONFIDENCE_SOURCE") return "HIGH";
  if (q === "USEFUL_WITH_LIMITATIONS") return "MEDIUM";
  if (q === "WEAK_SOURCE" || q === "UNSUITABLE_SOURCE") return "LOW";
  return "UNASSESSED";
}

function ensureM72Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS m72_research_runs (
      research_run_id TEXT PRIMARY KEY,
      research_plan_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      idempotency_key TEXT,
      normalized_topic TEXT NOT NULL,
      primary_domain TEXT NOT NULL,
      completeness_status TEXT NOT NULL,
      m64_artifact_id TEXT,
      run_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m72_owner_created ON m72_research_runs(owner_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_m72_idempotency ON m72_research_runs(owner_id, idempotency_key);
  `);
}

/**
 * Bounded concurrency async map helper (supports cancellation & task-level retries).
 */
async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
  signal?: AbortSignal
): Promise<void> {
  const max = Math.max(1, limit);
  let idx = 0;
  async function next(): Promise<void> {
    while (idx < items.length) {
      if (signal?.aborted) return;
      const current = items[idx++]!;
      await worker(current);
    }
  }
  await Promise.all(Array.from({ length: Math.min(max, items.length) }, () => next()));
}

export class UniversalDeepResearchEngine {
  private readonly db: DatabaseSync;
  private readonly m64: UniversalArtifactRegistry;
  private readonly m65: UniversalKnowledgeTraceabilityEngine;
  private readonly m71: UniversalTopicUnderstandingEngine;
  private readonly telemetry: M68TelemetryStore;
  private readonly localAllowedRoot: string;

  constructor(opts?: {
    db?: DatabaseSync;
    artifactRegistry?: UniversalArtifactRegistry;
    traceabilityEngine?: UniversalKnowledgeTraceabilityEngine;
    understandingEngine?: UniversalTopicUnderstandingEngine;
    localAllowedRoot?: string;
  }) {
    this.db = opts?.db ?? getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
    this.m64 = opts?.artifactRegistry ?? getSharedM64Registry({ db: this.db });
    this.m65 = opts?.traceabilityEngine ?? getSharedM65Engine({ db: this.db, artifactRegistry: this.m64 });
    this.m71 = opts?.understandingEngine ?? getSharedM71Engine({ db: this.db });
    this.telemetry = new M68TelemetryStore({
      db: this.db,
      logDir: path.join(os.tmpdir(), "ueai-m68-logs"),
    });
    this.localAllowedRoot = opts?.localAllowedRoot ?? path.resolve(process.cwd());
    ensureM72Schema(this.db);
  }

  /**
   * Execute full M7.2 Deep Research pipeline:
   * M7.1 Understanding → Plan → M6.2 Task DAG → Multi-Provider Retrieval →
   * Dedupe/Lineage → Evidence Extraction → Source Quality → Claim Linking →
   * Contradiction Detection → Cross-Source Synthesis → Completeness →
   * 17-Section Document → M6.5 + M6.4 + M6.8 Persistence.
   */
  async executeResearchRun(
    input: M72ResearchRunInput,
    opts?: { fetchImpl?: typeof fetch; signal?: AbortSignal }
  ): Promise<M72ResearchRun> {
    const ownerId = input.owner_id ?? "system";
    const startedAt = new Date().toISOString();
    const traceId = `tr-m72-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    // Idempotency replay check (Phase N)
    if (input.idempotency_key && input.persist !== false) {
      const existing = this.db
        .prepare(`SELECT run_json FROM m72_research_runs WHERE owner_id = ? AND idempotency_key = ? LIMIT 1`)
        .get(ownerId, input.idempotency_key) as { run_json?: string } | undefined;
      if (existing?.run_json) {
        return JSON.parse(existing.run_json) as M72ResearchRun;
      }
    }

    // 1. Obtain M7.1 TopicUnderstandingPlan
    let understanding = input.topic_understanding_plan;
    if (!understanding) {
      if (!input.topic || !input.topic.trim()) {
        throw Object.assign(new Error("Either topic or topic_understanding_plan is required for M7.2 research."), {
          code: "VALIDATION_ERROR",
        });
      }
      understanding = await this.m71.generateUnderstandingPlan({
        topic: input.topic,
        language: input.language,
        owner_id: ownerId,
        persist: false,
      });
    }

    // 2. Build ResearchPlan (Phase B) & Decompose into M6.2-validated Task DAG (Phase C)
    const plan = buildResearchPlanFromUnderstanding(understanding, {
      depth: input.research_depth,
      maxSourcesPerTask: input.max_sources_per_task,
      maxConcurrency: input.max_concurrency,
      language: input.language,
    });
    plan.execution_status = "RUNNING";

    const tasks = decomposeResearchTasks(plan, {
      providers: input.providers,
      customQueries: input.custom_queries,
    });
    const { summary: taskDag } = buildAndValidateM62ResearchDag(plan, tasks);

    // 3. Execute Task DAG (root tasks in bounded parallel, dependent tasks sequentially)
    const providerSnapshots = new Map<string, ProviderCapabilityRecord>();
    for (const p of listBuiltinResearchProviders()) {
      providerSnapshots.set(p.provider_id, { ...p });
    }

    const rawSources: M72SourceRecord[] = [];
    const taskSourcesMap = new Map<string, M72SourceRecord[]>();

    // Optional local documents ingested first and made available to task 1
    const localIngested: M72SourceRecord[] = [];
    for (const localPath of input.local_document_paths ?? []) {
      const doc = ingestLocalDocument(localPath, this.localAllowedRoot);
      localIngested.push(doc);
      rawSources.push(doc);
    }

    const executeOneTask = async (task: ResearchTask): Promise<void> => {
      if (opts?.signal?.aborted) {
        task.status = "CANCELLED";
        return;
      }
      task.status = "RUNNING";
      task.attempts++;
      const t0 = Date.now();
      const collected: M72SourceRecord[] = [];
      let providerFailures = 0;

      // Primary query per task to keep latency respectful and avoid rate limiting
      const primaryQuery = task.search_queries[0] ?? plan.normalized_topic;
      const providersToRun = task.target_providers.filter((p) => p !== "local_documents");

      for (const pid of providersToRun) {
        if (opts?.signal?.aborted) break;
        if (collected.length >= task.maximum_sources) break;

        let res = await queryResearchProvider(pid, primaryQuery, {
          maxResults: Math.min(2, Math.max(1, task.maximum_sources - collected.length)),
          offline: Boolean(input.offline),
          fetchImpl: opts?.fetchImpl,
          timeoutMs: plan.budget.timeout_ms,
        });

        // Bounded 1-retry policy on transient provider failure
        if (res.provider.last_status === "UNAVAILABLE" && !input.offline && !opts?.signal?.aborted) {
          task.attempts++;
          res = await queryResearchProvider(pid, primaryQuery, {
            maxResults: Math.min(2, Math.max(1, task.maximum_sources - collected.length)),
            offline: false,
            fetchImpl: opts?.fetchImpl,
            timeoutMs: plan.budget.timeout_ms,
          });
        }

        providerSnapshots.set(pid, res.provider);
        if (res.provider.last_status === "UNAVAILABLE" || res.provider.last_status === "RATE_LIMITED") {
          providerFailures++;
          try {
            this.telemetry.log({
              level: "WARN",
              component: "m72.providers",
              message: `Provider '${pid}' reported ${res.provider.last_status}: ${res.provider.last_error ?? "unavailable"}`,
              job_id: input.job_id ?? null,
              trace_id: traceId,
              meta: { task_id: task.task_id, provider_id: pid },
            });
          } catch {
            /* non-fatal */
          }
        }
        collected.push(...res.sources);
      }

      if (task.task_id === tasks[0]?.task_id && localIngested.length > 0) {
        collected.push(...localIngested);
      }

      task.discovered_source_ids = collected.map((s) => s.source_id);
      taskSourcesMap.set(task.task_id, collected);
      rawSources.push(...collected);
      task.checkpoint_at = new Date().toISOString();

      if (opts?.signal?.aborted) {
        task.status = "CANCELLED";
      } else if (collected.length > 0 && providerFailures === 0) {
        task.status = "COMPLETED";
      } else if (collected.length > 0 && providerFailures > 0) {
        task.status = "PARTIAL";
        task.error_message = `${providerFailures} provider(s) unavailable during task execution.`;
      } else if (input.offline) {
        task.status = localIngested.length > 0 ? "PARTIAL" : "FAILED";
        task.error_message = "Offline mode enabled; remote providers skipped.";
      } else {
        task.status = "FAILED";
        task.error_message = "No sources returned from target providers.";
      }

      try {
        const sp = this.telemetry.startSpan({
          trace_id: traceId,
          correlation_id: plan.research_plan_id,
          job_id: input.job_id ?? plan.research_plan_id,
          workflow_id: taskDag.m62_workflow_id,
          node_id: task.task_id,
          stage_name: `m72:${task.task_id}`,
          kind: "STAGE_EXECUTION",
          attempt: task.attempts,
          queue_wait_ms: 0,
        });
        this.telemetry.finishSpan(sp.span_id, {
          status: task.status === "COMPLETED" ? "SUCCEEDED" : task.status === "CANCELLED" ? "CANCELLED" : "FAILED",
          error_message: task.error_message,
          execution_duration_ms: Date.now() - t0,
        });
      } catch {
        /* non-fatal */
      }
    };

    const rootTasks = tasks.filter((t) => t.dependencies.length === 0);
    const depTasks = tasks.filter((t) => t.dependencies.length > 0);
    await runWithConcurrency(rootTasks, plan.budget.max_concurrency, executeOneTask, opts?.signal);
    await runWithConcurrency(depTasks, plan.budget.max_concurrency, executeOneTask, opts?.signal);

    // 4. Deduplicate & detect source lineage (Phase D/I)
    // First remove identical source_ids collected by multiple tasks, then run DOI/title/content lineage detection
    const uniqueById = new Map<string, M72SourceRecord>();
    for (const s of rawSources) {
      if (!uniqueById.has(s.source_id)) uniqueById.set(s.source_id, s);
    }
    const deduped = deduplicateSourcesAndDetectLineage([...uniqueById.values()]);
    const sources = deduped.sources;
    const sourceById = new Map(sources.map((s) => [s.source_id, s]));

    // 5. Extract structured evidence per task/question (Phase F)
    const topicKeywords = [
      ...plan.normalized_topic.split(/\s+/),
      ...understanding.concept_decomposition.concepts.flatMap((c) => c.canonical_name.split(/\s+/)),
    ].filter((w) => w.length >= 4);

    const evidence: M72EvidenceItem[] = [];
    const seenEvIds = new Set<string>();
    const qById = new Map(plan.research_questions.map((q) => [q.question_id, q]));

    for (const task of tasks) {
      const q = qById.get(task.question_id);
      if (!q) continue;
      const taskSrcs = task.discovered_source_ids
        .map((id) => sourceById.get(id))
        .filter((s): s is M72SourceRecord => Boolean(s));

      for (const s of taskSrcs) {
        const extractedItems = extractEvidenceFromSource({
          source: s,
          researchTaskId: task.task_id,
          question: q,
          topicKeywords,
          maxItems: 2,
        });
        for (const item of extractedItems) {
          if (!seenEvIds.has(item.evidence_id)) {
            seenEvIds.add(item.evidence_id);
            evidence.push(item);
          }
        }
      }
    }

    // 6. Explainable Source Quality Evaluation (Phase G)
    const independentTotal = sources.filter((s) => !s.duplicate_of_source_id).length;
    const sourceQuality = sources.map((s) =>
      evaluateSourceQuality(s, plan.domain, Math.max(0, independentTotal - 1))
    );
    const qualityMap = new Map(sourceQuality.map((q) => [q.source_id, q]));

    // 7. Claim Extraction & Evidence Linking (Phase H)
    const claims = extractAndLinkClaims({
      evidence,
      sources,
      qualityMap,
      domain: plan.domain,
      concepts: understanding.concept_decomposition.concepts.map((c) => c.canonical_name),
    });

    // 8. Contradiction Detection (Phase J)
    const contradictions = detectContradictions({ claims, evidence, sources });

    // 9. Cross-Source Synthesis (Phase I) & Completeness Evaluation (Phase K)
    const syntheses = synthesizeAcrossSources({ plan, sources, evidence, claims, contradictions });
    const completeness = evaluateResearchCompleteness({
      plan,
      sources,
      evidence,
      claims,
      syntheses,
      contradictions,
    });

    // 10. 17-Section Research Document (Phase L)
    const document = buildResearchSynthesisDocument({
      understandingPlan: understanding,
      plan,
      sources,
      qualityList: sourceQuality,
      evidence,
      claims,
      syntheses,
      contradictions,
      completeness,
    });

    // Update final plan execution status honestly
    if (opts?.signal?.aborted) {
      plan.execution_status = "CANCELLED";
    } else if (tasks.every((t) => t.status === "COMPLETED")) {
      plan.execution_status = "COMPLETED";
    } else if (tasks.some((t) => t.status === "COMPLETED" || t.status === "PARTIAL")) {
      plan.execution_status = "PARTIAL";
    } else {
      plan.execution_status = "FAILED";
    }

    const skillIntegration = selectM72CanonicalSkills(plan);
    const runId = `m72run-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const nowIso = new Date().toISOString();

    const run: M72ResearchRun = {
      schema_version: M72_SCHEMA_VERSION,
      research_run_id: runId,
      idempotency_key: input.idempotency_key ?? null,
      owner_id: ownerId,
      job_id: input.job_id ?? null,
      created_at: startedAt,
      updated_at: nowIso,
      topic_understanding: understanding,
      plan,
      tasks,
      task_dag: taskDag,
      providers_used: [...providerSnapshots.values()],
      sources,
      source_quality: sourceQuality,
      evidence,
      claims,
      syntheses,
      contradictions,
      completeness,
      document,
      skill_integration: skillIntegration,
      persistence: {
        m64_artifact_id: null,
        m64_content_hash: null,
        m65_source_ids: [],
        m65_evidence_ids: [],
        m65_claim_ids: [],
        m68_trace_id: traceId,
      },
    };

    // 11. Persist into EXISTING M6.5 Traceability Graph & M6.4 Artifact Registry (Phase M)
    if (input.persist !== false) {
      const m65SourceIds: string[] = [];
      const m65EvidenceIds: string[] = [];
      const m65ClaimIds: string[] = [];
      const m72ToM65Src = new Map<string, string>();
      const m72ToM65Ev = new Map<string, string>();

      // Register real sources in M6.5 (`m65_sources`)
      for (const s of sources) {
        try {
          const consulted =
            s.retrieval_status === "RETRIEVED" || s.retrieval_status === "PARTIALLY_RETRIEVED";
          const m65Src = this.m65.registerSource({
            title: s.title,
            author_or_org: s.authors.length ? s.authors.slice(0, 4).join(", ") : s.publisher,
            publication_date: s.publication_date,
            location_ref: s.url ?? (s.doi ? `https://doi.org/${s.doi}` : `local:${s.source_id}`),
            source_type: mapSourceTypeToM65(s),
            relevant_location: s.extracted?.section_refs.join(",") ?? "",
            reliability_assessment: mapQualityToM65Reliability(
              qualityMap.get(s.source_id)?.overall_assessment ?? "UNVERIFIED_SOURCE"
            ),
            content_hash: s.content_hash,
            consulted,
          });
          s.m65_source_id = m65Src.id;
          m72ToM65Src.set(s.source_id, m65Src.id);
          m65SourceIds.push(m65Src.id);
        } catch {
          /* non-fatal */
        }
      }

      // Register real evidence in M6.5 (`m65_evidence`)
      for (const ev of evidence) {
        const m65Sid = m72ToM65Src.get(ev.source_id);
        if (!m65Sid) continue;
        try {
          const m65Ev = this.m65.registerEvidence({
            source_id: m65Sid,
            source_location: ev.data_location,
            finding: ev.exact_quote_or_paraphrase,
            evidence_type:
              ev.evidence_type === "MATHEMATICAL_PROOF" || ev.evidence_type === "DERIVATION"
                ? "mathematical_derivation"
                : ev.evidence_type === "EXPERIMENTAL_RESULT" || ev.evidence_type === "MEASUREMENT"
                  ? "experimental_measurement"
                  : ev.evidence_type === "REVIEW_SYNTHESIS"
                    ? "educational_synthesis"
                    : "textbook_reference",
            verification_status: ev.verification_status === "VERIFIED" ? "PARTIALLY_VERIFIED" : ev.verification_status,
            actor: ownerId,
          });
          ev.m65_evidence_id = m65Ev.id;
          m72ToM65Ev.set(ev.evidence_id, m65Ev.id);
          m65EvidenceIds.push(m65Ev.id);
        } catch {
          /* non-fatal */
        }
      }

      // Register linked claims in M6.5 (`m65_claims`)
      for (const cl of claims.slice(0, 20)) {
        try {
          const m65Sids = cl.source_ids
            .map((id) => m72ToM65Src.get(id))
            .filter((x): x is string => Boolean(x));
          const m65Eids = cl.evidence_ids
            .map((id) => m72ToM65Ev.get(id))
            .filter((x): x is string => Boolean(x));
          const m65Cl = this.m65.registerClaim({
            claim_text: cl.claim_text,
            canonical_concept: cl.relevant_concepts[0] ?? plan.normalized_topic,
            claim_type:
              cl.claim_category === "MATHEMATICAL_CLAIM"
                ? "derivation"
                : cl.claim_category === "HYPOTHESIS"
                  ? "hypothesis"
                  : cl.claim_category === "APPROXIMATION" || cl.claim_category === "MODEL_ASSUMPTION"
                    ? "assumption"
                    : "fact",
            domain: plan.domain,
            source_references: m65Sids,
            evidence_references: m65Eids,
            verification_status: cl.verification_status,
            limitations: cl.limitations,
            actor: ownerId,
          });
          cl.m65_claim_id = m65Cl.id;
          m65ClaimIds.push(m65Cl.id);
        } catch {
          /* non-fatal */
        }
      }

      // Persist immutable SHA256 M6.4 RESEARCH_BUNDLE artifact
      let m64ArtifactId: string | null = null;
      let m64Hash: string | null = null;
      try {
        const artifact = this.m64.registerArtifact({
          job_id: input.job_id ?? runId,
          owner_id: ownerId,
          type: "RESEARCH_DOCUMENT",
          name: `m72_research_${runId}.json`,
          description: `M7.2 Deep Research Bundle for "${plan.normalized_topic}" (${completeness.overall_status})`,
          content: Buffer.from(JSON.stringify(run, null, 2), "utf8"),
          declared_mime_type: "application/json",
          producer: "m72.deep_research_engine",
          metadata: {
            schema_version: "1.0",
            domain: plan.domain,
            topic: plan.normalized_topic,
            language: plan.language_preferences[0] ?? "en",
            claim_count: claims.length,
            verified_claim_count: claims.filter((c) => c.verification_status === "VERIFIED").length,
            attributes: {
              m72_schema_version: M72_SCHEMA_VERSION,
              research_run_id: runId,
              research_plan_id: plan.research_plan_id,
              completeness_status: completeness.overall_status,
            },
          },
        });
        m64ArtifactId = artifact.id;
        m64Hash = artifact.content_hash;
      } catch {
        /* non-fatal in minimal isolated DBs */
      }

      run.persistence = {
        m64_artifact_id: m64ArtifactId,
        m64_content_hash: m64Hash,
        m65_source_ids: m65SourceIds,
        m65_evidence_ids: m65EvidenceIds,
        m65_claim_ids: m65ClaimIds,
        m68_trace_id: traceId,
      };

      this.db
        .prepare(
          `INSERT OR REPLACE INTO m72_research_runs
           (research_run_id, research_plan_id, topic_id, owner_id, idempotency_key, normalized_topic, primary_domain, completeness_status, m64_artifact_id, run_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          runId,
          plan.research_plan_id,
          plan.topic_id,
          ownerId,
          input.idempotency_key ?? null,
          plan.normalized_topic,
          plan.domain,
          completeness.overall_status,
          m64ArtifactId,
          JSON.stringify(run),
          run.created_at,
          run.updated_at
        );
    }

    return run;
  }

  getResearchRunById(
    runOrPlanId: string,
    user: AuthUser
  ): { found: boolean; allowed: boolean; run?: M72ResearchRun } {
    const row = this.db
      .prepare(
        `SELECT owner_id, run_json FROM m72_research_runs
         WHERE research_run_id = ? OR research_plan_id = ? LIMIT 1`
      )
      .get(runOrPlanId, runOrPlanId) as { owner_id: string; run_json: string } | undefined;
    if (!row) return { found: false, allowed: false };
    if (user.role !== "admin" && row.owner_id !== user.id) {
      return { found: true, allowed: false };
    }
    return { found: true, allowed: true, run: JSON.parse(row.run_json) as M72ResearchRun };
  }

  listResearchRuns(user: AuthUser, limit = 50): Array<{
    research_run_id: string;
    research_plan_id: string;
    topic_id: string;
    owner_id: string;
    normalized_topic: string;
    primary_domain: string;
    completeness_status: string;
    m64_artifact_id: string | null;
    created_at: string;
  }> {
    const safeLimit = Math.max(1, Math.min(limit, 100));
    const rows =
      user.role === "admin"
        ? (this.db
            .prepare(
              `SELECT research_run_id, research_plan_id, topic_id, owner_id, normalized_topic, primary_domain, completeness_status, m64_artifact_id, created_at
               FROM m72_research_runs ORDER BY created_at DESC LIMIT ?`
            )
            .all(safeLimit) as any[])
        : (this.db
            .prepare(
              `SELECT research_run_id, research_plan_id, topic_id, owner_id, normalized_topic, primary_domain, completeness_status, m64_artifact_id, created_at
               FROM m72_research_runs WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?`
            )
            .all(user.id, safeLimit) as any[]);
    return rows;
  }

  /**
   * Phase O: Authorized non-destructive metadata annotation on a source.
   * NEVER rewrites immutable retrieved evidence text or content_hash!
   */
  annotateSourceMetadata(opts: {
    runId: string;
    sourceId: string;
    note: string;
    user: AuthUser;
  }): { ok: boolean; status: number; error?: string; run?: M72ResearchRun } {
    const lookup = this.getResearchRunById(opts.runId, opts.user);
    if (!lookup.found) return { ok: false, status: 404, error: `Research run not found: ${opts.runId}` };
    if (!lookup.allowed || !lookup.run) return { ok: false, status: 403, error: "Permission denied" };

    const src = lookup.run.sources.find((s) => s.source_id === opts.sourceId);
    if (!src) return { ok: false, status: 404, error: `Source not found: ${opts.sourceId}` };

    const cleanNote = opts.note.trim().slice(0, 600);
    if (!cleanNote) return { ok: false, status: 400, error: "Annotation note is required" };

    if (!Array.isArray(src.user_annotations)) src.user_annotations = [];
    src.user_annotations.push({
      note: cleanNote,
      actor: opts.user.id,
      updated_at: new Date().toISOString(),
    });
    lookup.run.updated_at = new Date().toISOString();

    this.db
      .prepare(`UPDATE m72_research_runs SET run_json = ?, updated_at = ? WHERE research_run_id = ?`)
      .run(JSON.stringify(lookup.run), lookup.run.updated_at, lookup.run.research_run_id);

    return { ok: true, status: 200, run: lookup.run };
  }
}
