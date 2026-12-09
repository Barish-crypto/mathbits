/**
 * M6.7.1 Phase B — CreateVideoRequest Validation, Defaults & Honest Domain Capability Matrix.
 *
 * Strictly validates inputs, enforces safe defaults, rejects unsupported configurations
 * instead of silently faking them, and exposes accurate domain support across all
 * 12 educational categories.
 */
import crypto from "node:crypto";
import { detectDomain, getDomainPlugin } from "../domains/registry.js";
import { validateTopicInput } from "../m6/securityGuard.js";
import {
  M671_DOMAIN_CATEGORIES,
  type CreateVideoRequest,
  type M671AspectRatio,
  type M671CapabilityStatus,
  type M671Complexity,
  type M671DomainCapabilityInfo,
  type M671DomainCategory,
  type M671ErrorCategory,
  type M671ErrorDetail,
  type M671Priority,
  type M671ProductionMode,
  type M671QualityTier,
  type M671ResolutionPreset,
  type M671VisualStyle,
} from "./types.js";

export const M671_DOMAIN_CAPABILITIES: readonly M671DomainCapabilityInfo[] = [
  {
    id: "mathematics",
    label_vi: "Toán học",
    label_en: "Mathematics",
    capability_status: "IMPLEMENTED",
    m42_plugin_supported: true,
    m44_dynamic_motion: true,
    example_topics: [
      "Fourier series",
      "Derivative and tangent line",
      "Quadratic function vertex and parabola",
    ],
    note: "Full deterministic math models (M4.2) + dynamic plotting & 2D/3D motion (M4.4).",
  },
  {
    id: "physics",
    label_vi: "Vật lý",
    label_en: "Physics",
    capability_status: "IMPLEMENTED",
    m42_plugin_supported: true,
    m44_dynamic_motion: true,
    example_topics: [
      "Electromagnetic induction",
      "Energy conservation in pendulum motion",
      "Spacetime curvature and gravity",
    ],
    note: "Full physical laws (Faraday/Lenz, conservation, GR teaching approximation) + M4.4 motion.",
  },
  {
    id: "chemistry",
    label_vi: "Hóa học",
    label_en: "Chemistry",
    capability_status: "PARTIAL",
    m42_plugin_supported: true,
    m44_dynamic_motion: false,
    example_topics: [
      "Cấu trúc phân tử nước H2O và liên kết cộng hóa trị",
      "Acid-base neutralization reaction",
    ],
    note: "M4.2 chemistry plugin active for core molecular topics; broader reactions remain PARTIAL.",
  },
  {
    id: "biology",
    label_vi: "Sinh học",
    label_en: "Biology",
    capability_status: "IMPLEMENTED",
    m42_plugin_supported: true,
    m44_dynamic_motion: true,
    example_topics: [
      "Photosynthesis",
      "Protein synthesis from DNA to ribosome",
      "Cấu trúc tế bào nhân thực",
    ],
    note: "Full biological process models (photosynthesis, protein synthesis, cell structure) + M4.4 motion.",
  },
  {
    id: "astronomy",
    label_vi: "Thiên văn học",
    label_en: "Astronomy",
    capability_status: "PARTIAL",
    m42_plugin_supported: true,
    m44_dynamic_motion: false,
    example_topics: [
      "Quy mô hệ Mặt Trời và quỹ đạo hành tinh",
      "Kepler orbital motion",
    ],
    note: "M4.2 orbital/solar-system models supported; deep astrophysics simulations remain PARTIAL.",
  },
  {
    id: "computer_science",
    label_vi: "Khoa học máy tính",
    label_en: "Computer Science",
    capability_status: "IMPLEMENTED",
    m42_plugin_supported: true,
    m44_dynamic_motion: true,
    example_topics: [
      "Neural network backpropagation",
      "Binary Search tìm kiếm nhị phân",
      "Merge Sort chia để trị",
    ],
    note: "Full algorithmic & neural learning models (M4.2) + step-by-step state transition visualization (M4.4).",
  },
  {
    id: "engineering",
    label_vi: "Kỹ thuật",
    label_en: "Engineering",
    capability_status: "PARTIAL",
    m42_plugin_supported: false,
    m44_dynamic_motion: false,
    example_topics: ["PID feedback control system", "Electric motor electromagnetic torque"],
    note: "Supported via M6.7 engineering templates when mapped to underlying physics/CS models; standalone CAD/FEA is not installed.",
  },
  {
    id: "geography",
    label_vi: "Địa lý",
    label_en: "Geography",
    capability_status: "UNSUPPORTED",
    m42_plugin_supported: false,
    m44_dynamic_motion: false,
    example_topics: ["Plate tectonics", "River delta formation"],
    note: "No verified M4.2 geographic/GIS simulation plugin yet — Create honestly reports UNSUPPORTED instead of fabricating scientific animation.",
  },
  {
    id: "earth_science",
    label_vi: "Khoa học Trái Đất",
    label_en: "Earth Science",
    capability_status: "EXPERIMENTAL",
    m42_plugin_supported: false,
    m44_dynamic_motion: false,
    example_topics: ["Greenhouse radiative balance", "Water cycle thermodynamics"],
    note: "Experimental template support only; requires physics/astronomy model overlap for full M4.3 verification.",
  },
  {
    id: "economics",
    label_vi: "Kinh tế học",
    label_en: "Economics",
    capability_status: "EXPERIMENTAL",
    m42_plugin_supported: false,
    m44_dynamic_motion: false,
    example_topics: ["Supply and demand equilibrium", "Compound interest exponential growth"],
    note: "Experimental M6.7 economics templates available; dedicated M4.2 econometric simulator is not yet implemented.",
  },
  {
    id: "general_knowledge",
    label_vi: "Kiến thức tổng hợp",
    label_en: "General Knowledge",
    capability_status: "EXPERIMENTAL",
    m42_plugin_supported: false,
    m44_dynamic_motion: false,
    example_topics: ["How scientific peer review works"],
    note: "Conceptual template fallback only; scientific verification cannot claim M4.2 simulation proof.",
  },
  {
    id: "cross_domain",
    label_vi: "Liên ngành",
    label_en: "Cross-domain Topics",
    capability_status: "PARTIAL",
    m42_plugin_supported: false,
    m44_dynamic_motion: false,
    example_topics: ["Fourier transform in neural signal processing", "Biophysics of photosynthesis"],
    note: "Resolves to primary verified M4.2 domain when detected; multi-simulator co-simulation is PARTIAL.",
  },
] as const;

