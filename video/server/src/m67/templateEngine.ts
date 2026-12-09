/**
 * M6.7 — Universal Production Template & Workflow Intelligence Engine (`UniversalTemplateEngine`).
 *
 * Implements:
 * - Phase C: Persistent Immutable Template Registry with M6.4 artifact integration & rollback
 * - Phase E: 10-Step Adaptive Template Selection Engine (never name-only)
 * - Phase G: Adaptive Production Planner respecting scientific accuracy as hard constraint
 * - Phase I: Template Execution wired to M6.2 Workflow Engine, M6.4 Registry, M6.5 Traceability & M6.6 Multi-Job
 * - Phase J: Evidence-Based Template Performance Intelligence (MEASURED / ESTIMATED / UNKNOWN)
 * - Phase K: Bounded Traceable Recommendations (never auto-modifies ACTIVE templates or code)
 */
import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { detectDomain, domainCapabilityMatrix } from "../domains/registry.js";
import { measureHostResources } from "../m6/resourceScheduler.js";
import { UniversalArtifactRegistry } from "../m64/registry.js";
import { UniversalKnowledgeTraceabilityEngine } from "../m65/traceabilityEngine.js";
import { MultiJobAutonomousEngine } from "../m66/multiJobEngine.js";
import { composeWorkflowFromComponents, listSceneComponents } from "./components.js";
import { ensureM67Schema, runM67Tx } from "./dbAdapter.js";
import { buildDefaultTemplateLibrary } from "./templateLibrary.js";
import type {
  AdaptiveProductionPlan,
  M67CapabilityStatus,
  M67ComponentId,
  M67DomainCategory,
  M67MatchTier,
  M67TemplateState,
  ProductionTemplate,
  TemplateExecutionRecord,
  TemplatePerformanceSummary,
  TemplateRecommendation,
  TemplateSelectionCandidate,
  TemplateSelectionRequest,
  TemplateSelectionResult,
  TemplateValidationReport,
  TemplateVersionComparison,
} from "./types.js";
import { validateProductionTemplate } from "./validationEngine.js";

export interface UniversalTemplateEngineOptions {
  db?: DatabaseSync;
  artifactRegistry?: UniversalArtifactRegistry | null;
  traceabilityEngine?: UniversalKnowledgeTraceabilityEngine | null;
  multiJobEngine?: MultiJobAutonomousEngine | null;
  seedLibrary?: boolean;
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export class UniversalTemplateEngine {
  public readonly db: DatabaseSync;
  public readonly artifactRegistry: UniversalArtifactRegistry | null;
  public readonly traceabilityEngine: UniversalKnowledgeTraceabilityEngine | null;
  public readonly multiJobEngine: MultiJobAutonomousEngine | null;

  constructor(opts?: UniversalTemplateEngineOptions) {
    this.db = opts?.db ?? getDb();
    ensureM67Schema(this.db);
    this.artifactRegistry = opts?.artifactRegistry ?? null;
    this.traceabilityEngine = opts?.traceabilityEngine ?? null;
    this.multiJobEngine = opts?.multiJobEngine ?? null;

    if (opts?.seedLibrary !== false) {
      this.seedDefaultLibraryIfEmpty();
    }
  }

  // ── Phase C: Persistent Immutable Template Registry ────────────────────────

  seedDefaultLibraryIfEmpty(): number {
    const countRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM m67_templates`).get() as { cnt: number };
    if (Number(countRow.cnt) > 0) return 0;

    const library = buildDefaultTemplateLibrary();
    let inserted = 0;
    runM67Tx(this.db, () => {
      for (const tpl of library) {
        const val = validateProductionTemplate(tpl);
        const state: M67TemplateState = !val.ok
          ? "INCOMPATIBLE"
          : tpl.capability_status === "UNSUPPORTED"
            ? "DISABLED"
            : "ACTIVE";
        const hydrated: ProductionTemplate = {
          ...tpl,
          state,
          validation_result: val,
        };
        this.persistNewTemplateVersion(hydrated, "Initial M6.7 68-template library seed", "m67_seeder");
        inserted++;
      }
    });
    return inserted;
  }

  registerTemplate(
    template: ProductionTemplate,
    opts?: { actor?: string; reason?: string; activate?: boolean }
  ): ProductionTemplate {
    const actor = opts?.actor ?? "operator";
    const reason = opts?.reason ?? "Register template";

    const existing = this.getTemplate(template.template_id, template.version);
    if (existing) {
      throw new Error(
        `M67_IMMUTABLE_VERSION_EXISTS: template '${template.template_id}' version '${template.version}' already exists; create a new version instead`
      );
    }

    const validation = validateProductionTemplate(template);
    let nextState: M67TemplateState = template.state;
    if (!validation.ok) {
      nextState = "INCOMPATIBLE";
      if (opts?.activate) {
        throw new Error(
          `M67_VALIDATION_FAILED: cannot activate '${template.template_id}@${template.version}': ${validation.critical_failures.join("; ")}`
        );
      }
    } else if (opts?.activate) {
      if (template.capability_status === "UNSUPPORTED") {
        throw new Error(
          `M67_UNSUPPORTED_CANNOT_ACTIVATE: template '${template.template_id}' has capability_status=UNSUPPORTED`
        );
      }
      nextState = "ACTIVE";
    } else if (nextState === "DRAFT" || nextState === "VALIDATING") {
      nextState = "VALID";
    }

    let m64ArtifactId = template.metadata.m64_artifact_id ?? null;
    if (this.artifactRegistry) {
      const art = this.artifactRegistry.registerArtifact({
        type: "OTHER",
        name: `${template.template_id}-v${template.version}.template.json`,
        description: `Immutable M6.7 production template ${template.template_id} v${template.version}`,
        job_id: `tpl-${template.template_id}`,
        owner_id: actor,
        producer: "m67_template_registry",
        producer_version: "6.7.0",
        content: { template_id: template.template_id, version: template.version, components: template.component_ids },
      });
      m64ArtifactId = art.id;
    }

    const now = new Date().toISOString();
    const finalTemplate: ProductionTemplate = {
      ...template,
      state: nextState,
      validation_result: validation,
      metadata: {
        ...template.metadata,
        m64_artifact_id: m64ArtifactId,
        updated_at: now,
      },
    };

    runM67Tx(this.db, () => {
      this.persistNewTemplateVersion(finalTemplate, reason, actor);
    });
    return finalTemplate;
  }

  private persistNewTemplateVersion(tpl: ProductionTemplate, reason: string, actor: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO m67_template_versions
         (template_id, version, state, capability_status, category, template_json, validation_json,
          m64_artifact_id, change_reason, actor, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        tpl.template_id,
        tpl.version,
        tpl.state,
        tpl.capability_status,
        tpl.category,
        JSON.stringify(tpl),
        tpl.validation_result ? JSON.stringify(tpl.validation_result) : null,
        tpl.metadata.m64_artifact_id,
        reason,
        actor,
        now
      );

    const head = this.db
      .prepare(`SELECT active_version, latest_version FROM m67_templates WHERE template_id = ?`)
      .get(tpl.template_id) as { active_version: string | null; latest_version: string } | undefined;

    if (!head) {
      this.db
        .prepare(
          `INSERT INTO m67_templates
           (template_id, name, category, capability_status, latest_version, active_version, state, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          tpl.template_id,
          tpl.name,
          tpl.category,
          tpl.capability_status,
          tpl.version,
          tpl.state === "ACTIVE" ? tpl.version : null,
          tpl.state,
          now,
          now
        );
    } else {
      const nextLatest = compareSemver(tpl.version, head.latest_version) >= 0 ? tpl.version : head.latest_version;
      const nextActive = tpl.state === "ACTIVE" ? tpl.version : head.active_version;
      this.db
        .prepare(
          `UPDATE m67_templates
           SET name = ?, category = ?, capability_status = ?, latest_version = ?, active_version = ?, state = ?, updated_at = ?
           WHERE template_id = ?`
        )
        .run(tpl.name, tpl.category, tpl.capability_status, nextLatest, nextActive, tpl.state, now, tpl.template_id);
    }
  }

