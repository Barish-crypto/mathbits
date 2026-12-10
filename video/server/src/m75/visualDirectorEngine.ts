/**
 * M7.5 — Autonomous Visual Director Engine.
 *
 * Transforms M7.4 ExplanationPlan (and M7.1–M7.3 verified knowledge) into an
 * executable, versioned, scientifically constrained VisualDirectionPlan backed by:
 * - Real runtime capability probes & M6.3 resource adaptation
 * - M6.2 workflow DAG validation (`wf-m75-*`)
 * - M6.4 immutable CAS artifact persistence (SHA256)
 * - M6.5 source->explanation->visual traceability
 * - M6.8 telemetry
 * - Real M4.4 scene execution (`renderM44SceneToMp4` + FFprobe + SHA256 + PNG frame extraction)
 */
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import type { DomainId } from "../domains/types.js";
import { probeMediaFile } from "../m43/qualityGates.js";
import { M44AssetManager, sha256File } from "../m44/assetManager.js";
import { runM44VisualAndScientificQc } from "../m44/qualityIntegration.js";
import { renderM44SceneToMp4 } from "../m44/renderer.js";
import { verifyScientificMotionSync } from "../m44/scientificMotion.js";
import { validateWorkflowDefinition } from "../m62/dagValidator.js";
import type { WorkflowDefinition } from "../m62/types.js";
import { getSharedM64Registry } from "../m64/index.js";
import { getSharedM65Engine } from "../m65/index.js";
import { M68TelemetryStore } from "../m68/telemetryStore.js";
import { getSharedM74Engine } from "../m74/index.js";
import type { ExplanationPlan } from "../m74/types.js";
import type { AuthUser } from "../security/authMiddleware.js";
import { getFFmpegCommand } from "../utils/platform.js";
import {
  planAssetRequirements,
  planCameraDirection,
  planLightingAndColorDirection,
  planMotionAndTimelineSync,
  selectVisualStyle,
} from "./cameraLightingMotionAssets.js";
import { planM75ResourceAdaptation, probeM75RuntimeCapabilities } from "./capabilitiesAndResources.js";
import { buildM44SceneFromVisualPlan } from "./m44SceneBuilders.js";
import { evaluateVisualDirectionQuality, runBoundedVisualRefinement } from "./qualityAndRefinement.js";
import {
  buildRepresentationDecisions,
  composeAdaptiveScenes,
  resolveScientificVisualProfile,
} from "./representationAndComposition.js";
import {
  M75_SCHEMA_VERSION,
  type M75GenerateRequest,
  type M75Render3DClassification,
  type VisualDirectionPlan,
} from "./types.js";

const execFileAsync = promisify(execFile);

export interface M75RealRenderOutput {
  visual_plan_id: string;
  topic: string;
  domain: string;
  concept_id: string;
  m44_builder_id: string;
  render_3d_classification: M75Render3DClassification;
  mp4_path: string;
  mp4_size_bytes: number;
  mp4_sha256: string;
  svg_keyframe_paths: string[];
  png_frame_paths: string[];
  ffprobe: {
    duration_sec: number | null;
    width: number | null;
    height: number | null;
    video_codec: string | null;
    fps: number | null;
    bitrate_kbps: number | null;
    frame_count: number | null;
  };
  scientific_motion_sync: { ok: boolean; errors: string[]; checked_samples: number };
  m44_qc_verdict: string;
  render_metrics: {
    backend: string;
    render_duration_ms: number;
    render_fps: number;
    peak_memory_mb: number;
    frames_rendered: number;
    frames_from_cache: number;
    gpu_used: boolean;
  };
  m64_mp4_artifact_id: string;
}

const VALID_DOMAINS = new Set<DomainId>([
  "mathematics",
  "physics",
  "chemistry",
  "biology",
  "astronomy",
  "computer_science",
  "algorithms",
  "engineering",
  "geography",
  "economics",
]);