const VALID_DOMAINS = new Set<string>(M671_DOMAIN_CATEGORIES);
const VALID_ASPECTS = new Set<M671AspectRatio>(["vertical_9x16", "landscape_16x9"]);
const VALID_RESOLUTIONS = new Set<M671ResolutionPreset>(["720p", "1080p"]);
const VALID_STYLES = new Set<M671VisualStyle>([
  "scientific_precision",
  "cinematic_explainer",
  "conceptual_board",
  "technical_diagram",
  "documentary_clean",
]);
const VALID_COMPLEXITIES = new Set<M671Complexity>(["beginner", "intermediate", "advanced"]);
const VALID_MODES = new Set<M671ProductionMode>(["full_video", "plan_and_evidence_only"]);
const VALID_TIERS = new Set<M671QualityTier>(["standard", "high", "strict_scientific"]);
const VALID_PRIORITIES = new Set<M671Priority>(["low", "normal", "high", "urgent"]);

export function makeM671Error(opts: {
  stage: string;
  category: M671ErrorCategory;
  message: string;
  retry_eligible?: boolean;
  affected_artifacts?: string[];
  recovery_recommendation?: string;
  diagnostics?: Record<string, unknown>;
}): M671ErrorDetail {
  return {
    stage: opts.stage,
    category: opts.category,
    message: opts.message,
    diagnostics: opts.diagnostics,
    retry_eligible: opts.retry_eligible ?? false,
    affected_artifacts: opts.affected_artifacts ?? [],
    recovery_recommendation:
      opts.recovery_recommendation ??
      "Inspect diagnostics, adjust Create inputs or prerequisites, and retry.",
  };
}