  /**
   * Immutable versioning: never mutates an ACTIVE template version in place.
   * Updates ALWAYS create a new semantic version after validation.
   */
  createNewVersion(
    templateId: string,
    newVersion: string,
    patch: Partial<Omit<ProductionTemplate, "template_id" | "version">>,
    opts: { reason: string; actor?: string; activate?: boolean }
  ): ProductionTemplate {
    const base = this.getTemplate(templateId);
    if (!base) throw new Error(`M67_TEMPLATE_NOT_FOUND: ${templateId}`);
    if (compareSemver(newVersion, base.version) <= 0) {
      throw new Error(`M67_VERSION_MUST_INCREASE: '${newVersion}' must be greater than current '${base.version}'`);
    }

    const nextComponents = patch.component_ids ?? base.component_ids;
    let nextWorkflow = patch.workflow_definition ?? base.workflow_definition;
    if (patch.component_ids) {
      const compiled = composeWorkflowFromComponents({
        templateId,
        name: patch.name ?? base.name,
        version: newVersion,
        componentIds: nextComponents,
        cpuUnits: (patch.resource_profile ?? base.resource_profile).cpu_units,
        ramMb: (patch.resource_profile ?? base.resource_profile).ram_mb,
      });
      if (!compiled.ok) {
        throw new Error(`M67_COMPOSITION_INVALID: ${compiled.errors.join("; ")}`);
      }
      nextWorkflow = compiled.workflow;
    } else {
      nextWorkflow = { ...nextWorkflow, version: newVersion };
    }

    const candidate: ProductionTemplate = {
      ...base,
      ...patch,
      template_id: templateId,
      version: newVersion,
      component_ids: nextComponents,
      workflow_definition: nextWorkflow,
      state: opts.activate ? "ACTIVE" : "VALID",
      metadata: {
        ...base.metadata,
        ...(patch.metadata ?? {}),
        m64_artifact_id: null,
        updated_at: new Date().toISOString(),
      },
    };

    return this.registerTemplate(candidate, {
      actor: opts.actor ?? "operator",
      reason: opts.reason,
      activate: opts.activate ?? true,
    });
  }

  attemptMutateActiveVersion(templateId: string, version: string): never {
    const cur = this.getTemplate(templateId, version);
    if (cur && cur.state === "ACTIVE") {
      throw new Error(
        `M67_IMMUTABLE_ACTIVE_VERSION: active template '${templateId}@${version}' is immutable; use createNewVersion()`
      );
    }
    throw new Error(`M67_IMMUTABLE_VERSION: template versions are immutable; use createNewVersion()`);
  }

  deprecateTemplate(templateId: string, version?: string, actor = "operator"): ProductionTemplate {
    return this.transitionTemplateState(templateId, "DEPRECATED", version, actor);
  }

  disableTemplate(templateId: string, version?: string, actor = "operator"): ProductionTemplate {
    return this.transitionTemplateState(templateId, "DISABLED", version, actor);
  }