function normalizeDomainId(d: string): DomainId {
  return VALID_DOMAINS.has(d as DomainId) ? (d as DomainId) : "physics";
}

function buildM75WorkflowDag(visualPlanId: string, domain: string): {
  workflow_id: string;
  dag_valid: boolean;
  node_ids: string[];
} {
  const now = new Date().toISOString();
  const wf: WorkflowDefinition = {
    id: `wf-m75-${visualPlanId}`,
    name: `M7.5 Autonomous Visual Director (${domain})`,
    description: "M7.4 ExplanationPlan -> Capability Probe -> Representation -> Scene/Camera/Motion -> Visual Quality Gate",
    version: "1.0.0",
    nodes: [
      {
        id: "m75_capability_probe",
        name: "Runtime Visual Capability & M6.3 Resource Probe",
        type: "TASK",
        description: "Measure CPU/RAM/FFmpeg/3D capability and plan honest resource downgrades",
        handler_key: "m75.capability_probe",
        input_contract: { contract_type: "m75.in", required_fields: ["topic"] },
        output_contract: { contract_type: "m75.caps", required_fields: ["runtime_capabilities"] },
        dependencies: [],
        execution_mode: "LOCAL",
        timeout_ms: 5_000,
        retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
        resource_requirements: { cpu_units: 1, ram_mb: 64, gpu_required: false },
        failure_policy: "FAIL_FAST",
        validation_policy: { required_output_fields: ["runtime_capabilities"] },
      },
      {
        id: "m75_scene_and_camera_plan",
        name: "Representation, Scene Composition, Camera, Lighting & Motion Planning",
        type: "TASK",
        description: "Build 2D/3D representation decisions, adaptive scenes, camera moves, and timeline-synced motion",
        handler_key: "m75.scene_plan",
        input_contract: { contract_type: "m75.caps", required_fields: ["runtime_capabilities"] },
        output_contract: { contract_type: "m75.draft", required_fields: ["scene_sequence", "camera_direction"] },
        dependencies: ["m75_capability_probe"],
        execution_mode: "LOCAL",
        timeout_ms: 10_000,
        retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
        resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
        failure_policy: "FAIL_FAST",
        validation_policy: { required_output_fields: ["scene_sequence"] },
      },
      {
        id: "m75_visual_quality_gate",
        name: "15-Dimension Visual Quality & Scientific Hard Gate",
        type: "VALIDATION",
        description: "Evaluate visual quality dimensions, enforce scientific hard gates, run bounded refinement & persist M6.4/M6.5",
        handler_key: "m75.quality_gate",
        input_contract: { contract_type: "m75.draft", required_fields: ["scene_sequence"] },
        output_contract: { contract_type: "m75.plan", required_fields: ["status", "quality_report"] },
        dependencies: ["m75_scene_and_camera_plan"],
        execution_mode: "LOCAL",
        timeout_ms: 10_000,
        retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
        resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
        failure_policy: "FAIL_FAST",
        validation_policy: { required_output_fields: ["quality_report"], scientific_hard_gate: true },
      },
    ],
    edges: [
      { id: "e-m75-1", from: "m75_capability_probe", to: "m75_scene_and_camera_plan", dependency_type: "DATA" },
      { id: "e-m75-2", from: "m75_scene_and_camera_plan", to: "m75_visual_quality_gate", dependency_type: "DATA" },
    ],
    input_schema: { contract_type: "m75.wf.in", required_fields: ["topic"] },
    output_schema: { contract_type: "m75.wf.out", required_fields: ["status", "quality_report"] },
    resource_requirements: { cpu_units: 1, ram_mb: 256, gpu_required: false },
    retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
    validation_rules: ["DAG_ACYCLIC", "SCIENTIFIC_HARD_GATE"],
    execution_policy: { max_concurrency: 1, allow_parallel: false, fallback_to_sequential: true, max_subworkflow_depth: 1, fail_fast_on_scientific_error: true },
    timeout_policy: { workflow_timeout_ms: 45_000, default_node_timeout_ms: 15_000 },
    created_at: now,
    updated_at: now,
  };
  const check = validateWorkflowDefinition(wf);
  return {
    workflow_id: wf.id,
    dag_valid: check.valid,
    node_ids: wf.nodes.map((n) => n.id),
  };
}