export function getDomainCapabilityInfo(
  domain: M671DomainCategory | string | null | undefined
): M671DomainCapabilityInfo | null {
  if (!domain || domain === "auto") return null;
  const norm = String(domain).toLowerCase().trim();
  return M671_DOMAIN_CAPABILITIES.find((d) => d.id === norm) ?? null;
}

export interface ValidateCreateRequestResult {
  ok: boolean;
  request?: CreateVideoRequest;
  warnings: string[];
  errors: M671ErrorDetail[];
  detected_domain: string | null;
  detected_concept: string | null;
  domain_capability_status: M671CapabilityStatus;
  m42_supported: boolean;
}

export function validateCreateVideoRequest(raw: unknown): ValidateCreateRequestResult {
  const errors: M671ErrorDetail[] = [];
  const warnings: string[] = [];
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const topicCheck = validateTopicInput(obj.topic);
  if (!topicCheck.ok || !topicCheck.topic) {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "INVALID_CREATE_REQUEST",
        message: topicCheck.error ?? "Topic is required (3–300 safe characters).",
        retry_eligible: false,
        recovery_recommendation: "Provide a clear educational topic without control characters.",
      })
    );
  }
  const topic = topicCheck.topic ?? "";

  const rawDomain = typeof obj.domain === "string" && obj.domain.trim() ? obj.domain.trim().toLowerCase() : "auto";
  if (!VALID_DOMAINS.has(rawDomain)) {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "INVALID_CREATE_REQUEST",
        message: `Unsupported domain category "${rawDomain}".`,
        retry_eligible: false,
        recovery_recommendation: `Choose one of: ${M671_DOMAIN_CATEGORIES.join(", ")}.`,
      })
    );
  }
  const domain = (VALID_DOMAINS.has(rawDomain) ? rawDomain : "auto") as M671DomainCategory;

  const rawLang = typeof obj.language === "string" ? obj.language.trim().toLowerCase() : "vi";
  if (rawLang !== "vi" && rawLang !== "en") {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "INVALID_CREATE_REQUEST",
        message: `Unsupported language "${rawLang}". Real engine supports "vi" or "en".`,
        retry_eligible: false,
        recovery_recommendation: "Select Vietnamese (vi) or English (en).",
      })
    );
  }
  const language: "vi" | "en" = rawLang === "en" ? "en" : "vi";

  const rawDuration = obj.duration == null ? 52 : Number(obj.duration);
  if (!Number.isFinite(rawDuration) || rawDuration < 20 || rawDuration > 120) {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "INVALID_CREATE_REQUEST",
        message: `Invalid duration "${String(obj.duration)}". Must be between 20 and 120 seconds.`,
        retry_eligible: false,
        recovery_recommendation: "Choose a target duration between 20s and 120s (recommended 45–60s).",
      })
    );
  }
  const duration = Number.isFinite(rawDuration)
    ? Math.min(120, Math.max(20, Math.round(rawDuration)))
    : 52;

  const rawAspect = typeof obj.aspect_ratio === "string" ? obj.aspect_ratio.trim() : "vertical_9x16";
  if (!VALID_ASPECTS.has(rawAspect as M671AspectRatio)) {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "INVALID_CREATE_REQUEST",
        message: `Unsupported aspect_ratio "${rawAspect}". Supported: vertical_9x16, landscape_16x9.`,
        retry_eligible: false,
        recovery_recommendation: "Select 9:16 vertical or 16:9 landscape.",
      })
    );
  }
  const aspect_ratio = (
    VALID_ASPECTS.has(rawAspect as M671AspectRatio) ? rawAspect : "vertical_9x16"
  ) as M671AspectRatio;

  const rawResolution = typeof obj.resolution === "string" ? obj.resolution.trim() : "1080p";
  if (!VALID_RESOLUTIONS.has(rawResolution as M671ResolutionPreset)) {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "INVALID_CREATE_REQUEST",
        message: `Unsupported resolution "${rawResolution}". Supported: 720p, 1080p (4K is not supported on CPU-only host).`,
        retry_eligible: false,
        recovery_recommendation: "Select 720p or 1080p.",
      })
    );
  }
  const resolution = (
    VALID_RESOLUTIONS.has(rawResolution as M671ResolutionPreset) ? rawResolution : "1080p"
  ) as M671ResolutionPreset;

  const rawStyle =
    typeof obj.visual_style === "string" ? obj.visual_style.trim() : "scientific_precision";
  if (!VALID_STYLES.has(rawStyle as M671VisualStyle)) {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "INVALID_CREATE_REQUEST",
        message: `Unsupported visual_style "${rawStyle}".`,
        retry_eligible: false,
      })
    );
  }
  const visual_style = (
    VALID_STYLES.has(rawStyle as M671VisualStyle) ? rawStyle : "scientific_precision"
  ) as M671VisualStyle;

  const rawComplexity =
    typeof obj.complexity === "string" ? obj.complexity.trim() : "intermediate";
  const complexity = (
    VALID_COMPLEXITIES.has(rawComplexity as M671Complexity) ? rawComplexity : "intermediate"
  ) as M671Complexity;

  const rawMode =
    typeof obj.production_mode === "string" ? obj.production_mode.trim() : "full_video";
  const production_mode = (
    VALID_MODES.has(rawMode as M671ProductionMode) ? rawMode : "full_video"
  ) as M671ProductionMode;

  const rawNar = (obj.narration_preferences && typeof obj.narration_preferences === "object"
    ? obj.narration_preferences
    : {}) as Record<string, unknown>;
  const narrationEnabled = rawNar.enabled !== false;
  const audioMode =
    rawNar.audio_mode === "music_only" || !narrationEnabled ? "music_only" : "voice_and_music";

  const rawSub = (obj.subtitle_preferences && typeof obj.subtitle_preferences === "object"
    ? obj.subtitle_preferences
    : {}) as Record<string, unknown>;
  const subFormat =
    rawSub.format === "srt" || rawSub.format === "ass" || rawSub.format === "both"
      ? rawSub.format
      : "both";

  const rawQual = (obj.quality_requirements && typeof obj.quality_requirements === "object"
    ? obj.quality_requirements
    : {}) as Record<string, unknown>;
  const tier = (
    VALID_TIERS.has(String(rawQual.tier) as M671QualityTier) ? String(rawQual.tier) : "high"
  ) as M671QualityTier;

  const rawRes = (obj.resource_preferences && typeof obj.resource_preferences === "object"
    ? obj.resource_preferences
    : {}) as Record<string, unknown>;
  const priority = (
    VALID_PRIORITIES.has(String(rawRes.priority) as M671Priority)
      ? String(rawRes.priority)
      : "normal"
  ) as M671Priority;

  if (rawRes.allow_cpu_fallback === false) {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "RESOURCE_UNAVAILABLE",
        message: "GPU-only execution requested (allow_cpu_fallback=false), but host is verified CPU-only.",
        retry_eligible: false,
        recovery_recommendation: "Enable allow_cpu_fallback=true to execute on local CPU.",
      })
    );
  }

  const rawTpl = (obj.template_preference && typeof obj.template_preference === "object"
    ? obj.template_preference
    : {}) as Record<string, unknown>;
  const tplMode: "auto" | "manual" = rawTpl.mode === "manual" ? "manual" : "auto";
  const tplId = typeof rawTpl.template_id === "string" && rawTpl.template_id.trim() ? rawTpl.template_id.trim() : null;
  if (tplMode === "manual" && !tplId) {
    errors.push(
      makeM671Error({
        stage: "CREATE_VALIDATION",
        category: "INVALID_CREATE_REQUEST",
        message: "template_preference.template_id is required when template_preference.mode is 'manual'.",
        retry_eligible: false,
        recovery_recommendation: "Pick a specific M6.7 template or switch to automatic template selection.",
      })
    );
  }

  const objectives = Array.isArray(obj.learning_objectives)
    ? obj.learning_objectives
        .map((s) => String(s ?? "").trim())
        .filter(Boolean)
        .slice(0, 8)
    : [];

  const description =
    typeof obj.description === "string" && obj.description.trim()
      ? obj.description.trim().slice(0, 1000)
      : undefined;

  const target_audience =
    typeof obj.target_audience === "string" && obj.target_audience.trim()
      ? obj.target_audience.trim().slice(0, 120)
      : language === "en"
        ? "Secondary & university STEM learners"
        : "Học sinh phổ thông & sinh viên STEM";

  // Detect real M4.2 domain/concept support
  const detected = topic ? detectDomain(topic) : null;
  const detected_domain = detected?.domainId ?? (domain !== "auto" ? domain : null);
  const detected_concept = detected?.conceptId ?? null;
  const plugin = detected?.domainId ? getDomainPlugin(detected.domainId) : null;
  const m42_supported = Boolean(detected?.domainId && plugin);

  let domain_capability_status: M671CapabilityStatus = "UNSUPPORTED";
  if (m42_supported) {
    const info = getDomainCapabilityInfo(detected!.domainId);
    domain_capability_status = info?.capability_status ?? "IMPLEMENTED";
  } else if (domain !== "auto") {
    const info = getDomainCapabilityInfo(domain);
    domain_capability_status = info?.capability_status ?? "UNSUPPORTED";
  } else {
    domain_capability_status = "UNSUPPORTED";
  }

  if (domain === "geography" && !m42_supported) {
    warnings.push(
      "Geography does not yet have a verified M4.2 simulation plugin — scientific visualization will be marked UNSUPPORTED/BLOCKED rather than faked."
    );
  } else if (!m42_supported && topic) {
    warnings.push(
      `No exact M4.2 deterministic simulation plugin matched "${topic}". Scientific stages will report UNSUPPORTED/BLOCKED honestly if required.`
    );
  }

  const request_id =
    typeof obj.request_id === "string" && /^[a-zA-Z0-9._-]{4,64}$/.test(obj.request_id.trim())
      ? obj.request_id.trim()
      : `creq-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  const request: CreateVideoRequest = {
    request_id,
    topic,
    description,
    domain,
    learning_objectives: objectives,
    target_audience,
    language,
    duration,
    aspect_ratio,
    resolution,
    visual_style,
    narration_preferences: {
      enabled: narrationEnabled,
      audio_mode: audioMode,
      pace:
        rawNar.pace === "slow" || rawNar.pace === "brisk" ? rawNar.pace : "normal",
    },
    subtitle_preferences: {
      enabled: rawSub.enabled !== false,
      format: subFormat,
      burn_in: rawSub.burn_in !== false,
    },
    complexity,
    template_preference: {
      mode: tplMode,
      template_id: tplId,
    },
    production_mode,
    quality_requirements: {
      tier,
      require_scientific_verification: rawQual.require_scientific_verification !== false,
      require_source_traceability: rawQual.require_source_traceability !== false,
      min_resolution:
        rawQual.min_resolution === "720p" ? "720p" : resolution,
    },
    resource_preferences: {
      priority,
      allow_cpu_fallback: true,
      execution_mode:
        rawRes.execution_mode === "sequential" ? "sequential" : "parallel_safe",
    },
    metadata:
      obj.metadata && typeof obj.metadata === "object"
        ? (obj.metadata as Record<string, string | number | boolean | null>)
        : undefined,
  };

  return {
    ok: errors.length === 0,
    request,
    warnings,
    errors,
    detected_domain,
    detected_concept,
    domain_capability_status,
    m42_supported,
  };
}

export function computeCreateIdempotencyKey(ownerId: string, req: CreateVideoRequest): string {
  const canonical = JSON.stringify({
    ownerId,
    request_id: req.request_id,
    topic: req.topic.toLowerCase(),
    domain: req.domain,
    language: req.language,
    duration: req.duration,
    aspect_ratio: req.aspect_ratio,
    resolution: req.resolution,
    visual_style: req.visual_style,
    production_mode: req.production_mode,
    template: req.template_preference,
  });
  return `m671-${crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 24)}`;
}