  private transitionTemplateState(
    templateId: string,
    targetState: M67TemplateState,
    version?: string,
    actor = "operator"
  ): ProductionTemplate {
    const cur = this.getTemplate(templateId, version);
    if (!cur) throw new Error(`M67_TEMPLATE_NOT_FOUND: ${templateId}`);
    const now = new Date().toISOString();
    const updated: ProductionTemplate = {
      ...cur,
      state: targetState,
      metadata: { ...cur.metadata, updated_at: now },
    };
    runM67Tx(this.db, () => {
      this.db
        .prepare(`UPDATE m67_template_versions SET state = ?, template_json = ? WHERE template_id = ? AND version = ?`)
        .run(targetState, JSON.stringify(updated), templateId, cur.version);
      this.db
        .prepare(
          `UPDATE m67_templates
           SET state = ?, active_version = CASE WHEN active_version = ? AND ? != 'ACTIVE' THEN NULL ELSE active_version END, updated_at = ?
           WHERE template_id = ?`
        )
        .run(targetState, cur.version, targetState, now, templateId);
    });
    void actor;
    return updated;
  }

  /**
   * Rollback preserves immutability by creating a new forward semver version
   * cloned from the verified target historical version.
   */
  rollbackToVersion(
    templateId: string,
    targetVersion: string,
    newVersion: string,
    opts?: { reason?: string; actor?: string }
  ): ProductionTemplate {
    const target = this.getTemplate(templateId, targetVersion);
    if (!target) throw new Error(`M67_ROLLBACK_TARGET_NOT_FOUND: ${templateId}@${targetVersion}`);
    return this.createNewVersion(
      templateId,
      newVersion,
      {
        name: target.name,
        description: target.description,
        capability_status: target.capability_status,
        supported_domains: target.supported_domains,
        supported_topics: target.supported_topics,
        component_ids: target.component_ids,
        visual_strategy: target.visual_strategy,
        rendering_strategy: target.rendering_strategy,
        explanation_strategy: target.explanation_strategy,
        script_strategy: target.script_strategy,
        storyboard_strategy: target.storyboard_strategy,
        resource_profile: target.resource_profile,
        metadata: { ...target.metadata, m64_artifact_id: null },
      },
      {
        reason: opts?.reason ?? `Rollback to verified version ${targetVersion}`,
        actor: opts?.actor ?? "operator",
        activate: target.capability_status !== "UNSUPPORTED",
      }
    );
  }

  compareVersions(templateId: string, fromVersion: string, toVersion: string): TemplateVersionComparison {
    const a = this.getTemplate(templateId, fromVersion);
    const b = this.getTemplate(templateId, toVersion);
    if (!a || !b) throw new Error(`M67_VERSION_NOT_FOUND: ${templateId} (${fromVersion} vs ${toVersion})`);

    const changed: string[] = [];
    const keys: Array<keyof ProductionTemplate> = [
      "name",
      "description",
      "capability_status",
      "supported_domains",
      "supported_topics",
      "visual_strategy",
      "script_strategy",
      "storyboard_strategy",
      "rendering_strategy",
      "resource_profile",
      "knowledge_policy",
      "quality_policy",
    ];
    for (const k of keys) {
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) changed.push(String(k));
    }

    const setA = new Set(a.component_ids);
    const setB = new Set(b.component_ids);
    const added = b.component_ids.filter((c) => !setA.has(c));
    const removed = a.component_ids.filter((c) => !setB.has(c));
    if (added.length > 0 || removed.length > 0) changed.push("component_ids");