export class AutonomousVisualDirectorEngine {
  private readonly db: DatabaseSync;
  private readonly telemetry: M68TelemetryStore;

  constructor(db?: DatabaseSync) {
    this.db = db ?? getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
    this.telemetry = new M68TelemetryStore({
      db: this.db,
      logDir: path.join(os.tmpdir(), "ueai-m68-logs"),
    });
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m75_visual_plans (
        visual_plan_id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        idempotency_key TEXT,
        topic TEXT NOT NULL,
        domain TEXT NOT NULL,
        explanation_id TEXT NOT NULL,
        status TEXT NOT NULL,
        version INTEGER NOT NULL,
        m64_artifact_id TEXT NOT NULL,
        plan_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m75_owner_created ON m75_visual_plans(owner_id, created_at DESC);
    `);
  }

  async generateVisualDirectionPlan(req: M75GenerateRequest & { persist?: boolean }): Promise<{
    plan: VisualDirectionPlan;
    deduplicated: boolean;
  }> {
    const t0 = Date.now();
    const ownerId = req.owner_id?.trim() || "system";
    const topic = req.topic?.trim();
    const persist = req.persist !== false;
    if (!topic) throw new Error("M7.5 topic is required");

    // 1. Idempotency check
    if (persist && req.idempotency_key?.trim()) {
      const hit = this.db
        .prepare("SELECT plan_json FROM m75_visual_plans WHERE owner_id = ? AND idempotency_key = ? LIMIT 1")
        .get(ownerId, req.idempotency_key.trim()) as { plan_json: string } | undefined;
      if (hit) {
        return { plan: JSON.parse(hit.plan_json) as VisualDirectionPlan, deduplicated: true };
      }
    }

    // 2. Reuse M7.4 ExplanationPlan
    const m74 = getSharedM74Engine({ db: this.db });
    let explanation: ExplanationPlan | null = null;
    if (req.explanation_id?.trim()) {
      const lookup = m74.getExplanationPlanById(req.explanation_id.trim(), {
        id: ownerId,
        email: `${ownerId}@local`,
        role: "admin",
      });
      if (lookup.found && lookup.plan) explanation = lookup.plan;
    }
    if (!explanation) {
      explanation = await m74.generateExplanationPlan({
        topic,
        owner_id: ownerId,
        duration_sec: req.config?.target_duration_sec ?? 36,
        persist: false,
      });
    }

    // 3. Probe ACTUAL runtime capabilities & resolve domain visual profile
    const capabilities = await probeM75RuntimeCapabilities();
    const profile = resolveScientificVisualProfile(topic, normalizeDomainId(explanation.domain), explanation);
    const aspectRatio = req.config?.aspect_ratio ?? "vertical_9x16";
    const targetDur = Math.max(
      15,
      req.config?.target_duration_sec ??
        Math.round(explanation.explanation_segments.reduce((s, seg) => s + seg.estimated_duration, 0))
    );

    const pref = req.config?.dimension_preference ?? "AUTO";
    const wants3D = pref === "3D" ? true : pref === "2D" ? false : profile.prefers_3d;

    // 4. M6.3 Resource-aware adaptation
    const { estimates: resourceEstimates, effectiveUses3D } = planM75ResourceAdaptation({
      aspectRatio,
      durationSec: targetDur,
      wants3D,
      sceneCount: explanation.explanation_segments.length,
      capabilities,
    });

    // 5. Representation intelligence + honest 2D/3D classification
    const repDecisions = buildRepresentationDecisions({
      explanation,
      profile,
      capabilities,
      config: req.config,
      effectiveUses3D,
    });
    const primary3DClass: M75Render3DClassification =
      repDecisions[0]?.render_3d_classification ?? (effectiveUses3D ? "TRUE_3D_RENDER" : "PURE_2D");

    // 6. Visual style, lighting, color semantics & adaptive scene composition
    const style = selectVisualStyle(profile, req.config);
    const scenes = composeAdaptiveScenes({
      explanation,
      profile,
      style,
      aspectRatio,
      render3DClass: primary3DClass,
      actualTimeline: req.actual_timeline_segments,
    });

    // 7. Camera, lighting/color, motion/timeline sync & asset provenance
    const cameraMoves = planCameraDirection({
      scenes,
      profile,
      render3DClass: primary3DClass,
      config: req.config,
      explanationId: explanation.explanation_id,
    });
    const { lighting, color } = planLightingAndColorDirection({
      domain: profile.domain,
      style,
      profile,
      explanationId: explanation.explanation_id,
    });
    const motionEvents = planMotionAndTimelineSync({
      scenes,
      profile,
      explanation,
      config: req.config,
    });
    const assets = planAssetRequirements({
      profile,
      aspectRatio,
      render3DClass: primary3DClass,
      capabilities,
      explanationId: explanation.explanation_id,
    });

    const visualPlanId = `vdir-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const m62Workflow = buildM75WorkflowDag(visualPlanId, profile.domain);

    const validationRefs: VisualDirectionPlan["validation_references"] = [
      ...explanation.scientific_validation_references.map((r) => ({
        ref_type: "M73_CLAIM" as const,
        ref_id: r.reasoning_case_id,
        summary: r.claim,
        status: r.verdict,
      })),
      {
        ref_type: "M42_MODEL",
        ref_id: `M4.2:${profile.domain}/${profile.concept_id}`,
        summary: `${profile.m44_builder_id} (${profile.fidelity_class})`,
        status: "SUPPORTED",
      },
    ];

    const draft: VisualDirectionPlan = {
      schema_version: M75_SCHEMA_VERSION,
      visual_plan_id: visualPlanId,
      topic_id: explanation.topic_id,
      topic,
      explanation_id: explanation.explanation_id,
      domain: profile.domain,
      concept_id: profile.concept_id,
      audience_level: explanation.audience_profile.audience_level,
      visual_style: style,
      visual_objectives: [...profile.visual_objectives],
      visual_metaphors: explanation.analogies.map((a) => ({
        metaphor: a.familiar_source_concept,
        maps_to: a.target_concept,
        limitation: a.known_failure_points[0] ?? "Analogy is illustrative only, never scientific proof.",
        analogy_id: a.analogy_id,
      })),
      scene_sequence: scenes,
      representation_decisions: repDecisions,
      camera_direction: {
        overall_strategy:
          req.config?.camera_movement === "MINIMAL"
            ? "Minimal stable framing prioritizing static equation legibility"
            : primary3DClass === "TRUE_3D_RENDER"
              ? "Purposeful 3D establishing, controlled orbit/tracking, and static formal frames"
              : "Stable 2D framing with gentle bounded focus shifts",
        moves: cameraMoves,
        rationale: {
          decision: `${cameraMoves.length} purposeful camera moves`,
          reason: "Every camera move maps to a specific educational shot beat; zero decorative shaking.",
          supporting_concept: profile.concept_id,
          evidence_or_explanation_ref: explanation.explanation_id,
          capability_requirement: "M4.4 cameraDirector + engine3d camera",
          confidence_limitations: "Max zoom <= 1.24x to prevent viewer disorientation.",
          alternative_approach: "All-STATIC framing",
        },
      },
      lighting_direction: lighting,
      color_direction: color,
      motion_direction: {
        pacing_profile:
          req.config?.animation_intensity === "LOW"
            ? "MEASURED"
            : req.config?.animation_intensity === "HIGH"
              ? "DYNAMIC"
              : "BALANCED",
        events: motionEvents,
        rationale: {
          decision: `${motionEvents.length} timeline-bound causal motion events`,
          reason: "Motion strictly illustrates physical, mathematical, or algorithmic transitions.",
          supporting_concept: profile.concept_id,
          evidence_or_explanation_ref: explanation.explanation_id,
          capability_requirement: "M4.4 sceneGraph keyframes + M4.3 timeline sync",
          confidence_limitations: "Heuristic pacing unless paired with actual M4.3 audio timing.",
          alternative_approach: "Stepped discrete keyframe diagrams",
        },
      },
      transition_direction: {
        default_transition: "DISSOLVE",
        continuity_rules: [
          "Preserve object identity_key and semantic color_hex across consecutive shots",
          "Maintain consistent coordinate orientation and scale disclosures",
        ],
        rationale: {
          decision: "Continuity-preserving dissolves & clean fades",
          reason: "Prevents cognitive reset between progressive explanation stages.",
          supporting_concept: profile.concept_id,
          evidence_or_explanation_ref: explanation.explanation_id,
          capability_requirement: "M4.4 transitionAlpha",
          confidence_limitations: "Fade/dissolve supported natively; complex 3D morphs out of scope.",
          alternative_approach: "Clean hard cuts",
        },
      },
      asset_requirements: assets,
      rendering_requirements: {
        aspect_ratio: aspectRatio,
        width: resourceEstimates.target_resolution.width,
        height: resourceEstimates.target_resolution.height,
        fps: resourceEstimates.target_fps,
        codec: "libx264",
        pixel_format: "yuv420p",
        renderer_id: "m44_cpu_rgba_ffmpeg",
        primary_3d_classification: primary3DClass,
        m44_scene_builder_id: profile.m44_builder_id,
        runtime_capabilities: capabilities,
      },
      accessibility_requirements: {
        wcag_min_contrast: 4.5,
        measured_contrast: color.wcag_contrast_ratio,
        min_font_size_px: 20,
        color_not_sole_indicator: true,
        subtitle_safe_zone_reserved: true,
        motion_sickness_guard_max_zoom: 1.24,
      },
      scientific_constraints: [...profile.scientific_constraints],
      validation_references: validationRefs,
      resource_estimates: resourceEstimates,
      quality_constraints: {
        scientific_hard_gate_required: true,
        max_labels_per_scene: 4,
        max_simultaneous_objects: 5,
        disallow_subtitle_overlap: true,
      },
      quality_report: {
        overall_status: "NEEDS_REFINEMENT",
        scientific_visual_hard_gate_passed: false,
        weighted_score_0_to_1: 0,
        detected_defects: [],
        dimensions: [],
        blocking_reasons: [],
        evaluated_at: new Date().toISOString(),
      },
      refinement_history: [],
      m62_workflow: m62Workflow,
      persistence: {
        m64_artifact_id: "",
        m64_sha256: "",
        m65_claim_ids: [],
      },
      version: 1,
      status: "READY_FOR_RENDER",
      created_at: new Date().toISOString(),
    };

    // 8. Evaluate 15 quality dimensions + bounded refinement
    const evaluated = evaluateVisualDirectionQuality(draft, explanation);
    draft.quality_report = evaluated;
    const { plan: refined, history } = runBoundedVisualRefinement(
      draft,
      explanation,
      req.max_refinement_iterations ?? 2
    );
    refined.refinement_history = history;
    refined.quality_report = evaluateVisualDirectionQuality(refined, explanation);
    refined.status = refined.quality_report.scientific_visual_hard_gate_passed
      ? "READY_FOR_RENDER"
      : "BLOCKED_VISUAL_GATE";

    // 9. Persist M6.4 artifact + M6.5 traceability + M6.8 telemetry + SQLite
    if (persist) {
      let m64ArtifactId = "";
      let m64Hash = "";
      const m65ClaimIds: string[] = [];

      try {
        const m65 = getSharedM65Engine({ db: this.db });
        const srcId = "src-m75-visual-director";
        if (!m65.getSource(srcId)) {
          m65.registerSource({
            id: srcId,
            title: "M7.5 Autonomous Visual Director (M7.4 + M4.4 Runtime-Grounded Plan)",
            author_or_org: "Universal Education AI (Local Runtime)",
            location_ref: "server/src/m75/visualDirectorEngine.ts",
            source_type: "EDUCATIONAL_RESOURCE",
            relevant_location: `${profile.domain}/${profile.concept_id}`,
            reliability_assessment: "HIGH",
            consulted: true,
          });
        }
        const evStatus = refined.quality_report.scientific_visual_hard_gate_passed
          ? "PARTIALLY_VERIFIED"
          : "CONTRADICTED";
        const ev = m65.registerEvidence({
          source_id: srcId,
          source_location: `visual_plan:${visualPlanId}:v${refined.version}`,
          finding: `M7.5 VisualDirectionPlan (${primary3DClass}, ${profile.m44_builder_id}, score=${refined.quality_report.weighted_score_0_to_1})`,
          evidence_type: "educational_synthesis",
          verification_status: evStatus,
          actor: ownerId,
        });
        const cl = m65.registerClaim({
          claim_text: `Visual direction for ${topic} (${primary3DClass}) preserves scientific constraints without misrepresenting 3D capabilities`,
          canonical_concept: `${profile.domain}:${profile.concept_id}`,
          claim_type: "fact",
          domain: profile.domain,
          source_references: [srcId],
          evidence_references: [ev.id],
          verification_status: evStatus,
          verification_method: "m75_15dim_visual_hard_gate",
          limitations: [...profile.limitations],
          actor: ownerId,
        });
        m65ClaimIds.push(cl.id);
      } catch {
        /* non-fatal */
      }

      try {
        const m64 = getSharedM64Registry({ db: this.db });
        const art = m64.registerArtifact({
          job_id: visualPlanId,
          owner_id: ownerId,
          type: "STORYBOARD",
          name: `m75_visual_plan_${visualPlanId}_v${refined.version}.json`,
          description: `M7.5 VisualDirectionPlan (${topic}, ${primary3DClass}, status=${refined.status})`,
          content: Buffer.from(JSON.stringify(refined, null, 2), "utf8"),
          declared_mime_type: "application/json",
          producer: "m75.autonomous_visual_director",
          metadata: {
            schema_version: "1.0",
            domain: profile.domain,
            topic: topic.slice(0, 120),
            language: explanation.audience_profile.language,
            attributes: {
              m75_schema_version: M75_SCHEMA_VERSION,
              visual_plan_id: visualPlanId,
              explanation_id: explanation.explanation_id,
              primary_3d_classification: primary3DClass,
              m44_scene_builder_id: profile.m44_builder_id,
              status: refined.status,
              version: refined.version,
            },
          },
        });
        m64ArtifactId = art.id;
        m64Hash = art.content_hash;
      } catch {
        /* non-fatal */
      }

      refined.persistence = {
        m64_artifact_id: m64ArtifactId,
        m64_sha256: m64Hash,
        m65_claim_ids: m65ClaimIds,
      };

      try {
        const sp = this.telemetry.startSpan({
          trace_id: `trace-${visualPlanId}`,
          correlation_id: visualPlanId,
          job_id: visualPlanId,
          workflow_id: m62Workflow.workflow_id,
          node_id: "m75_visual_quality_gate",
          stage_name: `m75:${profile.domain}:${primary3DClass}`,
          kind: "STAGE_EXECUTION",
          attempt: 1,
          queue_wait_ms: 0,
        });
        this.telemetry.finishSpan(sp.span_id, {
          status: refined.quality_report.scientific_visual_hard_gate_passed ? "SUCCEEDED" : "BLOCKED",
          error_message: refined.quality_report.blocking_reasons[0] ?? null,
          execution_duration_ms: Date.now() - t0,
        });
      } catch {
        /* non-fatal */
      }

      this.db
        .prepare(
          `INSERT INTO m75_visual_plans
            (visual_plan_id, owner_id, idempotency_key, topic, domain, explanation_id, status, version, m64_artifact_id, plan_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          visualPlanId,
          ownerId,
          req.idempotency_key?.trim() || null,
          topic,
          profile.domain,
          explanation.explanation_id,
          refined.status,
          refined.version,
          refined.persistence.m64_artifact_id,
          JSON.stringify(refined),
          refined.created_at
        );
    }

    return { plan: refined, deduplicated: false };
  }

  getVisualPlanById(
    visualPlanId: string,
    user: AuthUser
  ): { found: boolean; allowed: boolean; plan?: VisualDirectionPlan } {
    const row = this.db
      .prepare("SELECT owner_id, plan_json FROM m75_visual_plans WHERE visual_plan_id = ? LIMIT 1")
      .get(visualPlanId) as { owner_id: string; plan_json: string } | undefined;
    if (!row) return { found: false, allowed: false };
    if (user.role !== "admin" && row.owner_id !== user.id) return { found: true, allowed: false };
    return { found: true, allowed: true, plan: JSON.parse(row.plan_json) as VisualDirectionPlan };
  }

  listVisualPlans(user: AuthUser, limit = 50): Array<{
    visual_plan_id: string;
    owner_id: string;
    topic: string;
    domain: string;
    explanation_id: string;
    status: string;
    version: number;
    m64_artifact_id: string;
    created_at: string;
  }> {
    const lim = Math.max(1, Math.min(100, limit));
    return user.role === "admin"
      ? (this.db
          .prepare(
            `SELECT visual_plan_id, owner_id, topic, domain, explanation_id, status, version, m64_artifact_id, created_at
             FROM m75_visual_plans ORDER BY created_at DESC LIMIT ?`
          )
          .all(lim) as any[])
      : (this.db
          .prepare(
            `SELECT visual_plan_id, owner_id, topic, domain, explanation_id, status, version, m64_artifact_id, created_at
             FROM m75_visual_plans WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?`
          )
          .all(user.id, lim) as any[]);
  }

  /**
   * Execute REAL visual rendering through existing M4.4 `renderM44SceneToMp4` + FFprobe + SHA256
   * + representative PNG frame extraction for visual inspection.
   */
  async executeRealVisualRender(
    plan: VisualDirectionPlan,
    outDir: string,
    opts?: { durationSec?: number; motionFps?: number; renderScale?: number; ownerId?: string }
  ): Promise<M75RealRenderOutput> {
    if (!plan.quality_report.scientific_visual_hard_gate_passed) {
      throw new Error(
        `Cannot render blocked M7.5 plan ${plan.visual_plan_id}: ${plan.quality_report.blocking_reasons.join("; ")}`
      );
    }

    fs.mkdirSync(outDir, { recursive: true });
    const assetMgr = new M44AssetManager(path.join(outDir, "assets"));
    const { spec, model } = buildM44SceneFromVisualPlan(plan, opts?.durationSec ?? 15);
    const mp4Path = path.resolve(outDir, `${plan.concept_id}.mp4`);

    const renderRes = await renderM44SceneToMp4(spec, {
      outMp4Path: mp4Path,
      workDir: path.join(outDir, "work"),
      renderScale: opts?.renderScale ?? plan.resource_estimates.render_scale,
      motionFps: opts?.motionFps ?? plan.resource_estimates.motion_fps,
      outFps: plan.rendering_requirements.fps,
      assetManager: assetMgr,
      resumeIfValid: false,
    });

    const syncCheck = verifyScientificMotionSync(model, renderRes.evaluatedSamples);
    const qc = runM44VisualAndScientificQc({
      spec,
      evaluatedSamples: renderRes.evaluatedSamples,
      renderMetrics: renderRes.metrics,
    });
    const probed = await probeMediaFile(mp4Path);
    const hash = sha256File(mp4Path);

    // Extract 2 real representative PNG frames (25% and 70% of clip) via FFmpeg for visual verification
    const pngPaths: string[] = [];
    const probedDur = probed.videoDurationSec ?? probed.containerDurationSec ?? spec.scene.durationSec;
    for (const [tag, frac] of [
      ["early", 0.25],
      ["mid", 0.7],
    ] as const) {
      const pngPath = path.resolve(outDir, `${plan.concept_id}_frame_${tag}.png`);
      await execFileAsync(
        getFFmpegCommand(),
        ["-y", "-ss", (probedDur * frac).toFixed(2), "-i", mp4Path, "-frames:v", "1", pngPath],
        { timeout: 15_000 }
      );
      if (fs.existsSync(pngPath)) pngPaths.push(pngPath);
    }

    let mp4ArtifactId = "";
    try {
      const m64 = getSharedM64Registry({ db: this.db });
      const vidArt = m64.registerArtifact({
        job_id: plan.visual_plan_id,
        owner_id: opts?.ownerId ?? "system",
        type: "FINAL_VIDEO",
        name: `${plan.concept_id}_${plan.visual_plan_id}.mp4`,
        description: `M7.5 Real Rendered MP4 (${plan.topic}, ${plan.rendering_requirements.primary_3d_classification})`,
        content: fs.readFileSync(mp4Path),
        declared_mime_type: "video/mp4",
        producer: "m44.renderer",
        metadata: {
          schema_version: "1.0",
          domain: plan.domain,
          topic: plan.topic.slice(0, 120),
          attributes: {
            visual_plan_id: plan.visual_plan_id,
            sha256: hash.sha256,
            duration_sec: probedDur,
            width: probed.width,
            height: probed.height,
            codec: probed.videoCodec,
            primary_3d_classification: plan.rendering_requirements.primary_3d_classification,
          },
        },
      });
      mp4ArtifactId = vidArt.id;
    } catch {
      /* non-fatal */
    }

    return {
      visual_plan_id: plan.visual_plan_id,
      topic: plan.topic,
      domain: plan.domain,
      concept_id: plan.concept_id,
      m44_builder_id: plan.rendering_requirements.m44_scene_builder_id,
      render_3d_classification: plan.rendering_requirements.primary_3d_classification,
      mp4_path: mp4Path,
      mp4_size_bytes: hash.sizeBytes,
      mp4_sha256: hash.sha256,
      svg_keyframe_paths: renderRes.svgSamplePaths,
      png_frame_paths: pngPaths,
      ffprobe: {
        duration_sec: probedDur,
        width: probed.width,
        height: probed.height,
        video_codec: probed.videoCodec,
        fps: probed.fps,
        bitrate_kbps: probed.bitrateKbps,
        frame_count: probed.frameCount,
      },
      scientific_motion_sync: {
        ok: syncCheck.ok,
        errors: syncCheck.errors,
        checked_samples: syncCheck.checkedSamples,
      },
      m44_qc_verdict: qc.overallVerdict,
      render_metrics: {
        backend: renderRes.metrics.backend,
        render_duration_ms: renderRes.metrics.renderDurationMs,
        render_fps: renderRes.metrics.renderFps,
        peak_memory_mb: renderRes.metrics.peakMemoryMb,
        frames_rendered: renderRes.metrics.framesRendered,
        frames_from_cache: renderRes.metrics.framesFromCache,
        gpu_used: renderRes.metrics.gpuUsed,
      },
      m64_mp4_artifact_id: mp4ArtifactId,
    };
  }
}

let sharedEngine: AutonomousVisualDirectorEngine | null = null;
export function getSharedM75Engine(opts?: { db?: DatabaseSync }): AutonomousVisualDirectorEngine {
  if (opts?.db) return new AutonomousVisualDirectorEngine(opts.db);
  if (!sharedEngine) sharedEngine = new AutonomousVisualDirectorEngine();
  return sharedEngine;
}
