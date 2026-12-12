/**
 * M6.9 — Machine-Readable OpenAPI 3.1.0 Specification & Route Catalog (Phase M).
 *
 * Strictly reflects ONLY implemented /api/v1/* endpoints — zero phantom routes.
 */
import { M69_API_VERSION, M69_ERROR_CODES, M69_SCHEMA_VERSION } from "./contracts.js";
import { M69_EVENT_TYPES } from "./realtimeBus.js";

export interface M69RouteSpec {
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  path: string;
  tag: string;
  summary: string;
  auth: "jwt_required";
  roles: Array<"admin" | "owner" | "viewer">;
  paginated?: boolean;
  idempotent?: boolean;
  streaming?: boolean;
}

export const M69_V1_ROUTE_CATALOG: M69RouteSpec[] = [
  // Meta & Docs
  { method: "GET", path: "/api/v1", tag: "Platform", summary: "Valid 9:16 CREATE API v1 metadata, CREATE capabilities, and deprecation map", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/openapi.json", tag: "Platform", summary: "Valid 9:16 CREATE OpenAPI 3.1.0 contract specification for /api/v1/*", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/overview", tag: "Platform", summary: "Aggregated Valid 9:16 CREATE unified operations overview from M6.1–M6.8 CREATE services", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },

  // Create & Jobs (Phase D)
  { method: "GET", path: "/api/v1/create/capabilities", tag: "Create", summary: "Valid 9:16 CREATE supported domains, visual styles, resolutions, templates, and CREATE capability honesty map", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/create/plan", tag: "Create", summary: "Validate a Valid 9:16 CREATE CreateVideoRequest and preview CREATE template + adaptive CREATE production plan", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/jobs", tag: "Jobs", summary: "Submit a new Valid 9:16 CREATE educational video production job (persisted through M6.7.1 + M6.1–M6.8)", auth: "jwt_required", roles: ["admin", "owner"], idempotent: true },
  { method: "GET", path: "/api/v1/jobs", tag: "Jobs", summary: "List Valid 9:16 CREATE jobs with status/domain/search filtering and bounded pagination", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/jobs/{id}", tag: "Jobs", summary: "Read unified Valid 9:16 CREATE job detail joining M6.7.1, M6.2 DAG, M6.4 artifacts, M6.5 knowledge, and M6.8 telemetry", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/jobs/{id}/events", tag: "Jobs", summary: "Read auditable Valid 9:16 CREATE job event history and CREATE workflow stage transitions", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/jobs/{id}/production", tag: "Jobs", summary: "Read Valid 9:16 CREATE production plan, CREATE stage outputs, validation results, and timeline", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/jobs/{id}/pause", tag: "Jobs", summary: "Pause an eligible running/queued Valid 9:16 CREATE job", auth: "jwt_required", roles: ["admin", "owner"], idempotent: true },
  { method: "POST", path: "/api/v1/jobs/{id}/resume", tag: "Jobs", summary: "Resume a paused Valid 9:16 CREATE job", auth: "jwt_required", roles: ["admin", "owner"], idempotent: true },
  { method: "POST", path: "/api/v1/jobs/{id}/cancel", tag: "Jobs", summary: "Cancel an eligible non-terminal Valid 9:16 CREATE job", auth: "jwt_required", roles: ["admin", "owner"], idempotent: true },
  { method: "POST", path: "/api/v1/jobs/{id}/retry", tag: "Jobs", summary: "Retry an eligible failed or blocked Valid 9:16 CREATE job/stage", auth: "jwt_required", roles: ["admin", "owner"], idempotent: true },
  { method: "GET", path: "/api/v1/jobs/{id}/video", tag: "Jobs", summary: "Stream authorized verified Valid 9:16 CREATE final MP4 preview (never buffered in RAM)", auth: "jwt_required", roles: ["admin", "owner", "viewer"], streaming: true },
  { method: "GET", path: "/api/v1/jobs/{id}/download", tag: "Jobs", summary: "Download authorized verified Valid 9:16 CREATE final MP4 artifact", auth: "jwt_required", roles: ["admin", "owner", "viewer"], streaming: true },

  // Batches (Phase D)
  { method: "GET", path: "/api/v1/batches", tag: "Batches", summary: "List Valid 9:16 CREATE multi-job batches with ownership isolation and pagination", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "POST", path: "/api/v1/batches", tag: "Batches", summary: "Submit a Valid 9:16 CREATE multi-job batch through M6.6 with per-CREATE-job isolation", auth: "jwt_required", roles: ["admin", "owner"], idempotent: true },
  { method: "GET", path: "/api/v1/batches/{id}", tag: "Batches", summary: "Inspect Valid 9:16 CREATE batch status and per-CREATE-job statuses", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/batches/{id}/cancel", tag: "Batches", summary: "Cancel eligible Valid 9:16 CREATE jobs in an owned CREATE batch", auth: "jwt_required", roles: ["admin", "owner"] },

  // Workflow & Scheduler (Phase E)
  { method: "GET", path: "/api/v1/workflows/definitions", tag: "Workflows", summary: "List executable Valid 9:16 CREATE M6.2 workflow definitions and reusable CREATE subworkflows", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/workflows/definitions/{id}", tag: "Workflows", summary: "Read a specific Valid 9:16 CREATE workflow DAG definition and CREATE validation report", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/workflows/executions", tag: "Workflows", summary: "List Valid 9:16 CREATE workflow executions filtered by ownership and CREATE jobId", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/workflows/executions/{id}", tag: "Workflows", summary: "Inspect Valid 9:16 CREATE workflow execution DAG, node states, dependencies, checkpoints, retries, and CREATE trace", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/scheduler", tag: "Scheduler", summary: "Read Valid 9:16 CREATE queue status, resource availability, workers, active CREATE allocations, resource pressure, and CREATE admission control", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },

  // Artifacts (Phase F)
  { method: "GET", path: "/api/v1/artifacts", tag: "Artifacts", summary: "List and search Valid 9:16 CREATE M6.4 artifacts with pagination and owner isolation", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/artifacts/{id}", tag: "Artifacts", summary: "Read Valid 9:16 CREATE artifact metadata, media metadata, QC status, and separated 4-axis CREATE verification matrix", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/artifacts/{id}/versions", tag: "Artifacts", summary: "List immutable versions for a Valid 9:16 CREATE artifact logical key", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/artifacts/{id}/verify", tag: "Artifacts", summary: "Re-verify physical SHA256 integrity of a Valid 9:16 CREATE artifact (does NOT auto-mark scientifically validated)", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/artifacts/{id}/lineage", tag: "Artifacts", summary: "Inspect Valid 9:16 CREATE artifact dependencies, dependents, stale downstream impact, and CREATE DAG validation", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/artifacts/{id}/download", tag: "Artifacts", summary: "Stream authorized Valid 9:16 CREATE artifact bytes with path-traversal protection", auth: "jwt_required", roles: ["admin", "owner", "viewer"], streaming: true },

  // Knowledge (Phase F)
  { method: "GET", path: "/api/v1/knowledge/overview", tag: "Knowledge", summary: "Read Valid 9:16 CREATE M6.5 knowledge entities, relations, sources, evidence, claims, and CREATE contradictions", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/knowledge/sources", tag: "Knowledge", summary: "List registered Valid 9:16 CREATE sources with pagination", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/knowledge/evidence", tag: "Knowledge", summary: "List Valid 9:16 CREATE scientific evidence items with pagination", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/knowledge/claims", tag: "Knowledge", summary: "List Valid 9:16 CREATE scientific claims and CREATE verification statuses with filtering and pagination", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/knowledge/contradictions", tag: "Knowledge", summary: "List detected Valid 9:16 CREATE knowledge contradictions and stale CREATE dependencies", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/knowledge/jobs/{id}", tag: "Knowledge", summary: "Read Valid 9:16 CREATE job script-to-claim, scene-to-claim, and CREATE video timecode provenance", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },

  // Templates & Analytics
  { method: "GET", path: "/api/v1/templates", tag: "Templates", summary: "List Valid 9:16 CREATE M6.7 production templates and CREATE performance metrics", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "POST", path: "/api/v1/templates/plan", tag: "Templates", summary: "Select best Valid 9:16 CREATE template and build an adaptive CREATE production plan for a topic", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/analytics", tag: "Analytics", summary: "Read real Valid 9:16 CREATE production analytics aggregated from M6.7.1, M6.7, and M6.8 CREATE metrics", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },

  // Observability (Phase G)
  { method: "GET", path: "/api/v1/observability/overview", tag: "Observability", summary: "Read Valid 9:16 CREATE M6.8 system operations overview", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/observability/health", tag: "Observability", summary: "Read Valid 9:16 CREATE system and component health checks with honest CREATE measurement status", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/observability/metrics", tag: "Observability", summary: "Read real Valid 9:16 CREATE resource observations, pressure level, and historical CREATE metrics (MEASURED/ESTIMATED/UNKNOWN/NOT_AVAILABLE)", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/observability/traces", tag: "Observability", summary: "List or inspect distributed Valid 9:16 CREATE job & CREATE workflow execution traces", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/observability/logs", tag: "Observability", summary: "Search structured Valid 9:16 CREATE JSONL logs with time/level/component/CREATE job/trace filters and pagination", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/observability/workers", tag: "Observability", summary: "Read active Valid 9:16 CREATE worker health, capabilities, heartbeats, and CREATE leases", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/observability/incidents", tag: "Observability", summary: "List Valid 9:16 CREATE operational incidents and root-cause diagnoses with filtering and pagination", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "POST", path: "/api/v1/observability/incidents/{id}/transition", tag: "Observability", summary: "Transition a Valid 9:16 CREATE incident lifecycle status with CREATE resolution evidence", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/observability/recovery", tag: "Observability", summary: "Read Valid 9:16 CREATE autonomous recovery history, actions, outcomes, and CREATE verification evidence", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },

  // Real-time Events (Phase H)
  { method: "GET", path: "/api/v1/events", tag: "Realtime", summary: "Authenticated polling fallback for real-time Valid 9:16 CREATE platform events (supports ?after= & ?jobId=)", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/events/stream", tag: "Realtime", summary: "Authenticated Valid 9:16 CREATE Server-Sent Events (text/event-stream) subscription with Last-Event-ID replay & CREATE heartbeats", auth: "jwt_required", roles: ["admin", "owner", "viewer"], streaming: true },

  // M7.2 Deep Research Intelligence Engine (Phase N)
  { method: "GET", path: "/api/v1/research/providers", tag: "Research", summary: "List Valid 9:16 CREATE research providers, capabilities, access limits, and live CREATE availability", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/research/plan", tag: "Research", summary: "Generate Valid 9:16 CREATE M7.2 ResearchPlan, research questions, decomposed CREATE tasks, and validated M6.2 CREATE Task DAG", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/research/search", tag: "Research", summary: "Discover Valid 9:16 CREATE sources across configured free/public scholarly CREATE providers", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/research/retrieve", tag: "Research", summary: "Retrieve public HTML URL (SSRF-guarded) or ingest local document/PDF with honest Valid 9:16 CREATE retrieval status", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "POST", path: "/api/v1/research/runs", tag: "Research", summary: "Execute full Valid 9:16 CREATE M7.2 Deep Research Intelligence pipeline persisted to M6.4 & M6.5 (idempotent)", auth: "jwt_required", roles: ["admin", "owner"], idempotent: true },
  { method: "GET", path: "/api/v1/research/runs", tag: "Research", summary: "List owner-scoped persisted Valid 9:16 CREATE M7.2 research runs", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/research/runs/{id}", tag: "Research", summary: "Inspect full Valid 9:16 CREATE M7.2 research run including plan, tasks, sources, evidence, claims, contradictions, completeness, and 17-section CREATE synthesis", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/research/runs/{id}/plan", tag: "Research", summary: "Inspect Valid 9:16 CREATE ResearchPlan, decomposed CREATE tasks, and M6.2 CREATE task DAG", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/research/runs/{id}/sources", tag: "Research", summary: "Inspect Valid 9:16 CREATE source register and 12-dimension CREATE quality evaluations", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/research/runs/{id}/evidence", tag: "Research", summary: "Inspect provenance-linked Valid 9:16 CREATE extracted evidence items", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/research/runs/{id}/claims", tag: "Research", summary: "Inspect Valid 9:16 CREATE extracted claims and CREATE evidence links", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/research/runs/{id}/contradictions", tag: "Research", summary: "Inspect detected Valid 9:16 CREATE cross-source contradictions", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/research/runs/{id}/compare", tag: "Research", summary: "Inspect Valid 9:16 CREATE cross-source comparison syntheses per CREATE research question", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/research/runs/{id}/gaps", tag: "Research", summary: "Inspect Valid 9:16 CREATE knowledge gaps, citation validation, and CREATE research completeness", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/research/runs/{id}/synthesis", tag: "Research", summary: "Inspect 17-section structured Valid 9:16 CREATE Research Synthesis Document", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/research/runs/{id}/sources/{sourceId}/annotate", tag: "Research", summary: "Append non-destructive Valid 9:16 CREATE metadata annotation to a CREATE source (never mutates immutable retrieved CREATE evidence)", auth: "jwt_required", roles: ["admin", "owner"] },
  // M7.3 Universal Scientific Reasoning Engine
  { method: "POST", path: "/api/v1/reasoning/validate", tag: "Reasoning", summary: "Validate a Valid 9:16 CREATE scientific or mathematical claim via domain-routed deterministic CREATE reasoning engines and persist CREATE verdict to M6.4/M6.5", auth: "jwt_required", roles: ["admin", "owner", "viewer"], idempotent: true },
  { method: "POST", path: "/api/v1/reasoning/equation", tag: "Reasoning", summary: "Validate Valid 9:16 CREATE mathematical equations, derivatives, derivations, Fourier series, series convergence, or matrix operations", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/reasoning/units", tag: "Reasoning", summary: "Check Valid 9:16 CREATE SI dimensional consistency between LHS and RHS unit expressions", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/reasoning/model", tag: "Reasoning", summary: "Validate a Valid 9:16 CREATE M4.2/M4.4 simulation model state, bounds, stability, and CREATE analytical consistency", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/reasoning/assumptions", tag: "Reasoning", summary: "Extract structured Valid 9:16 CREATE assumptions and detect missing CREATE assumptions that would make an educational explanation misleading", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/reasoning/counterexamples", tag: "Reasoning", summary: "Run bounded reproducible Valid 9:16 CREATE counterexample search and adversarial CREATE falsification", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/reasoning/compare", tag: "Reasoning", summary: "Compare independent Valid 9:16 CREATE deterministic validation methods with honest CREATE independence classification", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/reasoning/cases", tag: "Reasoning", summary: "List owner-scoped Valid 9:16 CREATE scientific reasoning validation history", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/reasoning/cases/{id}", tag: "Reasoning", summary: "Inspect a persisted Valid 9:16 CREATE ScientificReasoningCase with full formal steps, CREATE assumptions, counterexamples, and M6.4/M6.5 CREATE provenance", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/reasoning/cases/{id}/verdict", tag: "Reasoning", summary: "Inspect concise Valid 9:16 CREATE scientific verdict, uncertainty, and graduated M4 downstream CREATE video production impact", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M7.4 Adaptive Explanation Intelligence Engine
  { method: "POST", path: "/api/v1/explanations/generate", tag: "Explanations", summary: "Generate an audience-adaptive, M7.3-gated Valid 9:16 CREATE ExplanationPlan with progressive CREATE segments, bounded analogies, misconceptions, and M4/M6 CREATE handoff", auth: "jwt_required", roles: ["admin", "owner", "viewer"], idempotent: true },
  { method: "GET", path: "/api/v1/explanations/plans", tag: "Explanations", summary: "List owner-scoped persisted Valid 9:16 CREATE M7.4 ExplanationPlan versions", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/explanations/plans/{id}", tag: "Explanations", summary: "Inspect a persisted Valid 9:16 CREATE M7.4 ExplanationPlan with M6.2/M6.4/M6.5 CREATE provenance", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/explanations/plans/{id}/quality", tag: "Explanations", summary: "Inspect 14-dimension Valid 9:16 CREATE Explanation Quality Report, scientific hard gate, pacing, and CREATE refinement history", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/explanations/plans/{id}/segments", tag: "Explanations", summary: "Inspect progressive Valid 9:16 CREATE explanation segments and CREATE visual recommendations", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/visual-director/capabilities", tag: "VisualDirector", summary: "Inspect real probed Valid 9:16 CREATE host rendering capabilities (FFmpeg, CPU 3D Z-buffer, GPU/VRAM, fonts)", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/visual-director/plan", tag: "VisualDirector", summary: "Generate a Valid 9:16 CREATE M7.5 VisualDirectionPlan with representation, 2D/3D classification, camera, lighting, motion, assets, and 15-dim CREATE quality gate", auth: "jwt_required", roles: ["admin", "owner", "viewer"], idempotent: true },
  { method: "GET", path: "/api/v1/visual-director/plans", tag: "VisualDirector", summary: "List owner-scoped persisted Valid 9:16 CREATE M7.5 VisualDirectionPlan records", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/visual-director/plans/{id}", tag: "VisualDirector", summary: "Inspect a persisted Valid 9:16 CREATE M7.5 VisualDirectionPlan with M6.2/M6.4/M6.5 CREATE provenance", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/visual-director/plans/{id}/quality", tag: "VisualDirector", summary: "Inspect 15-dimension Valid 9:16 CREATE Visual Quality Report, hard gates, resource downgrades, and CREATE refinement history", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/narrative/structures", tag: "Narrative", summary: "List Valid 9:16 CREATE M7.7 15 universal story structures, 12 storytelling styles, and 6 CREATE narrator personas", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/narrative/plan", tag: "Narrative", summary: "Generate a validated Valid 9:16 CREATE M7.7 NarrativePlan with hook validation, 10-rule factual integrity gate, multi-duration adaptation, M4.3 CREATE script/storyboard, and 16-dim CREATE evaluation", auth: "jwt_required", roles: ["admin", "owner", "viewer"], idempotent: true },
  { method: "POST", path: "/api/v1/narrative/variants", tag: "Narrative", summary: "Generate and compare multiple distinct Valid 9:16 CREATE M7.7 narrative variants with evidence-backed CREATE selection", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/narrative/plans", tag: "Narrative", summary: "List owner-scoped persisted Valid 9:16 CREATE M7.7 NarrativePlan records", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/narrative/plans/{id}", tag: "Narrative", summary: "Inspect a persisted Valid 9:16 CREATE M7.7 NarrativePlan with factual integrity report, CREATE evaluation, and M4.3 CREATE script/storyboard", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M7.8 Universal Adaptive Audio Intelligence Engine
  { method: "GET", path: "/api/v1/audio-intelligence/capabilities", tag: "AudioIntelligence", summary: "Probe live Valid 9:16 CREATE host TTS providers, installed CREATE voices, supported languages, and unsupported CREATE capabilities", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/audio-intelligence/plan", tag: "AudioIntelligence", summary: "Plan a Valid 9:16 CREATE M7.8 AudioDirectionPlan with capability-aware CREATE voice selection, scientific pronunciation, adaptive pacing, licensed CREATE music/SFX, and authoritative CREATE timeline bounds", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/audio-intelligence/execute", tag: "AudioIntelligence", summary: "Synthesize real Valid 9:16 CREATE narration, procedural CREATE music/SFX, FFmpeg EBU R128 mixing, CREATE timeline sync check, and bounded CREATE refinement", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/audio-intelligence/plans", tag: "AudioIntelligence", summary: "List persisted Valid 9:16 CREATE M7.8 AudioDirectionPlan records", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/audio-intelligence/plans/{id}", tag: "AudioIntelligence", summary: "Inspect a persisted Valid 9:16 CREATE M7.8 AudioDirectionPlan and measured CREATE execution/QC/sync result", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M7.9 Universal Educational Quality Optimization Engine
  { method: "POST", path: "/api/v1/educational-quality/evaluate", tag: "EducationalQuality", summary: "Evaluate 10 independent Valid 9:16 CREATE educational quality dimensions with scientific hard gating, CREATE learning objective traceability, and FFprobe CREATE media integrity", auth: "jwt_required", roles: ["admin", "owner", "viewer"], idempotent: true },
  { method: "POST", path: "/api/v1/educational-quality/optimize", tag: "EducationalQuality", summary: "Run bounded multi-objective Valid 9:16 CREATE educational repair with regression rollback and evidence-backed CREATE version comparison", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/educational-quality/reports", tag: "EducationalQuality", summary: "List owner-scoped persisted Valid 9:16 CREATE M7.9 EducationalQualityReport records", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/educational-quality/reports/{id}", tag: "EducationalQuality", summary: "Inspect a persisted Valid 9:16 CREATE M7.9 EducationalQualityReport with tenant isolation", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/educational-quality/reports/{id}/findings", tag: "EducationalQuality", summary: "Inspect structured Valid 9:16 CREATE findings and root-cause diagnoses for an M7.9 CREATE report", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/educational-quality/reports/{id}/objectives", tag: "EducationalQuality", summary: "Inspect Valid 9:16 CREATE Learning Objective traceability & coverage matrix for an M7.9 CREATE report", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/educational-quality/optimizations", tag: "EducationalQuality", summary: "Inspect owner-scoped bounded Valid 9:16 CREATE optimization & CREATE version comparison history", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/educational-quality/reports/{id}/review", tag: "EducationalQuality", summary: "Record authentic Valid 9:16 CREATE human review decision (APPROVED/REJECTED/NEEDS_CHANGES) on an M7.9 CREATE report", auth: "jwt_required", roles: ["admin", "owner"] },
  // M7.10 Universal Autonomous Production Intelligence Engine
  { method: "GET", path: "/api/v1/production-intelligence/capabilities", tag: "ProductionIntelligence", summary: "Probe live Valid 9:16 CREATE host runtime capabilities, CPU/RAM/FFmpeg/TTS availability, and CREATE subsystem statuses across M7.1–M7.9", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/production-intelligence/plan", tag: "ProductionIntelligence", summary: "Build a capability-aware, versioned Valid 9:16 CREATE M7.10 ProductionIntelligencePlan unifying M7.1–M7.9 CREATE decisions", auth: "jwt_required", roles: ["admin", "owner", "viewer"], idempotent: true },
  { method: "POST", path: "/api/v1/production-intelligence/execute", tag: "ProductionIntelligence", summary: "Execute a checkpointed Valid 9:16 CREATE M7.10 autonomous production run delegating to M7/M4/M6 with scientific CREATE hard gating", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/production-intelligence/plans/{id}", tag: "ProductionIntelligence", summary: "Inspect a persisted owner-scoped Valid 9:16 CREATE M7.10 ProductionIntelligencePlan with tenant isolation", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/production-intelligence/runs", tag: "ProductionIntelligence", summary: "List owner-scoped persisted Valid 9:16 CREATE M7.10 production runs", auth: "jwt_required", roles: ["admin", "owner", "viewer"], paginated: true },
  { method: "GET", path: "/api/v1/production-intelligence/runs/{id}", tag: "ProductionIntelligence", summary: "Inspect a persisted Valid 9:16 CREATE M7.10 production run, checkpoints, CREATE artifacts, and CREATE quality verdict", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/production-intelligence/runs/{id}/recover", tag: "ProductionIntelligence", summary: "Resume an interrupted Valid 9:16 CREATE M7.10 production run from its last persisted SQLite CREATE checkpoint", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/production-intelligence/memory", tag: "ProductionIntelligence", summary: "Inspect versioned, non-mutating Valid 9:16 CREATE M7.10 production intelligence CREATE memory observations", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.1 Interactive Visualization Engine
  { method: "GET", path: "/api/v1/visualizations/types", tag: "InteractiveVisualization", summary: "List all 15 Valid 9:16 CREATE M8.1 domain-adapted interactive visualization types and CREATE interaction contracts", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/visualizations/create", tag: "InteractiveVisualization", summary: "Valid 9:16 CREATE a semantic-driven M8.1 interactive visualization experience from canonical M7.9/M7.10 CREATE context", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/visualizations/interact", tag: "InteractiveVisualization", summary: "Apply an interactive Valid 9:16 CREATE command (step, parameter adjust, mine nonce, next generation, zoom/pan, reset) to an M8.1 CREATE experience", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/visualizations/validate", tag: "InteractiveVisualization", summary: "Run the Valid 9:16 CREATE M8.1 Semantic Accuracy Validator gate reusing M7.9 CREATE rules against a CREATE visualization scene", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.2 Interactive Simulation Engine
  { method: "GET", path: "/api/v1/simulations/registry", tag: "InteractiveSimulation", summary: "List all 15 Valid 9:16 CREATE M8.2 semantic-driven simulation type definitions, CREATE parameters, and CREATE transition rules", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/simulations/sessions", tag: "InteractiveSimulation", summary: "Initialize a deterministic Valid 9:16 CREATE M8.2 simulation session synchronized with M8.1 CREATE visualization and M7.9 CREATE validation", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/simulations/sessions/{id}", tag: "InteractiveSimulation", summary: "Inspect current Valid 9:16 CREATE state, transitions, outputs, and synchronized M8.1 CREATE scene for a CREATE simulation session", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/simulations/sessions/{id}/control", tag: "InteractiveSimulation", summary: "Control Valid 9:16 CREATE simulation runtime (step_forward, step_backward, run_steps, pause, resume, cancel, reset, replay, update_parameters)", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/simulations/experiments", tag: "InteractiveSimulation", summary: "List saved Valid 9:16 CREATE M8.2 simulation experiments", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/simulations/experiments", tag: "InteractiveSimulation", summary: "Valid 9:16 CREATE, execute, and persist a reproducible M8.2 CREATE simulation experiment", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/simulations/experiments/compare", tag: "InteractiveSimulation", summary: "Compare two Valid 9:16 CREATE M8.2 simulation experiments side-by-side with CREATE parameter and output deltas", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/simulations/experiments/{id}/export", tag: "InteractiveSimulation", summary: "Export a Valid 9:16 CREATE M8.2 simulation experiment as JSON or CSV", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.3 Universal 2D/3D Experience Engine
  { method: "GET", path: "/api/v1/experiences/objects", tag: "UniversalExperience2D3D", summary: "List all canonical Valid 9:16 CREATE semantic spatial object templates in the M8.3 CREATE Spatial Object Registry", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/experiences/plan-mode", tag: "UniversalExperience2D3D", summary: "Evaluate automatic Valid 9:16 CREATE 2D/3D rendering mode decision with 9 pedagogical CREATE criteria and rationale", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/experiences/create", tag: "UniversalExperience2D3D", summary: "Valid 9:16 CREATE a semantic-driven M8.3 Universal 2D/3D educational experience synchronized with M8.2 CREATE simulations", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/experiences/{id}", tag: "UniversalExperience2D3D", summary: "Inspect a Valid 9:16 CREATE M8.3 Universal 2D/3D experience scene graph, camera, playback, and CREATE validation status", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "DELETE", path: "/api/v1/experiences/{id}", tag: "UniversalExperience2D3D", summary: "Dispose a Valid 9:16 CREATE M8.3 experience and release cached CREATE geometry resources", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/experiences/{id}/control", tag: "UniversalExperience2D3D", summary: "Control Valid 9:16 CREATE M8.3 camera orbit/pan/zoom/presets/section-clip, 2D fallback, exploded view, animations, and M8.2 CREATE simulation sync", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/experiences/{id}/render", tag: "UniversalExperience2D3D", summary: "Render a Valid 9:16 CREATE M8.3 Universal Scene to real 3D Z-buffered PNG, 2D SVG fallback, or M4.4 CREATE video-compatible adapter JSON", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.4 Interactive Algorithm & Mathematics Lab
  { method: "GET", path: "/api/v1/lab/algorithms", tag: "AlgorithmMathLab", summary: "List all 36 Valid 9:16 CREATE executable algorithms across Sorting, Searching, Graph, Data Structures, Cryptography, and Optimization", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/lab/algorithms/execute", tag: "AlgorithmMathLab", summary: "Execute a real Valid 9:16 CREATE algorithm with bounded step-by-step CREATE trace, operation counts, and independent CREATE output verification", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/lab/algorithms/compare", tag: "AlgorithmMathLab", summary: "Compare two or more Valid 9:16 CREATE algorithms side-by-side on identical input with real CREATE operation counts and complexity metadata", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/lab/algorithms/benchmark", tag: "AlgorithmMathLab", summary: "Run reproducible Valid 9:16 CREATE Mulberry32-seeded complexity benchmarks across multiple CREATE input sizes", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/lab/math/evaluate", tag: "AlgorithmMathLab", summary: "Evaluate interactive Valid 9:16 CREATE mathematical modules across Number Theory, Algebra, Calculus, Probability & Statistics, and Geometry", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/lab/expression/evaluate", tag: "AlgorithmMathLab", summary: "Evaluate Valid 9:16 CREATE mathematical expressions safely via recursive-descent AST parser (zero eval/Function) with optional CREATE plot points", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/lab/crypto/inspect", tag: "AlgorithmMathLab", summary: "Inspect real Valid 9:16 CREATE NIST SHA-256 hex/binary hashes, Merkle trees, PoW difficulty targets, hash chains, and educational CREATE RSA", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/lab/experiments", tag: "AlgorithmMathLab", summary: "List persisted Valid 9:16 CREATE M8.4 laboratory experiments", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/lab/experiments", tag: "AlgorithmMathLab", summary: "Save a Valid 9:16 CREATE M8.4 laboratory experiment snapshot for CREATE replay and export", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/lab/experiments/{id}/export", tag: "AlgorithmMathLab", summary: "Export a saved Valid 9:16 CREATE M8.4 laboratory experiment as JSON or CSV", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.5 Interactive Science Lab
  { method: "GET", path: "/api/v1/science/domains", tag: "InteractiveScienceLab", summary: "List all 4 Valid 9:16 CREATE canonical scientific domains (Physics, Chemistry, Biology, Earth & Space) and 47 CREATE subdomains", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/science/models", tag: "InteractiveScienceLab", summary: "List all 17 Valid 9:16 CREATE executable computational scientific models with equations, units, CREATE assumptions, and validity bounds", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/science/experiments/run", tag: "InteractiveScienceLab", summary: "Execute a parameter-driven Valid 9:16 CREATE scientific model with dimensional CREATE validation, uncertainty reporting, and CREATE visualization data", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/science/experiments/from-topic", tag: "InteractiveScienceLab", summary: "Route a natural-language Valid 9:16 CREATE science topic (e.g. Quang hợp, Định luật Newton, Phản ứng hóa học) via M7.9 CREATE semantics to the right computational CREATE experiment", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/science/experiments/compare", tag: "InteractiveScienceLab", summary: "Compare two parameter configurations of a Valid 9:16 CREATE scientific model side-by-side with measured CREATE deltas", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/science/units/convert", tag: "InteractiveScienceLab", summary: "Convert Valid 9:16 CREATE physical quantities safely across compatible SI/metric/temperature CREATE units", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/science/experiments", tag: "InteractiveScienceLab", summary: "List saved Valid 9:16 CREATE M8.5 scientific experiment snapshots", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/science/experiments", tag: "InteractiveScienceLab", summary: "Execute and persist a Valid 9:16 CREATE M8.5 scientific experiment snapshot", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/science/experiments/{id}/export", tag: "InteractiveScienceLab", summary: "Export a saved Valid 9:16 CREATE M8.5 scientific experiment as JSON or CSV", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.6 Real-Time Parameter & Experiment Controller
  { method: "GET", path: "/api/v1/controller/models", tag: "RealtimeExperimentController", summary: "List all unified Valid 9:16 CREATE M8.2/M8.4/M8.5 controllable models and their canonical CREATE parameter schemas", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/controller/parameters", tag: "RealtimeExperimentController", summary: "Inspect centralized Valid 9:16 CREATE schema-driven parameter definitions, units, bounds, and CREATE dependencies for a modelId", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/controller/sessions", tag: "RealtimeExperimentController", summary: "Initialize a Valid 9:16 CREATE M8.6 real-time experiment controller session with explicit 8-state CREATE machine and revision guard", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/controller/sessions/{id}", tag: "RealtimeExperimentController", summary: "Inspect Valid 9:16 CREATE controller session state, parameters, live CREATE outputs, visualization, timeline, and CREATE snapshots", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "DELETE", path: "/api/v1/controller/sessions/{id}", tag: "RealtimeExperimentController", summary: "Dispose a Valid 9:16 CREATE M8.6 controller session cleanly on unmount/cleanup", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/controller/sessions/{id}/parameters", tag: "RealtimeExperimentController", summary: "Apply live or apply-to-run Valid 9:16 CREATE parameter updates with model-boundary CREATE validation, undo history, and CREATE revision guard", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/controller/sessions/{id}/control", tag: "RealtimeExperimentController", summary: "Execute Valid 9:16 CREATE state-machine controls (start, pause, resume, stop, cancel, reset, step_forward, step_backward, undo, redo, restore_defaults, snapshots)", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/controller/presets", tag: "RealtimeExperimentController", summary: "List schema-validated Valid 9:16 CREATE M8.6 experiment presets", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/controller/presets", tag: "RealtimeExperimentController", summary: "Save a schema-validated Valid 9:16 CREATE M8.6 experiment preset with overwrite confirmation CREATE guard", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/controller/presets/import", tag: "RealtimeExperimentController", summary: "Import and schema-validate a Valid 9:16 CREATE JSON experiment preset", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/controller/presets/{id}/duplicate", tag: "RealtimeExperimentController", summary: "Duplicate an existing Valid 9:16 CREATE M8.6 experiment preset", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/controller/compare", tag: "RealtimeExperimentController", summary: "Run and compare multiple Valid 9:16 CREATE configurations of the same model preserving full CREATE provenance and overlay charts", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.7 Multi-Modal Experience Composer
  { method: "GET", path: "/api/v1/composer/templates", tag: "MultiModalExperienceComposer", summary: "List all 8 reusable Valid 9:16 CREATE M8.7 multi-modal composition templates", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/composer/experiences", tag: "MultiModalExperienceComposer", summary: "List active composed Valid 9:16 CREATE M8.7 multi-modal experiences", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/composer/create", tag: "MultiModalExperienceComposer", summary: "One-click Valid 9:16 CREATE compose a complete multi-modal educational experience from a topic (M7.9/M7.10 -> M8.1-M8.6 -> M7.8 Audio/Subtitles -> CREATE Validation)", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/composer/experiences/{id}", tag: "MultiModalExperienceComposer", summary: "Inspect a composed Valid 9:16 CREATE M8.7 multi-modal experience including CREATE scenes, timeline, audio/subtitles, live model state, and CREATE validation", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "DELETE", path: "/api/v1/composer/experiences/{id}", tag: "MultiModalExperienceComposer", summary: "Dispose a composed Valid 9:16 CREATE experience and release its M8.6 CREATE controller sessions", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "PATCH", path: "/api/v1/composer/experiences/{id}", tag: "MultiModalExperienceComposer", summary: "Edit Valid 9:16 CREATE scene metadata/narration or reorder CREATE scenes while preserving stable scene IDs and re-running CREATE validation", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/composer/experiences/{id}/timeline", tag: "MultiModalExperienceComposer", summary: "Control unified Valid 9:16 CREATE multi-modal timeline playback (play, pause, resume, stop, seek, tick, next_scene, prev_scene, goto_scene, restart_scene, set_speed)", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/composer/experiences/{id}/interact", tag: "MultiModalExperienceComposer", summary: "Adjust live Valid 9:16 CREATE model parameters, step CREATE simulations, or control CREATE audio track volume/mute inside a composed CREATE experience", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.8 Interactive Experience Quality Engine
  { method: "GET", path: "/api/v1/quality/validators", tag: "InteractiveExperienceQualityEngine", summary: "List all 15 modular Valid 9:16 CREATE M8.8 quality validators, versions, categories, and CREATE rules", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/quality/reports", tag: "InteractiveExperienceQualityEngine", summary: "List append-only persisted Valid 9:16 CREATE M8.8 quality report history", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/quality/reports/{id}", tag: "InteractiveExperienceQualityEngine", summary: "Inspect a single persisted Valid 9:16 CREATE M8.8 quality report by reportId", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/quality/evaluate", tag: "InteractiveExperienceQualityEngine", summary: "Run all 15 Valid 9:16 CREATE M8.8 validators with configurable weights and hard critical CREATE release gates on a composed CREATE experience", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/quality/repair", tag: "InteractiveExperienceQualityEngine", summary: "Execute bounded automatic Valid 9:16 CREATE safe repair loop with post-repair CREATE revalidation while preserving original CREATE experience", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/quality/create-validated", tag: "InteractiveExperienceQualityEngine", summary: "One-click Valid 9:16 CREATE workflow with automatic CREATE M8.8 quality gate, bounded CREATE safe repair, and persisted CREATE quality report", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  // M8.9 Universal Experience Exporter
  { method: "GET", path: "/api/v1/exports/formats", tag: "UniversalExperienceExporter", summary: "List all 8 supported Valid 9:16 CREATE M8.9 export formats with native/lossy CREATE honesty and feature compatibility matrices", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/exports/profiles", tag: "UniversalExperienceExporter", summary: "List default and user-owned reusable Valid 9:16 CREATE M8.9 export profiles", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/exports/profiles", tag: "UniversalExperienceExporter", summary: "Valid 9:16 CREATE or update a user-owned CREATE export profile (requires confirmOverwrite=true for existing CREATE profiles)", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "POST", path: "/api/v1/exports/profiles/{id}/duplicate", tag: "UniversalExperienceExporter", summary: "Duplicate an existing default or user Valid 9:16 CREATE export profile", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "DELETE", path: "/api/v1/exports/profiles/{id}", tag: "UniversalExperienceExporter", summary: "Delete a user-owned Valid 9:16 CREATE export profile (default CREATE profiles are protected)", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "POST", path: "/api/v1/exports/profiles/restore-defaults", tag: "UniversalExperienceExporter", summary: "Restore canonical default Valid 9:16 CREATE M8.9 export profiles", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/exports/jobs", tag: "UniversalExperienceExporter", summary: "List owner-scoped Valid 9:16 CREATE M8.9 export jobs and CREATE history", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/exports/jobs", tag: "UniversalExperienceExporter", summary: "Execute a quality-gated Valid 9:16 CREATE M8.9 export job across Web, Offline, MP4, PPTX, HTML, PDF, Structured, or Source CREATE packages", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/exports/jobs/{id}", tag: "UniversalExperienceExporter", summary: "Inspect an authorized Valid 9:16 CREATE M8.9 export job including real CREATE stage progress, M8.8 CREATE gate snapshot, and CREATE validation results", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/exports/jobs/{id}/cancel", tag: "UniversalExperienceExporter", summary: "Safely cancel an authorized Valid 9:16 CREATE M8.9 export job and clean up partial CREATE artifacts", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/exports/jobs/{id}/download", tag: "UniversalExperienceExporter", summary: "Download a validated, owner-authorized Valid 9:16 CREATE M8.9 export artifact with path-traversal protection", auth: "jwt_required", roles: ["admin", "owner", "viewer"], streaming: true },
  // M8.10 One-Click Universal Experience Creator
  { method: "GET", path: "/api/v1/universal-creator/skills", tag: "OneClickUniversalExperienceCreator", summary: "Inspect all 17 canonical Valid 9:16 CREATE Skills on disk (honest LOCAL_NODE_SPEC_ONLY CREATE status)", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/universal-creator/create", tag: "OneClickUniversalExperienceCreator", summary: "One-click Valid 9:16 CREATE end-to-end orchestration (M7.9/M7.10 -> 17 CREATE Skills -> M8.1-M8.7 -> CREATE M8.8 Quality Gate & Repair -> Versioning -> M8.9 Export)", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/universal-creator/jobs", tag: "OneClickUniversalExperienceCreator", summary: "List owner-scoped Valid 9:16 CREATE M8.10 jobs with stage-based CREATE progress", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/universal-creator/jobs/{id}", tag: "OneClickUniversalExperienceCreator", summary: "Inspect a single owner-authorized Valid 9:16 CREATE M8.10 job, semantic truth, CREATE routing plan, CREATE quality report, and exports", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/universal-creator/jobs/{id}/cancel", tag: "OneClickUniversalExperienceCreator", summary: "Cancel an authorized Valid 9:16 CREATE M8.10 job", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "PATCH", path: "/api/v1/universal-creator/jobs/{id}/edit", tag: "OneClickUniversalExperienceCreator", summary: "Edit Valid 9:16 CREATE scene text/narration in the unified workspace with automatic CREATE M8.8 revalidation and immutable CREATE versioning", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "POST", path: "/api/v1/universal-creator/jobs/{id}/export", tag: "OneClickUniversalExperienceCreator", summary: "Trigger a quality-gated M8.9 export from a completed Valid 9:16 CREATE M8.10 job", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "GET", path: "/api/v1/universal-creator/versions", tag: "OneClickUniversalExperienceCreator", summary: "List immutable owner-scoped Valid 9:16 CREATE experience versions", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/universal-creator/versions/{id}", tag: "OneClickUniversalExperienceCreator", summary: "Reopen a saved immutable Valid 9:16 CREATE experience version with full CREATE provenance", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/universal-creator/versions/{id}/duplicate", tag: "OneClickUniversalExperienceCreator", summary: "Duplicate an immutable Valid 9:16 CREATE experience version cleanly", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "POST", path: "/api/v1/universal-creator/versions/{id}/restore", tag: "OneClickUniversalExperienceCreator", summary: "Restore a previous validated Valid 9:16 CREATE version as a new immutable CREATE version", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "POST", path: "/api/v1/universal-creator/versions/compare", tag: "OneClickUniversalExperienceCreator", summary: "Compare two owner-authorized Valid 9:16 CREATE experience versions side-by-side", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/autonomous-creator/status", tag: "ZeroConfigAutonomousCreator", summary: "Get Valid 9:16 CREATE status: active CREATE job, recentHistory (artifacts/warnings/quality/Frame QA/Vision QA/verifier severity CREATE High/Medium/Low), history counts (completed/failed/cancelled/total CREATE jobs), createDefaults (pool remaining, format mix, curated_rotate mode, default audio, skillsAvailableCount), providerPolicy ($0 CREATE paid switch), and singularity profile/target; /create humanizes Idle/Running/Maintenance CREATE status, CREATE domains/skills/engines/languages/codecs/mime, providerPolicy, singularity CREATE Safe Fast labels, CREATE QA statuses, Recent Valid 9:16 CREATE gallery (recent jobs window vs total CREATE jobs) + 429/auth/network CREATE honesty", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "POST", path: "/api/v1/autonomous-creator/create", tag: "ZeroConfigAutonomousCreator", summary: "Zero-configuration CREATE for a Valid 9:16 CREATE job (voice+music default); echoes createDefaults on success and failure for /create pool pills; atomic per-tenant CREATE lock (ACTIVE_LOCK_DEDUP) & Idempotency-Key replay (IDEMPOTENCY_REPLAY); /create maps 429/auth/gateway/network CREATE notices", auth: "jwt_required", roles: ["admin", "owner"], idempotent: true },
  { method: "GET", path: "/api/v1/autonomous-creator/jobs", tag: "ZeroConfigAutonomousCreator", summary: "List tenant-scoped Valid 9:16 CREATE jobs with totals, createDefaults echo (pool/mix/audio/skills; /create humanizes defaultAudioMode as CREATE Voice + Music), and catalog remaining for /create status strip", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/autonomous-creator/jobs/{id}", tag: "ZeroConfigAutonomousCreator", summary: "Inspect Valid 9:16 CREATE job (/create CREATE job poll): state machine + stage details, topic domain/subdomain + rationale/language, research facts/fabricatedCitations, skill routing (requiredCapability titles), quality.releaseDecision (APPROVED/APPROVED_WITH_WARNINGS/BLOCKED for CREATE release), music attribution provider+license, agentExecution (catalog/logicAudit/growth hashtags), unifiedVerification layersRun, Vision QA findings categories, trendingClaimed, performance & artifacts/modelsExecuted codecs/mimeType, tiktokAutoPublish privacyLevel+coverApplied, error.code; /create humanizes CREATE job states/domains/language/engines/skill ids/verifier layers/releaseDecision/privacy/QA/codecs/mime/music providers+licenses/error codes/Vision categories + 429/auth/network CREATE poll honesty", auth: "jwt_required", roles: ["admin", "owner", "viewer"] },
  { method: "GET", path: "/api/v1/autonomous-creator/jobs/{id}/video", tag: "ZeroConfigAutonomousCreator", summary: "Stream validated Valid 9:16 CREATE MP4 (Valid video_mp4 only) for /create verified CREATE preview player", auth: "jwt_required", roles: ["admin", "owner", "viewer"], streaming: true },
  { method: "GET", path: "/api/v1/autonomous-creator/jobs/{id}/download", tag: "ZeroConfigAutonomousCreator", summary: "Download a validated SHA-256 Valid 9:16 CREATE artifact by artifactId (rejects Invalid CREATE / missing; /create marks Invalid CREATE as not downloadable)", auth: "jwt_required", roles: ["admin", "owner", "viewer"], streaming: true },
  { method: "POST", path: "/api/v1/autonomous-creator/jobs/{id}/cancel", tag: "ZeroConfigAutonomousCreator", summary: "Cancel an active Valid 9:16 CREATE job (owner/admin API only); /create UI has no cancel control (Esc dismisses CREATE notices only); transitions to CANCELLED and frees the per-tenant CREATE lock", auth: "jwt_required", roles: ["admin", "owner"] },
  { method: "POST", path: "/api/v1/autonomous-creator/jobs/{id}/retry", tag: "ZeroConfigAutonomousCreator", summary: "Safely retry a FAILED Valid 9:16 CREATE job (owner/admin API; /create prefers pressing CREATE for a fresh Valid 9:16 CREATE job); rejects non-FAILED states and M811_RETRY_LIMIT_EXCEEDED", auth: "jwt_required", roles: ["admin", "owner"] },
];

export function buildM69OpenApiSpec(): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of M69_V1_ROUTE_CATALOG) {
    const key = r.path;
    if (!paths[key]) paths[key] = {};
    paths[key]![r.method.toLowerCase()] = {
      tags: [r.tag],
      summary: r.summary,
      security: [{ bearerAuth: [] }],
      "x-allowed-roles": r.roles,
      "x-paginated": Boolean(r.paginated),
      "x-idempotent": Boolean(r.idempotent),
      "x-streaming": Boolean(r.streaming),
      responses: {
        "200": {
          description: r.streaming
            ? "Streamed binary media or Server-Sent Events stream"
            : "Standard M6.9 ApiSuccessEnvelope",
        },
        "400": { description: "VALIDATION_ERROR or WORKFLOW_INVALID" },
        "401": { description: "AUTHENTICATION_REQUIRED" },
        "403": { description: "PERMISSION_DENIED" },
        "404": { description: "RESOURCE_NOT_FOUND" },
        "409": { description: "RESOURCE_CONFLICT / IDEMPOTENCY_CONFLICT / JOB_NOT_CANCELLABLE" },
        "422": { description: "ARTIFACT_INTEGRITY_FAILURE / SCIENTIFIC_VALIDATION_BLOCKED" },
        "429": { description: "RATE_LIMITED" },
        "503": { description: "RESOURCE_UNAVAILABLE / DEPENDENCY_UNAVAILABLE" },
      },
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Universal Education AI — Unified Platform API",
      version: M69_SCHEMA_VERSION,
      description:
        "Unified versioned API (v1) spanning M4 Production, M6.1 Job Control Plane, M6.2 Workflow Engine, M6.3 Scheduler, M6.4 Artifact Registry, M6.5 Knowledge Traceability, M6.6 Multi-Job Batches, M6.7 Template Intelligence, M6.7.1 Create Pipeline, and M6.8 Observability & Autonomous Recovery.",
    },
    servers: [{ url: "/", description: "Local Universal Education AI API server" }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
      schemas: {
        ErrorCode: {
          type: "string",
          enum: [...M69_ERROR_CODES],
        },
        RealtimeEventType: {
          type: "string",
          enum: [...M69_EVENT_TYPES],
        },
        ApiSuccessEnvelope: {
          type: "object",
          required: ["success", "data", "meta"],
          properties: {
            success: { const: true },
            data: {},
            meta: {
              type: "object",
              required: ["requestId", "correlationId", "timestamp", "apiVersion", "schemaVersion"],
              properties: {
                requestId: { type: "string" },
                correlationId: { type: "string" },
                timestamp: { type: "string", format: "date-time" },
                apiVersion: { const: M69_API_VERSION },
                schemaVersion: { const: M69_SCHEMA_VERSION },
              },
            },
          },
        },
        ApiErrorEnvelope: {
          type: "object",
          required: ["success", "error", "meta"],
          properties: {
            success: { const: false },
            error: {
              type: "object",
              required: ["code", "message", "details"],
              properties: {
                code: { $ref: "#/components/schemas/ErrorCode" },
                message: { type: "string" },
                details: { type: "object" },
              },
            },
            meta: { type: "object" },
          },
        },
      },
    },
    paths,
  };
}