    return {
      template_id: templateId,
      from_version: fromVersion,
      to_version: toVersion,
      changed_fields: changed,
      added_components: added,
      removed_components: removed,
      capability_changed: a.capability_status !== b.capability_status,
      breaking_workflow_change: removed.length > 0,
    };
  }

  getTemplate(templateId: string, version?: string): ProductionTemplate | null {
    if (version) {
      const row = this.db
        .prepare(`SELECT template_json FROM m67_template_versions WHERE template_id = ? AND version = ?`)
        .get(templateId, version) as { template_json: string } | undefined;
      return row ? parseJson<ProductionTemplate | null>(row.template_json, null) : null;
    }

    const head = this.db
      .prepare(`SELECT active_version, latest_version FROM m67_templates WHERE template_id = ?`)
      .get(templateId) as { active_version: string | null; latest_version: string } | undefined;
    if (!head) return null;
    return this.getTemplate(templateId, head.active_version ?? head.latest_version);
  }

  getVersionHistory(templateId: string): Array<{
    version: string;
    state: M67TemplateState;
    capability_status: M67CapabilityStatus;
    change_reason: string;
    actor: string;
    m64_artifact_id: string | null;
    created_at: string;
  }> {
    const rows = this.db
      .prepare(
        `SELECT version, state, capability_status, change_reason, actor, m64_artifact_id, created_at
         FROM m67_template_versions WHERE template_id = ? ORDER BY created_at ASC`
      )
      .all(templateId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      version: String(r.version),
      state: String(r.state) as M67TemplateState,
      capability_status: String(r.capability_status) as M67CapabilityStatus,
      change_reason: String(r.change_reason),
      actor: String(r.actor),
      m64_artifact_id: r.m64_artifact_id ? String(r.m64_artifact_id) : null,
      created_at: String(r.created_at),
    }));
  }

  listTemplates(filter?: {
    category?: M67DomainCategory;
    capability_status?: M67CapabilityStatus;
    state?: M67TemplateState;
    search?: string;
  }): ProductionTemplate[] {
    const heads = this.db
      .prepare(`SELECT template_id, active_version, latest_version FROM m67_templates ORDER BY category ASC, template_id ASC`)
      .all() as Array<{ template_id: string; active_version: string | null; latest_version: string }>;

    const q = filter?.search?.trim().toLowerCase() ?? "";
    const out: ProductionTemplate[] = [];
    for (const h of heads) {
      const tpl = this.getTemplate(h.template_id, h.active_version ?? h.latest_version);
      if (!tpl) continue;
      if (filter?.category && tpl.category !== filter.category) continue;
      if (filter?.capability_status && tpl.capability_status !== filter.capability_status) continue;
      if (filter?.state && tpl.state !== filter.state) continue;
      if (q) {
        const hay = [
          tpl.template_id,
          tpl.name,
          tpl.description,
          tpl.category,
          ...tpl.supported_domains,
          ...tpl.supported_topics,
          ...tpl.metadata.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      out.push(tpl);
    }
    return out;
  }

  getDomainCoverageMatrix(): Array<{
    category: M67DomainCategory;
    total: number;
    implemented: number;
    partial: number;
    experimental: number;
    unsupported: number;
    m42_domain_status: string;
  }> {
    const all = this.listTemplates();
    const m42Map = new Map(domainCapabilityMatrix().map((d) => [d.domainId, d.capability]));
    const byCat = new Map<M67DomainCategory, ProductionTemplate[]>();
    for (const t of all) {
      const arr = byCat.get(t.category) ?? [];
      arr.push(t);
      byCat.set(t.category, arr);
    }
    return Array.from(byCat.entries()).map(([category, items]) => ({
      category,
      total: items.length,
      implemented: items.filter((i) => i.capability_status === "IMPLEMENTED").length,
      partial: items.filter((i) => i.capability_status === "PARTIAL").length,
      experimental: items.filter((i) => i.capability_status === "EXPERIMENTAL").length,
      unsupported: items.filter((i) => i.capability_status === "UNSUPPORTED").length,
      m42_domain_status: m42Map.get(items[0]!.supported_domains[0]!) ?? "UNSUPPORTED",
    }));
  }

  // ── Phase E: 10-Step Adaptive Template Selection Engine ────────────────────

  /**
   * Selects the best production template based on real M4.2 domain detection,
   * concept & visual requirements, scientific validation needs, capability
   * availability, and host resource constraints — NEVER name-only matching.
   */
  selectTemplate(req: TemplateSelectionRequest): TemplateSelectionResult {
    const topicLower = req.topic.trim().toLowerCase();
    const detected = detectDomain(req.topic);
    const domain = req.domain_hint ?? detected.domainId;
    const concept = detected.conceptId;
    const host = measureHostResources();
    const ramCap = req.max_ram_mb ?? host.freeRamMb;
    const allTemplates = this.listTemplates();

    const scored: TemplateSelectionCandidate[] = allTemplates.map((tpl) => {
      let score = 0;
      const reasons: string[] = [];
      const missing: string[] = [];

      // 1. Domain match via real M4.2 detection
      const domainMatch = Boolean(domain && tpl.supported_domains.includes(domain));
      if (domainMatch) {
        score += 30;
        reasons.push(`Matches M4.2 detected domain '${domain}'`);
      }

      // 2. Topic & concept semantic match (token overlap against supported_topics)
      let exactTopicHit = false;
      for (const st of tpl.supported_topics) {
        const stLower = st.toLowerCase();
        if (topicLower.includes(stLower)) {
          exactTopicHit = true;
          score += 50;
          reasons.push(`Exact topic/concept match: '${st}'`);
          break;
        }
        const words = stLower.split(/\s+/).filter((w) => w.length > 3);
        const hits = words.filter((w) => topicLower.includes(w));
        if (hits.length > 0) {
          score += hits.length * 12;
          reasons.push(`Concept keyword alignment: [${hits.join(", ")}]`);
        }
      }
      if (concept && tpl.supported_topics.some((t) => t.replace(/\s+/g, "_").includes(concept))) {
        exactTopicHit = true;
        score += 25;
        reasons.push(`Matches M4.2 conceptId '${concept}'`);
      }

      // 3. Capability & resource availability
      if (tpl.capability_status === "IMPLEMENTED") {
        score += 20;
        reasons.push("Capability status: IMPLEMENTED (verified M4.2/M4.4 pipeline)");
      } else if (tpl.capability_status === "PARTIAL") {
        score += 10;
        reasons.push("Capability status: PARTIAL (usable with explicit limitations)");
      } else if (tpl.capability_status === "EXPERIMENTAL") {
        score += 2;
        missing.push("experimental_domain_coverage");
      } else {
        score -= 40;
        missing.push(...tpl.required_capabilities);
        reasons.push("Capability status: UNSUPPORTED (blocked from ungrounded production)");
      }

      if (tpl.rendering_strategy.requires_gpu && !host.gpuAvailable) {
        score -= 50;
        missing.push("gpu_renderer");
      }
      if (tpl.resource_profile.ram_mb > ramCap) {
        score -= 20;
        missing.push(`ram_${tpl.resource_profile.ram_mb}mb`);
      }
      if (req.aspect_ratio && !tpl.input_schema.supported_orientations.includes(req.aspect_ratio)) {
        score -= 10;
        missing.push(`orientation:${req.aspect_ratio}`);
      }

      let matchTier: M67MatchTier;
      if (tpl.capability_status === "UNSUPPORTED") {
        matchTier = "UNSUPPORTED";
      } else if (exactTopicHit && domainMatch && tpl.capability_status === "IMPLEMENTED" && missing.length === 0) {
        matchTier = "EXACT_MATCH";
      } else if (domainMatch && tpl.capability_status === "IMPLEMENTED") {
        matchTier = "COMPATIBLE_ADAPTATION";
      } else if (domainMatch || exactTopicHit) {
        matchTier = "PARTIAL_SUPPORT";
      } else {
        matchTier = "UNSUPPORTED";
      }

      return {
        template_id: tpl.template_id,
        version: tpl.version,
        name: tpl.name,
        category: tpl.category,
        capability_status: tpl.capability_status,
        match_tier: matchTier,
        score,
        reasons,
        missing_capabilities: Array.from(new Set(missing)),
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0] ?? null;
    const bestTpl = best ? this.getTemplate(best.template_id, best.version) : null;

    return {
      topic: req.topic,
      detected_domain: domain,
      detected_concept: concept,
      selected: best,
      match_tier: best?.match_tier ?? "UNSUPPORTED",
      explanation: best
        ? `Selected ${best.template_id}@${best.version} (${best.match_tier}, capability=${best.capability_status}): ${best.reasons.join("; ")}`
        : "No compatible template found",
      required_visual_representations: bestTpl?.visual_strategy.primary_representations ?? [],
      scientific_validation_requirements: bestTpl
        ? [
            "require_claim_provenance",
            "block_on_critical_contradiction",
            ...(bestTpl.knowledge_policy.require_explicit_limitations ? ["require_explicit_limitations"] : []),
            ...(bestTpl.visual_strategy.require_finite_geometry ? ["require_finite_geometry"] : []),
          ]
        : [],
      alternatives: scored.slice(1, 5),
      selected_at: new Date().toISOString(),
    };
  }

  // ── Phase G: Adaptive Production Planning ──────────────────────────────────

  buildAdaptiveProductionPlan(req: TemplateSelectionRequest): AdaptiveProductionPlan {
    const selection = this.selectTemplate(req);
    if (!selection.selected) {
      throw new Error(`M67_NO_TEMPLATE_AVAILABLE: cannot plan topic '${req.topic}'`);
    }
    const tpl = this.getTemplate(selection.selected.template_id, selection.selected.version)!;
    const host = measureHostResources();
    const complexity = req.complexity ?? tpl.explanation_strategy.default_complexity;
    const duration = Math.max(30, Math.min(120, req.desired_duration_sec ?? 52));
    const orientation = req.aspect_ratio ?? "vertical_9x16";
    const decisions: string[] = [];

    // Adapt narrative components while preserving mandatory scientific limitations
    const components: M67ComponentId[] = [...tpl.component_ids];
    if (complexity === "advanced" && !components.includes("misconception_correction") && components.includes("concept_explanation")) {
      const idx = components.indexOf("limitations");
      if (idx > 0) {
        components.splice(idx, 0, "misconception_correction");
        decisions.push("Added 'misconception_correction' component for advanced complexity");
      }
    }

    // Adapt scene count, narration pace & subtitle density for duration & complexity
    const sceneCount = Math.max(4, Math.min(10, Math.round(duration / 8)));
    const narrationWpm = complexity === "beginner" ? 132 : complexity === "advanced" ? 152 : tpl.script_strategy.target_wpm;
    const subtitleDensity: "compact" | "balanced" | "detailed" =
      orientation === "vertical_9x16" ? "compact" : complexity === "advanced" ? "detailed" : "balanced";
    decisions.push(
      `Adapted scene_count=${sceneCount} for ${duration}s target, narration_wpm=${narrationWpm} (${complexity}), subtitle_density=${subtitleDensity} (${orientation})`
    );

    // Adapt rendering profile to orientation & measured host RAM (never compromising accuracy)
    const res =
      orientation === "landscape_16x9"
        ? tpl.rendering_strategy.landscape_resolution
        : tpl.rendering_strategy.vertical_resolution;
    const uses3d = tpl.visual_strategy.uses_3d && host.freeRamMb >= 1024;
    if (tpl.visual_strategy.uses_3d && !uses3d) {
      decisions.push(`Downgraded 3D to deterministic 2D due to low free RAM (${host.freeRamMb}MB)`);
    }

    const animDensity: "low" | "medium" | "high" =
      complexity === "beginner" ? "medium" : uses3d ? "high" : tpl.animation_strategy.default_density;

    const validation = validateProductionTemplate(tpl);
    const executable = validation.ok && tpl.capability_status !== "UNSUPPORTED";
    if (!executable) {
      decisions.push(`Execution BLOCKED: capability=${tpl.capability_status}, validation_ok=${validation.ok}`);
    }

    return {
      plan_id: `m67plan-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      topic: req.topic,
      selected_template_id: tpl.template_id,
      selected_template_version: tpl.version,
      capability_status: tpl.capability_status,
      match_tier: selection.match_tier,
      alternative_template_ids: selection.alternatives.map((a) => `${a.template_id}@${a.version}`),
      selection_reasons: selection.selected.reasons,
      missing_capabilities: selection.selected.missing_capabilities,
      adapted_parameters: {
        narrative_components: components,
        explanation_order: components,
        visual_style: `${tpl.visual_strategy.primary_representations.join(" + ")} (${uses3d ? "3D CPU" : "2D deterministic"})`,
        scene_count: sceneCount,
        animation_density: animDensity,
        narration_wpm: narrationWpm,
        subtitle_density: subtitleDensity,
        rendering_profile: {
          width: res.width,
          height: res.height,
          fps: tpl.rendering_strategy.default_fps,
          codec: "h264",
          uses_3d: uses3d,
        },
        qc_thresholds: {
          scientific_accuracy_hard_gate: true,
          require_explicit_limitations: true,
          max_subtitle_overflow_sec: 0.25,
        },
      },
      adaptation_decisions: decisions,
      expected_artifacts: ["RESEARCH_DOCUMENT", "EXPLANATION_PLAN", "SCRIPT", "STORYBOARD", "FINAL_VIDEO", "QC_REPORT"],
      resource_estimate: {
        cpu_units: tpl.resource_profile.cpu_units,
        ram_mb: tpl.resource_profile.ram_mb,
        disk_mb: tpl.resource_profile.disk_mb,
        estimated_duration_sec: duration,
      },
      validation_requirements: selection.scientific_validation_requirements,
      known_limitations: tpl.metadata.known_limitations,
      executable,
      created_at: new Date().toISOString(),
    };
  }

  // ── Phase I: Template Execution & Historical Pinning ───────────────────────

  recordTemplateExecution(input: Omit<TemplateExecutionRecord, "execution_record_id" | "executed_at">): TemplateExecutionRecord {
    const rec: TemplateExecutionRecord = {
      execution_record_id: `tplexec-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      executed_at: new Date().toISOString(),
      ...input,
    };

    this.db
      .prepare(
        `INSERT INTO m67_template_executions
         (execution_record_id, template_id, template_version, job_id, workflow_execution_id, topic, domain_id,
          selection_explanation, adaptation_decisions_json, status, artifact_ids_json, mp4_path, mp4_sha256,
          scientific_qc_verdict, technical_qc_verdict, human_review_status, render_duration_ms, measured_cpu_ms,
          measured_peak_ram_mb, retry_count, qc_failure_categories_json, scientific_failure_count,
          integrity_failure_count, executed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        rec.execution_record_id,
        rec.template_id,
        rec.template_version,
        rec.job_id,
        rec.workflow_execution_id,
        rec.topic,
        rec.domain_id,
        rec.selection_explanation,
        JSON.stringify(rec.adaptation_decisions),
        rec.status,
        JSON.stringify(rec.artifact_ids),
        rec.mp4_path,
        rec.mp4_sha256,
        rec.scientific_qc_verdict,
        rec.technical_qc_verdict,
        rec.human_review_status,
        rec.render_duration_ms,
        rec.measured_cpu_ms,
        rec.measured_peak_ram_mb,
        rec.retry_count,
        JSON.stringify(rec.qc_failure_categories),
        rec.scientific_failure_count,
        rec.integrity_failure_count,
        rec.executed_at
      );
    return rec;
  }

  listTemplateExecutions(filter?: { template_id?: string; job_id?: string; limit?: number }): TemplateExecutionRecord[] {
    const clauses: string[] = [];
    const args: Array<string | number> = [];
    if (filter?.template_id) {
      clauses.push("template_id = ?");
      args.push(filter.template_id);
    }
    if (filter?.job_id) {
      clauses.push("job_id = ?");
      args.push(filter.job_id);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    args.push(filter?.limit ?? 100);
    const rows = this.db
      .prepare(`SELECT * FROM m67_template_executions ${where} ORDER BY executed_at DESC LIMIT ?`)
      .all(...args) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      execution_record_id: String(r.execution_record_id),
      template_id: String(r.template_id),
      template_version: String(r.template_version),
      job_id: String(r.job_id),
      workflow_execution_id: r.workflow_execution_id ? String(r.workflow_execution_id) : null,
      topic: String(r.topic),
      domain_id: r.domain_id ? String(r.domain_id) : null,
      selection_explanation: String(r.selection_explanation),
      adaptation_decisions: parseJson<string[]>(String(r.adaptation_decisions_json), []),
      status: String(r.status) as TemplateExecutionRecord["status"],
      artifact_ids: parseJson<string[]>(String(r.artifact_ids_json), []),
      mp4_path: r.mp4_path ? String(r.mp4_path) : null,
      mp4_sha256: r.mp4_sha256 ? String(r.mp4_sha256) : null,
      scientific_qc_verdict: String(r.scientific_qc_verdict),
      technical_qc_verdict: String(r.technical_qc_verdict),
      human_review_status: "NOT_VERIFIED",
      render_duration_ms: r.render_duration_ms !== null ? Number(r.render_duration_ms) : null,
      measured_cpu_ms: r.measured_cpu_ms !== null ? Number(r.measured_cpu_ms) : null,
      measured_peak_ram_mb: r.measured_peak_ram_mb !== null ? Number(r.measured_peak_ram_mb) : null,
      retry_count: Number(r.retry_count ?? 0),
      qc_failure_categories: parseJson<string[]>(String(r.qc_failure_categories_json), []),
      scientific_failure_count: Number(r.scientific_failure_count ?? 0),
      integrity_failure_count: Number(r.integrity_failure_count ?? 0),
      executed_at: String(r.executed_at),
    }));
  }

  /**
   * Executes a topic end-to-end through Selection -> Validation -> Adaptive Plan ->
   * M6.6 Multi-Job Dispatch -> Execution -> Historical Template Pinning.
   */
  async executeTemplateProduction(
    req: TemplateSelectionRequest & { owner_id?: string; idempotency_key?: string },
    producer: (ctx: {
      plan: AdaptiveProductionPlan;
      template: ProductionTemplate;
      jobId: string;
    }) => Promise<{
      status: "COMPLETED" | "PARTIAL" | "FAILED";
      workflow_execution_id?: string | null;
      artifact_ids?: string[];
      mp4_path?: string | null;
      mp4_sha256?: string | null;
      scientific_qc_verdict: string;
      technical_qc_verdict: string;
      render_duration_ms?: number | null;
      measured_cpu_ms?: number | null;
      measured_peak_ram_mb?: number | null;
      qc_failure_categories?: string[];
      scientific_failure_count?: number;
      integrity_failure_count?: number;
    }>
  ): Promise<{ plan: AdaptiveProductionPlan; execution: TemplateExecutionRecord }> {
    const plan = this.buildAdaptiveProductionPlan(req);
    const template = this.getTemplate(plan.selected_template_id, plan.selected_template_version)!;

    if (!plan.executable) {
      const blocked = this.recordTemplateExecution({
        template_id: template.template_id,
        template_version: template.version,
        job_id: `blocked-${Date.now()}`,
        workflow_execution_id: null,
        topic: req.topic,
        domain_id: template.supported_domains[0] ?? null,
        selection_explanation: plan.selection_reasons.join("; "),
        adaptation_decisions: plan.adaptation_decisions,
        status: "BLOCKED",
        artifact_ids: [],
        mp4_path: null,
        mp4_sha256: null,
        scientific_qc_verdict: "BLOCKED_UNSUPPORTED_TEMPLATE",
        technical_qc_verdict: "NOT_EXECUTED",
        human_review_status: "NOT_VERIFIED",
        render_duration_ms: null,
        measured_cpu_ms: null,
        measured_peak_ram_mb: null,
        retry_count: 0,
        qc_failure_categories: ["UNSUPPORTED_TEMPLATE"],
        scientific_failure_count: 0,
        integrity_failure_count: 0,
      });
      return { plan, execution: blocked };
    }

    let jobId = `m67job-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    let out: Awaited<ReturnType<typeof producer>> | null = null;

    if (this.multiJobEngine) {
      const submitted = this.multiJobEngine.submitJob({
        topic: req.topic,
        language: req.language ?? "en",
        orientation: req.aspect_ratio ?? "vertical_9x16",
        target_duration_sec: req.desired_duration_sec ?? 52,
        workflow_template_id: `${template.template_id}@${template.version}`,
        owner_id: req.owner_id ?? "m67-executor",
        idempotency_key: req.idempotency_key,
      });
      jobId = submitted.context.job_id;
      await this.multiJobEngine.executePendingJobs(
        async ({ context }) => {
          out = await producer({ plan, template, jobId: context.job_id });
          return {
            status: out.status,
            workflow_execution_id: out.workflow_execution_id ?? template.workflow_definition.id,
            artifact_ids: out.artifact_ids,
            measured_cpu_ms: out.measured_cpu_ms ?? undefined,
            measured_peak_ram_mb: out.measured_peak_ram_mb ?? undefined,
          };
        },
        { maxConcurrency: 1 }
      );
    } else {
      out = await producer({ plan, template, jobId });
    }

    const res = out ?? {
      status: "FAILED" as const,
      workflow_execution_id: null,
      artifact_ids: [],
      mp4_path: null,
      mp4_sha256: null,
      scientific_qc_verdict: "PRODUCER_FAILED",
      technical_qc_verdict: "PRODUCER_FAILED",
      render_duration_ms: null,
      measured_cpu_ms: null,
      measured_peak_ram_mb: null,
      qc_failure_categories: ["PRODUCER_EXCEPTION"],
      scientific_failure_count: 0,
      integrity_failure_count: 1,
    };
    const exec = this.recordTemplateExecution({
      template_id: template.template_id,
      template_version: template.version,
      job_id: jobId,
      workflow_execution_id: res.workflow_execution_id ?? template.workflow_definition.id,
      topic: req.topic,
      domain_id: template.supported_domains[0] ?? null,
      selection_explanation: plan.selection_reasons.join("; "),
      adaptation_decisions: plan.adaptation_decisions,
      status: res.status,
      artifact_ids: res.artifact_ids ?? [],
      mp4_path: res.mp4_path ?? null,
      mp4_sha256: res.mp4_sha256 ?? null,
      scientific_qc_verdict: res.scientific_qc_verdict,
      technical_qc_verdict: res.technical_qc_verdict,
      human_review_status: "NOT_VERIFIED",
      render_duration_ms: res.render_duration_ms ?? null,
      measured_cpu_ms: res.measured_cpu_ms ?? null,
      measured_peak_ram_mb: res.measured_peak_ram_mb ?? null,
      retry_count: 0,
      qc_failure_categories: res.qc_failure_categories ?? [],
      scientific_failure_count: res.scientific_failure_count ?? 0,
      integrity_failure_count: res.integrity_failure_count ?? 0,
    });
    return { plan, execution: exec };
  }

  // ── Phase J: Evidence-Based Performance Intelligence ───────────────────────

  getTemplatePerformance(templateId: string, version?: string): TemplatePerformanceSummary {
    const tpl = this.getTemplate(templateId, version);
    if (!tpl) throw new Error(`M67_TEMPLATE_NOT_FOUND: ${templateId}`);

    const execs = this.listTemplateExecutions({ template_id: templateId, limit: 500 }).filter(
      (e) => !version || e.template_version === version
    );

    const total = execs.length;
    const completed = execs.filter((e) => e.status === "COMPLETED").length;
    const failed = execs.filter((e) => e.status === "FAILED").length;
    const blocked = execs.filter((e) => e.status === "BLOCKED").length;

    const avg = (nums: number[]): number | null =>
      nums.length > 0 ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null;

    const renderDurs = execs.map((e) => e.render_duration_ms).filter((n): n is number => n !== null);
    const cpuMs = execs.map((e) => e.measured_cpu_ms).filter((n): n is number => n !== null);
    const ramMb = execs.map((e) => e.measured_peak_ram_mb).filter((n): n is number => n !== null);
    const qcFailures: Record<string, number> = {};
    let sciFailures = 0;
    let intFailures = 0;

    for (const e of execs) {
      sciFailures += e.scientific_failure_count;
      intFailures += e.integrity_failure_count;
      for (const c of e.qc_failure_categories) {
        qcFailures[c] = (qcFailures[c] ?? 0) + 1;
      }
    }

    return {
      template_id: tpl.template_id,
      template_version: tpl.version,
      measured: {
        total_executions: total,
        completed_count: completed,
        failed_count: failed,
        blocked_count: blocked,
        workflow_success_rate: total > 0 ? Number((completed / total).toFixed(3)) : null,
        avg_render_duration_ms: avg(renderDurs),
        avg_cpu_ms: avg(cpuMs),
        avg_peak_ram_mb: avg(ramMb),
        avg_retry_frequency: total > 0 ? Number((execs.reduce((a, e) => a + e.retry_count, 0) / total).toFixed(3)) : null,
        qc_failure_categories: qcFailures,
        scientific_validation_failures: sciFailures,
        artifact_integrity_failures: intFailures,
        paid_api_cost_usd: 0,
      },
      estimated: {
        expected_cpu_units: tpl.resource_profile.cpu_units,
        expected_ram_mb: tpl.resource_profile.ram_mb,
        expected_disk_mb: tpl.resource_profile.disk_mb,
      },
      unknown: {
        audience_engagement_rate: "UNKNOWN",
        viewer_retention_curve: "UNKNOWN",
        human_pedagogical_rating: "UNKNOWN",
      },
    };
  }

  // ── Phase K: Bounded Traceable Recommendations ─────────────────────────────

  /**
   * Generates bounded, evidence-backed recommendations for a template.
   * NEVER auto-modifies ACTIVE templates or source code (`auto_applied: false`).
   */
  generateRecommendations(templateId: string): TemplateRecommendation[] {
    const tpl = this.getTemplate(templateId);
    if (!tpl) throw new Error(`M67_TEMPLATE_NOT_FOUND: ${templateId}`);
    const perf = this.getTemplatePerformance(templateId);
    const recs: TemplateRecommendation[] = [];

    const addRec = (
      type: TemplateRecommendation["recommendation_type"],
      summary: string,
      evidence: string[],
      benefit: string,
      risk: string,
      validationReq: string
    ) => {
      const rec: TemplateRecommendation = {
        recommendation_id: `trec-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        affected_template_id: tpl.template_id,
        affected_version: tpl.version,
        recommendation_type: type,
        summary,
        evidence,
        expected_benefit: benefit,
        potential_risk: risk,
        validation_requirement: validationReq,
        status: "PENDING_REVIEW",
        auto_applied: false,
        created_at: new Date().toISOString(),
      };
      this.db
        .prepare(
          `INSERT INTO m67_template_recommendations
           (recommendation_id, affected_template_id, affected_version, recommendation_type, summary,
            evidence_json, expected_benefit, potential_risk, validation_requirement, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          rec.recommendation_id,
          rec.affected_template_id,
          rec.affected_version,
          rec.recommendation_type,
          rec.summary,
          JSON.stringify(rec.evidence),
          rec.expected_benefit,
          rec.potential_risk,
          rec.validation_requirement,
          rec.status,
          rec.created_at
        );
      recs.push(rec);
    };

    if (!tpl.component_ids.includes("misconception_correction")) {
      addRec(
        "ADD_MISCONCEPTION_CORRECTION",
        `Add 'misconception_correction' scene component to ${tpl.template_id}`,
        [`Current component sequence (${tpl.component_ids.join(", ")}) omits explicit misconception correction`],
        "Reduces student conceptual errors without altering validated scientific claims",
        "Adds ~5s duration; requires script pacing adjustment for 52s reels",
        "Must create new semver version and pass 6-layer validateProductionTemplate()"
      );
    }

    if (perf.measured.scientific_validation_failures > 0) {
      addRec(
        "ADD_SCIENTIFIC_LIMITATIONS",
        `Strengthen scientific limitations & assumptions disclosure on ${tpl.template_id}`,
        [`Measured ${perf.measured.scientific_validation_failures} scientific validation failure(s) across ${perf.measured.total_executions} executions`],
        "Prevents scientific gate rejections by surfacing model boundaries early",
        "Slightly increases caption text density",
        "Must pass M6.5 scientific gate + M6.7 KNOWLEDGE & QUALITY layers"
      );
    }

    if (perf.measured.avg_render_duration_ms !== null && perf.measured.avg_render_duration_ms > 45_000) {
      addRec(
        "ADJUST_RENDER_PROFILE",
        `Review CPU render profile for ${tpl.template_id} (avg ${perf.measured.avg_render_duration_ms}ms)`,
        [`Measured avg_render_duration_ms=${perf.measured.avg_render_duration_ms}ms across ${perf.measured.total_executions} runs`],
        "Improves multi-job render queue throughput under bounded CPU slots",
        "Over-aggressive bitrate reduction could trigger visual QA warnings",
        "Must pass FFprobe + M5 independent QA verification on new version"
      );
    }

    if (tpl.metadata.known_limitations.length === 0) {
      addRec(
        "ADD_SCIENTIFIC_LIMITATIONS",
        `Document explicit known_limitations metadata for ${tpl.template_id}`,
        ["Template metadata.known_limitations is currently empty"],
        "Improves scientific transparency for downstream explanation planners",
        "None",
        "Must create new version and pass KNOWLEDGE validation"
      );
    }

    return recs;
  }

  listRecommendations(templateId?: string): TemplateRecommendation[] {
    const rows = templateId
      ? (this.db
          .prepare(`SELECT * FROM m67_template_recommendations WHERE affected_template_id = ? ORDER BY created_at DESC`)
          .all(templateId) as Array<Record<string, unknown>>)
      : (this.db
          .prepare(`SELECT * FROM m67_template_recommendations ORDER BY created_at DESC LIMIT 100`)
          .all() as Array<Record<string, unknown>>);
    return rows.map((r) => ({
      recommendation_id: String(r.recommendation_id),
      affected_template_id: String(r.affected_template_id),
      affected_version: String(r.affected_version),
      recommendation_type: String(r.recommendation_type) as TemplateRecommendation["recommendation_type"],
      summary: String(r.summary),
      evidence: parseJson<string[]>(String(r.evidence_json), []),
      expected_benefit: String(r.expected_benefit),
      potential_risk: String(r.potential_risk),
      validation_requirement: String(r.validation_requirement),
      status: String(r.status) as TemplateRecommendation["status"],
      auto_applied: false,
      created_at: String(r.created_at),
    }));
  }

  getOverview() {
    const templates = this.listTemplates();
    return {
      totalTemplates: templates.length,
      domainCoverage: this.getDomainCoverageMatrix(),
      components: listSceneComponents(),
      templates: templates.map((t) => ({
        template_id: t.template_id,
        name: t.name,
        version: t.version,
        state: t.state,
        capability_status: t.capability_status,
        category: t.category,
        supported_domains: t.supported_domains,
        supported_topics: t.supported_topics,
        component_ids: t.component_ids,
        known_limitations: t.metadata.known_limitations,
      })),
      recentExecutions: this.listTemplateExecutions({ limit: 30 }),
      recommendations: this.listRecommendations(),
    };
  }
}
