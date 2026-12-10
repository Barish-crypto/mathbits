"use client";

import React, { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";
import {
  ACTIVE_JOB_STORAGE_KEY,
  IntelligencePreviewsSection,
  JobMonitorAndResultsSection,
  M74M75ControlsSection,
  OneClickHeroSection,
  RecentJobsHistorySection,
  statusTone,
  TERMINAL_STATUSES,
  type CreateCapabilities,
  type CreateUnifiedStudioProps,
  type M71UnderstandingPlanView,
  type M74PlanPreview,
  type M75PlanPreview,
  type M77PlanPreview,
  type M77VariantSummary,
  type M78PlanPreview,
  type M79QualityReportPreview,
  type M710PlanPreview,
  type PlanPreviewData,
  type ResultTabId,
  type UnifiedCreateJob,
} from "./create-studio";

export function CreateUnifiedStudio({
  uiLang,
  externalTopic,
  externalLanguage,
  externalAudience,
  onSyncTopic,
}: CreateUnifiedStudioProps) {
  const [caps, setCaps] = useState<CreateCapabilities | null>(null);
  const [topic, setTopic] = useState(externalTopic || "");
  const [description, setDescription] = useState("");
  const [domain, setDomain] = useState("auto");
  const [objectivesText, setObjectivesText] = useState("");
  const [audience, setAudience] = useState(externalAudience || "");
  const [language, setLanguage] = useState<"vi" | "en">(externalLanguage === "en" ? "en" : "vi");
  const [duration, setDuration] = useState(52);
  const [aspectRatio, setAspectRatio] = useState<"vertical_9x16" | "landscape_16x9">("vertical_9x16");
  const [resolution, setResolution] = useState<"720p" | "1080p">("1080p");
  const [visualStyle, setVisualStyle] = useState("scientific_precision");
  const [narrationEnabled, setNarrationEnabled] = useState(true);
  const [audioMode, setAudioMode] = useState<"voice_and_music" | "music_only">("voice_and_music");
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [subtitleBurnIn, setSubtitleBurnIn] = useState(true);
  const [qualityTier, setQualityTier] = useState<"standard" | "high" | "strict_scientific">("high");
  const [complexity, setComplexity] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [templateMode, setTemplateMode] = useState<"auto" | "manual">("auto");
  const [manualTemplateId, setManualTemplateId] = useState("");
  const [productionMode, setProductionMode] = useState<"full_video" | "plan_and_evidence_only">("full_video");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [showAdvanced, setShowAdvanced] = useState(false);

  // M7.4 Adaptive Explanation Controls (auto mode default — never overwhelms user)
  const [m74Mode, setM74Mode] = useState<"auto" | "custom">("auto");
  const [m74ShowControls, setM74ShowControls] = useState(false);
  const [m74AudienceLevel, setM74AudienceLevel] = useState("GENERAL_PUBLIC");
  const [m74Depth, setM74Depth] = useState("STANDARD");
  const [m74Style, setM74Style] = useState("VISUAL");
  const [m74MathDepth, setM74MathDepth] = useState<"NONE" | "INTUITIVE" | "STANDARD" | "RIGOROUS">("STANDARD");
  const [m74ExampleIntensity, setM74ExampleIntensity] = useState<"LIGHT" | "BALANCED" | "RICH">("BALANCED");
  const [m74AnalogyPref, setM74AnalogyPref] = useState<"NONE" | "CAREFUL_BOUNDED" | "PROMINENT_BOUNDED">("CAREFUL_BOUNDED");
  const [m74VisualPref, setM74VisualPref] = useState<"AUTO" | "DIAGRAM_FIRST" | "ANIMATION_FIRST" | "SIMULATION_FIRST">("AUTO");
  const [m74PacingPref, setM74PacingPref] = useState<"RELAXED" | "BALANCED" | "DENSE">("BALANCED");
  const [m74MisconceptionCov, setM74MisconceptionCov] = useState<"ESSENTIAL" | "COMPREHENSIVE">("COMPREHENSIVE");
  const [m74Plan, setM74Plan] = useState<M74PlanPreview | null>(null);
  const [m74Busy, setM74Busy] = useState(false);

  // M7.5 Autonomous Visual Director Controls (Default AUTO + Optional Custom)
  const [m75ShowControls, setM75ShowControls] = useState(false);
  const [m75Mode, setM75Mode] = useState<"AUTO" | "CUSTOM">("AUTO");
  const [m75Style, setM75Style] = useState("SCIENTIFIC_MINIMALISM");
  const [m75DimPref, setM75DimPref] = useState<"AUTO" | "2D" | "3D">("AUTO");
  const [m75DiagramIntensity, setM75DiagramIntensity] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [m75AnimIntensity, setM75AnimIntensity] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [m75SciDetail, setM75SciDetail] = useState<"CONCEPTUAL" | "STANDARD" | "RIGOROUS">("STANDARD");
  const [m75CameraMove, setM75CameraMove] = useState<"MINIMAL" | "BALANCED" | "DYNAMIC">("BALANCED");
  const [m75Complexity, setM75Complexity] = useState<"SIMPLE" | "BALANCED" | "RICH">("BALANCED");
  const [m75Cinematic, setM75Cinematic] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [m75ColorDir, setM75ColorDir] = useState<"AUTO" | "DARK_HIGH_CONTRAST" | "CLEAN_BRIGHT" | "DOMAIN_NATIVE">("AUTO");
  const [m75Plan, setM75Plan] = useState<M75PlanPreview | null>(null);
  const [m75Busy, setM75Busy] = useState(false);

  // M7.7 Universal Narrative & Storytelling Intelligence Controls (Default AUTO)
  const [m77ShowControls, setM77ShowControls] = useState(false);
  const [m77Mode, setM77Mode] = useState<"AUTO" | "CUSTOM">("AUTO");
  const [m77Style, setM77Style] = useState("EDUCATIONAL_EXPLAINER");
  const [m77Structure, setM77Structure] = useState("AUTO");
  const [m77HookType, setM77HookType] = useState("AUTO");
  const [m77Persona, setM77Persona] = useState("AUTO");
  const [m77DurationPreset, setM77DurationPreset] = useState<"30s" | "60s" | "3m" | "5m" | "10m" | "long_form">("60s");
  const [m77CompareVariants, setM77CompareVariants] = useState(false);
  const [m77Plan, setM77Plan] = useState<M77PlanPreview | null>(null);
  const [m77VariantSummary, setM77VariantSummary] = useState<M77VariantSummary | null>(null);
  const [m77Busy, setM77Busy] = useState(false);

  // M7.8 Adaptive Audio Intelligence controls (strictly mapped to implemented backend capabilities)
  const [m78ShowControls, setM78ShowControls] = useState(false);
  const [m78NarrationEnabled, setM78NarrationEnabled] = useState(true);
  const [m78Provider, setM78Provider] = useState<"auto" | "edge_tts" | "sapi_tts">("auto");
  const [m78DeliveryStyle, setM78DeliveryStyle] = useState("neutral_educational");
  const [m78SpeechPace, setM78SpeechPace] = useState<"slow" | "normal" | "brisk">("normal");
  const [m78MusicEnabled, setM78MusicEnabled] = useState(true);
  const [m78MusicStyle, setM78MusicStyle] = useState("calm_educational");
  const [m78SfxEnabled, setM78SfxEnabled] = useState(true);
  const [m78VoiceOnly, setM78VoiceOnly] = useState(false);
  const [m78AudioDesc, setM78AudioDesc] = useState(false);
  const [m78QualityProfile, setM78QualityProfile] = useState("educational_standard");
  const [m78Busy, setM78Busy] = useState(false);
  const [m78Plan, setM78Plan] = useState<M78PlanPreview | null>(null);

  // M7.9 Educational Quality Evaluation & Optimization state
  const [m79Busy, setM79Busy] = useState(false);
  const [m79Report, setM79Report] = useState<M79QualityReportPreview | null>(null);

  // M7.10 Universal Autonomous Production Intelligence state
  const [m710Mode, setM710Mode] = useState<
    "FAST" | "STANDARD" | "DEEP_RESEARCH" | "SCIENTIFIC_DOCUMENTARY" | "VISUAL_EXPLORATION" | "FULL_AUTONOMOUS"
  >("STANDARD");
  const [m710Busy, setM710Busy] = useState(false);
  const [m710Plan, setM710Plan] = useState<M710PlanPreview | null>(null);

  const [planPreview, setPlanPreview] = useState<PlanPreviewData | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [understandingPlan, setUnderstandingPlan] = useState<M71UnderstandingPlanView | null>(null);
  const [understandingBusy, setUnderstandingBusy] = useState(false);
  const [editedNormalizedTopic, setEditedNormalizedTopic] = useState("");
  const [submitBusy, setSubmitBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [jobsHistory, setJobsHistory] = useState<UnifiedCreateJob[]>([]);
  const [activeJob, setActiveJob] = useState<UnifiedCreateJob | null>(null);
  const [resultTab, setResultTab] = useState<ResultTabId>("overview");

  // Sync external catalog click into unified topic input
  useEffect(() => {
    if (externalTopic && externalTopic !== topic) {
      setTopic(externalTopic);
    }
  }, [externalTopic]);

  useEffect(() => {
    setLanguage(externalLanguage === "en" ? "en" : "vi");
  }, [externalLanguage]);

  const buildRequestBody = useCallback(() => {
    const objectives = objectivesText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      topic: topic.trim(),
      description: description.trim() || undefined,
      domain,
      learning_objectives: objectives,
      target_audience: audience.trim() || undefined,
      language,
      duration,
      aspect_ratio: aspectRatio,
      resolution,
      visual_style: visualStyle,
      narration_preferences: {
        enabled: narrationEnabled,
        audio_mode: narrationEnabled ? audioMode : "music_only",
      },
      subtitle_preferences: {
        enabled: subtitlesEnabled,
        format: "both",
        burn_in: subtitleBurnIn,
      },
      complexity,
      template_preference: {
        mode: templateMode,
        template_id: templateMode === "manual" ? manualTemplateId || null : null,
      },
      production_mode: productionMode,
      quality_requirements: {
        tier: qualityTier,
        require_scientific_verification: qualityTier !== "standard",
        require_source_traceability: true,
        min_resolution: resolution,
      },
      resource_preferences: {
        priority,
        allow_cpu_fallback: true,
        execution_mode: "parallel_safe",
      },
    };
  }, [
    topic,
    description,
    domain,
    objectivesText,
    audience,
    language,
    duration,
    aspectRatio,
    resolution,
    visualStyle,
    narrationEnabled,
    audioMode,
    subtitlesEnabled,
    subtitleBurnIn,
    complexity,
    templateMode,
    manualTemplateId,
    productionMode,
    qualityTier,
    priority,
  ]);

  const fetchJobById = useCallback(async (jobId: string) => {
    const res = await fetch(`/api/create/jobs/${encodeURIComponent(jobId)}`, { cache: "no-store" });
    const parsed = await parseFetchJson<{ job?: UnifiedCreateJob; error?: string }>(res);
    if (parsed.ok && parsed.data?.job) {
      setActiveJob(parsed.data.job);
      try {
        window.localStorage.setItem(ACTIVE_JOB_STORAGE_KEY, parsed.data.job.create_job_id);
      } catch {
        /* ignore */
      }
      return parsed.data.job;
    }
    return null;
  }, []);

  const refreshHistory = useCallback(async () => {
    const res = await fetch("/api/create/jobs?limit=25", { cache: "no-store" });
    const parsed = await parseFetchJson<{ jobs?: UnifiedCreateJob[] }>(res);
    if (parsed.ok && Array.isArray(parsed.data?.jobs)) {
      setJobsHistory(parsed.data.jobs);
      return parsed.data.jobs;
    }
    return [];
  }, []);

  // Load capabilities + recover active job across page refresh / browser restart
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [capRes, hist] = await Promise.all([
          fetch("/api/create/capabilities", { cache: "no-store" }),
          refreshHistory(),
        ]);
        if (cancelled) return;
        const capParsed = await parseFetchJson<CreateCapabilities>(capRes);
        if (capParsed.ok && capParsed.data) setCaps(capParsed.data);

        const params = new URLSearchParams(window.location.search);
        const urlJobId = params.get("createJobId");
        const storedId = window.localStorage.getItem(ACTIVE_JOB_STORAGE_KEY);
        const targetId = urlJobId || storedId || hist[0]?.create_job_id || null;
        if (targetId && !cancelled) {
          await fetchJobById(targetId);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchJobById, refreshHistory]);

  // Real-time persistent backend polling while active job is non-terminal (ZERO fake timers!)
  useEffect(() => {
    if (!activeJob || TERMINAL_STATUSES.has(activeJob.status)) return;
    const id = activeJob.create_job_id;
    const timer = window.setInterval(async () => {
      const updated = await fetchJobById(id);
      if (updated && TERMINAL_STATUSES.has(updated.status)) {
        void refreshHistory();
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [activeJob, fetchJobById, refreshHistory]);

  const handleAnalyzeUnderstanding = async () => {
    setErrorMsg("");
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Please enter a topic first to run M7.1 Topic Understanding."
          : "Vui lòng nhập chủ đề trước khi phân tích M7.1."
      );
      return;
    }
    setUnderstandingBusy(true);
    try {
      const res = await fetch("/api/v1/understanding/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          language,
          target_audience: audience.trim() || undefined,
          domain_hint: domain !== "auto" ? domain : undefined,
          persist: false,
        }),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: { plan?: M71UnderstandingPlanView };
        error?: { message?: string } | string;
      }>(res);
      const plan = parsed.data?.data?.plan;
      if (!plan) {
        const errVal = parsed.data?.error;
        const msg: string =
          typeof errVal === "string"
            ? errVal
            : (errVal && typeof errVal.message === "string" ? errVal.message : "") ||
              (typeof parsed.error === "string" ? parsed.error : "") ||
              `M7.1 analysis failed (${parsed.status})`;
        setErrorMsg(msg);
        setUnderstandingPlan(null);
      } else {
        setUnderstandingPlan(plan);
        setEditedNormalizedTopic(plan.understanding.normalized_topic);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setUnderstandingBusy(false);
    }
  };

  const handlePreviewExplanation = async () => {
    setErrorMsg("");
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Please enter a topic first to preview M7.4 Adaptive Explanation."
          : "Vui lòng nhập chủ đề trước khi xem trước giải thích M7.4."
      );
      return;
    }
    setM74Busy(true);
    try {
      const config =
        m74Mode === "auto"
          ? { mode: "auto", custom_audience_description: audience.trim() || undefined }
          : {
              mode: "custom",
              audience_level: m74AudienceLevel,
              explanation_depth: m74Depth,
              custom_audience_description: audience.trim() || undefined,
              primary_style: m74Style,
              math_depth: m74MathDepth,
              example_intensity: m74ExampleIntensity,
              analogy_preference: m74AnalogyPref,
              visual_preference: m74VisualPref,
              pacing_preference: m74PacingPref,
              misconception_coverage: m74MisconceptionCov,
            };
      const res = await fetch("/api/v1/explanations/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          domain: domain !== "auto" ? domain : undefined,
          language,
          duration_sec: duration,
          config,
          persist: false,
        }),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: { explanation_plan?: typeof m74Plan };
        error?: { message?: string } | string;
      }>(res);
      const plan = parsed.data?.data?.explanation_plan ?? null;
      if (!plan) {
        const errVal = parsed.data?.error;
        const msg =
          typeof errVal === "string"
            ? errVal
            : (errVal && typeof errVal.message === "string" ? errVal.message : "") ||
              `M7.4 explanation preview failed (${parsed.status})`;
        setErrorMsg(msg);
        setM74Plan(null);
      } else {
        setM74Plan(plan);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM74Busy(false);
    }
  };

  const handlePreviewVisualDirection = async () => {
    setErrorMsg("");
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Please enter a topic first to preview M7.5 Autonomous Visual Direction."
          : "Vui lòng nhập chủ đề trước khi xem trước đạo diễn hình ảnh M7.5."
      );
      return;
    }
    setM75Busy(true);
    try {
      const config =
        m75Mode === "AUTO"
          ? { mode: "AUTO", aspect_ratio: aspectRatio, target_duration_sec: duration }
          : {
              mode: "CUSTOM",
              visual_style: m75Style,
              dimension_preference: m75DimPref,
              diagram_intensity: m75DiagramIntensity,
              animation_intensity: m75AnimIntensity,
              scientific_detail: m75SciDetail,
              camera_movement: m75CameraMove,
              visual_complexity: m75Complexity,
              cinematic_intensity: m75Cinematic,
              color_direction: m75ColorDir,
              aspect_ratio: aspectRatio,
              target_duration_sec: duration,
            };
      const res = await fetch("/api/v1/visual-director/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          explanation_id: m74Plan?.explanation_id,
          config,
          persist: false,
        }),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: { visual_direction_plan?: typeof m75Plan };
        error?: { message?: string } | string;
      }>(res);
      const plan = parsed.data?.data?.visual_direction_plan ?? null;
      if (!plan) {
        const errVal = parsed.data?.error;
        const msg =
          typeof errVal === "string"
            ? errVal
            : (errVal && typeof errVal.message === "string" ? errVal.message : "") ||
              `M7.5 visual direction preview failed (${parsed.status})`;
        setErrorMsg(msg);
        setM75Plan(null);
      } else {
        setM75Plan(plan);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM75Busy(false);
    }
  };

  const handlePreviewNarrative = async () => {
    if (!topic.trim()) {
      setErrorMsg(uiLang === "en" ? "Enter a topic before previewing narrative plan." : "Vui lòng nhập chủ đề trước.");
      return;
    }
    setErrorMsg(null);
    setM77Busy(true);
    try {
      const endpoint = m77CompareVariants ? "/api/v1/narrative/variants" : "/api/v1/narrative/plan";
      const payload =
        m77Mode === "AUTO"
          ? { topic: topic.trim(), language, durationPreset: m77DurationPreset, persist: false }
          : {
              topic: topic.trim(),
              language,
              durationPreset: m77DurationPreset,
              narrativeStyle: m77Style,
              narrativeStructure: m77Structure === "AUTO" ? undefined : m77Structure,
              hookType: m77HookType === "AUTO" ? undefined : m77HookType,
              personaId: m77Persona === "AUTO" ? undefined : m77Persona,
              persist: false,
            };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: {
          narrative_plan?: typeof m77Plan;
          comparison?: typeof m77VariantSummary;
          plans?: Array<NonNullable<typeof m77Plan>>;
        };
        error?: { message?: string } | string;
      }>(res);
      if (m77CompareVariants) {
        const cmp = parsed.data?.data?.comparison ?? null;
        const firstPlan = parsed.data?.data?.plans?.[0] ?? null;
        if (!cmp || !firstPlan) {
          setErrorMsg(`M7.7 narrative variant preview failed (${parsed.status})`);
          setM77Plan(null);
          setM77VariantSummary(null);
        } else {
          setM77VariantSummary(cmp);
          setM77Plan(firstPlan);
        }
      } else {
        const plan = parsed.data?.data?.narrative_plan ?? null;
        if (!plan) {
          setErrorMsg(`M7.7 narrative preview failed (${parsed.status})`);
          setM77Plan(null);
        } else {
          setM77VariantSummary(null);
          setM77Plan(plan);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM77Busy(false);
    }
  };

  const handlePreviewAudio = async () => {
    if (!topic.trim()) {
      setErrorMsg(uiLang === "en" ? "Enter a topic first to preview M7.8 adaptive audio." : "Nhập chủ đề trước khi xem trước âm thanh M7.8.");
      return;
    }
    setErrorMsg("");
    setM78Busy(true);
    try {
      const res = await fetch("/api/v1/audio-intelligence/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          language,
          controls: {
            narrationEnabled: m78NarrationEnabled,
            language,
            preferredProvider: m78Provider,
            narrationStyle: m78DeliveryStyle,
            speechPace: m78SpeechPace,
            backgroundMusicEnabled: m78MusicEnabled,
            musicStyle: m78MusicStyle,
            soundEffectsEnabled: m78SfxEnabled,
            voiceOnlyMode: m78VoiceOnly,
            audioDescriptionEnabled: m78AudioDesc,
            audioQualityProfile: m78QualityProfile,
          },
        }),
      });
      const parsed = await parseFetchJson<{
        data?: { audio_plan?: typeof m78Plan };
        error?: { message?: string };
      }>(res);
      const plan = parsed.data?.data?.audio_plan ?? null;
      if (!plan) {
        setErrorMsg(parsed.data?.error?.message || `M7.8 audio preview failed (${parsed.status})`);
        setM78Plan(null);
      } else {
        setM78Plan(plan);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM78Busy(false);
    }
  };

  const handlePreviewQuality = async () => {
    if (!topic.trim()) {
      setErrorMsg(uiLang === "en" ? "Enter a topic first to run M7.9 educational quality check." : "Nhập chủ đề trước khi đánh giá chất lượng giáo dục M7.9.");
      return;
    }
    setErrorMsg("");
    setM79Busy(true);
    try {
      const res = await fetch("/api/v1/educational-quality/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          targetAudience: "general_learners",
          learningObjectives: [
            {
              objectiveId: "lo-1",
              statement: `Understand the core scientific mechanism of ${topic.trim()}`,
              requiredConcepts: [topic.trim().split(/\s+/)[0] || "concept"],
              essential: true,
            },
          ],
          explanationSegments: [
            {
              segmentId: "seg-preview-1",
              title: `Core Mechanism of ${topic.trim()}`,
              text: `This educational preview explains ${topic.trim()} with explicit assumptions, step-by-step definitions, and verifiable scientific boundaries.`,
              hasExample: true,
              caveats: ["Preview evaluation prior to full render; MP4 technical delivery remains NOT_VERIFIED until rendered."],
            },
          ],
        }),
      });
      const parsed = await parseFetchJson<{
        data?: { quality_report?: typeof m79Report };
        error?: { message?: string };
      }>(res);
      const rep = parsed.data?.data?.quality_report ?? null;
      if (!rep) {
        setErrorMsg(parsed.data?.error?.message || `M7.9 quality check failed (${parsed.status})`);
        setM79Report(null);
      } else {
        setM79Report(rep);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM79Busy(false);
    }
  };

  const handlePreviewProductionIntelligence = async () => {
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Enter a topic first to preview M7.10 autonomous production intelligence."
          : "Nhập chủ đề trước khi xem kế hoạch trí tuệ sản xuất M7.10."
      );
      return;
    }
    setErrorMsg("");
    setM710Busy(true);
    try {
      const res = await fetch("/api/v1/production-intelligence/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          language,
          productionMode: m710Mode,
        }),
      });
      const parsed = await parseFetchJson<{
        data?: { production_plan?: typeof m710Plan };
        error?: { message?: string };
      }>(res);
      const planObj = parsed.data?.data?.production_plan ?? null;
      if (!planObj) {
        setErrorMsg(parsed.data?.error?.message || `M7.10 intelligence preview failed (${parsed.status})`);
        setM710Plan(null);
      } else {
        setM710Plan(planObj);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM710Busy(false);
    }
  };

  const handlePreviewPlan = async () => {
    setErrorMsg("");
    setPlanBusy(true);
    try {
      const reqBody = buildRequestBody();
      const [res, underRes] = await Promise.all([
        fetch("/api/create/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqBody),
        }),
        topic.trim()
          ? fetch("/api/v1/understanding/interpret", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                topic: topic.trim(),
                language,
                target_audience: audience.trim() || undefined,
                domain_hint: domain !== "auto" ? domain : undefined,
                persist: false,
              }),
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      const parsed = await parseFetchJson<PlanPreviewData & { error?: string }>(res);
      if (!parsed.data) {
        setErrorMsg(parsed.error || `Plan preview failed (${parsed.status})`);
        setPlanPreview(null);
      } else {
        setPlanPreview(parsed.data);
        if (!parsed.data.valid && parsed.data.errors?.length) {
          setErrorMsg(parsed.data.errors.map((e) => `${e.category}: ${e.message}`).join(" | "));
        }
      }
      if (underRes && underRes.ok) {
        const uParsed = await parseFetchJson<{ data?: { plan?: M71UnderstandingPlanView } }>(underRes);
        const uPlan = uParsed.data?.data?.plan;
        if (uPlan) {
          setUnderstandingPlan(uPlan);
          setEditedNormalizedTopic(uPlan.understanding.normalized_topic);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setPlanBusy(false);
    }
  };

  const handleSubmitUnified = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Please enter an educational topic before submitting."
          : "Vui lòng nhập chủ đề giáo dục trước khi bắt đầu sản xuất."
      );
      return;
    }
    setSubmitBusy(true);
    try {
      const res = await fetch("/api/create/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildRequestBody()),
      });
      const parsed = await parseFetchJson<{
        job?: UnifiedCreateJob;
        error?: string;
        errors?: Array<{ category: string; message: string }>;
      }>(res);
      if (!parsed.ok || !parsed.data?.job) {
        const msg =
          parsed.data?.errors?.map((er) => `${er.category}: ${er.message}`).join(" | ") ||
          parsed.data?.error ||
          parsed.error ||
          `Create submission failed (${parsed.status})`;
        setErrorMsg(msg);
        return;
      }
      const created = parsed.data.job;
      setActiveJob(created);
      setResultTab("workflow");
      try {
        window.localStorage.setItem(ACTIVE_JOB_STORAGE_KEY, created.create_job_id);
        const url = new URL(window.location.href);
        url.searchParams.set("createJobId", created.create_job_id);
        window.history.replaceState({}, "", url.toString());
      } catch {
        /* ignore */
      }
      await refreshHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleJobAction = async (
    action: "pause" | "resume" | "cancel" | "retry" | "retry_stage",
    stageId?: string
  ) => {
    if (!activeJob) return;
    setActionBusy(true);
    setErrorMsg("");
    try {
      const res = await fetch(
        `/api/create/jobs/${encodeURIComponent(activeJob.create_job_id)}/action`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, stageId }),
        }
      );
      const parsed = await parseFetchJson<{ job?: UnifiedCreateJob; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.job) {
        setErrorMsg(parsed.data?.error || parsed.error || `Action ${action} failed`);
      } else {
        setActiveJob(parsed.data.job);
        await refreshHistory();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  };

  const selectedDomainInfo = caps?.domains.find((d) => d.id === domain) ?? null;

  return (
    <div className="space-y-6">
      <OneClickHeroSection
        uiLang={uiLang}
        caps={caps}
        topic={topic}
        submitBusy={submitBusy}
        onChangeTopic={(val) => {
          setTopic(val);
          onSyncTopic?.(val);
        }}
        onSubmitOneClick={(e) => void handleSubmitUnified(e)}
      />

      {/* ── Unified Create Request Form (15 Real Controls) ── */}
      <form
        onSubmit={handleSubmitUnified}
        className="rounded-xl border border-gray-700 bg-gray-900/90 p-5 space-y-5"
      >
        {/* Row 1: Topic + Domain */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-gray-200 mb-1.5" htmlFor="unified-topic">
              {uiLang === "en" ? "1. Educational Topic *" : "1. Chủ đề giáo dục *"}
            </label>
            <input
              id="unified-topic"
              type="text"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                onSyncTopic?.(e.target.value);
              }}
              placeholder={
                uiLang === "en"
                  ? "e.g. Fourier series, Electromagnetic induction, Photosynthesis, Neural network backpropagation"
                  : "VD: Fourier series, Electromagnetic induction, Photosynthesis, Neural network backpropagation"
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-4 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              required
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                "Fourier series",
                "Electromagnetic induction",
                "Photosynthesis",
                "Neural network backpropagation",
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setTopic(sample);
                    onSyncTopic?.(sample);
                  }}
                  className="rounded border border-cyan-800/60 bg-cyan-950/30 px-2 py-0.5 text-[11px] text-cyan-200 hover:border-cyan-400"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-200 mb-1.5" htmlFor="unified-domain">
              {uiLang === "en" ? "2. Domain (Auto or 12 Categories)" : "2. Lĩnh vực (Tự nhận diện / 12 ngành)"}
            </label>
            <select
              id="unified-domain"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2.5 text-sm text-white"
            >
              <option value="auto">
                {uiLang === "en" ? "Auto-detect domain (Recommended)" : "Tự động nhận diện (Khuyến nghị)"}
              </option>
              {(caps?.domains ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {uiLang === "en" ? d.label_en : d.label_vi} [{d.capability_status}]
                </option>
              ))}
            </select>
            {selectedDomainInfo && (
              <p className="mt-1 text-[11px] text-gray-400">
                <span className={`inline-block rounded border px-1.5 py-0.5 mr-1 text-[10px] font-mono ${statusTone(selectedDomainInfo.capability_status)}`}>
                  {selectedDomainInfo.capability_status}
                </span>
                {selectedDomainInfo.note}
              </p>
            )}
          </div>
        </div>

        {/* Row 2: Description & Learning Objectives */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1" htmlFor="unified-desc">
              {uiLang === "en" ? "3. Topic Description (Optional)" : "3. Mô tả bổ sung (Tùy chọn)"}
            </label>
            <textarea
              id="unified-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                uiLang === "en"
                  ? "Specific angle, assumptions, or phenomenon to highlight..."
                  : "Góc nhìn, giả định hoặc hiện tượng cần nhấn mạnh..."
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1" htmlFor="unified-obj">
              {uiLang === "en" ? "4. Learning Objectives (1 per line)" : "4. Mục tiêu học tập (Mỗi dòng 1 ý)"}
            </label>
            <textarea
              id="unified-obj"
              rows={2}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              placeholder={
                uiLang === "en"
                  ? "Understand core mechanism\nInterpret mathematical equation visually"
                  : "Hiểu cơ chế cốt lõi\nLiên hệ công thức với hình ảnh trực quan"
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        {/* Row 3: Audience, Language, Duration, Aspect Ratio, Visual Style */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-audience">
              {uiLang === "en" ? "5. Target Audience" : "5. Đối tượng"}
            </label>
            <input
              id="unified-audience"
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder={uiLang === "en" ? "High school / STEM" : "Học sinh THPT / STEM"}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-lang">
              {uiLang === "en" ? "6. Language" : "6. Ngôn ngữ"}
            </label>
            <select
              id="unified-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as "vi" | "en")}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </div>
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-duration">
              {uiLang === "en" ? "7. Duration (20–120s)" : "7. Thời lượng (20–120s)"}
            </label>
            <input
              id="unified-duration"
              type="number"
              min={20}
              max={120}
              value={duration}
              onChange={(e) => setDuration(Math.min(120, Math.max(20, Number(e.target.value) || 52)))}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-aspect">
              {uiLang === "en" ? "8. Aspect Ratio" : "8. Khung hình"}
            </label>
            <select
              id="unified-aspect"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as "vertical_9x16" | "landscape_16x9")}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            >
              <option value="vertical_9x16">9:16 Vertical</option>
              <option value="landscape_16x9">16:9 Landscape</option>
            </select>
          </div>
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-style">
              {uiLang === "en" ? "9. Visual Style" : "9. Phong cách hình ảnh"}
            </label>
            <select
              id="unified-style"
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            >
              <option value="scientific_precision">Scientific Precision</option>
              <option value="cinematic_explainer">Cinematic Explainer</option>
              <option value="conceptual_board">Conceptual Board</option>
              <option value="technical_diagram">Technical Diagram</option>
              <option value="documentary_clean">Documentary Clean</option>
            </select>
          </div>
        </div>

        {/* Row 4: Narration, Subtitles, Quality, Template Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs border-t border-gray-800 pt-4">
          <div className="space-y-1.5">
            <span className="block font-medium text-gray-300">
              {uiLang === "en" ? "10. Narration & Audio" : "10. Giọng đọc & Âm thanh"}
            </span>
            <label className="flex items-center gap-2 text-gray-300">
              <input
                type="checkbox"
                checked={narrationEnabled}
                onChange={(e) => setNarrationEnabled(e.target.checked)}
              />
              {uiLang === "en" ? "Enable Narration" : "Bật thuyết minh"}
            </label>
            <select
              value={audioMode}
              onChange={(e) => setAudioMode(e.target.value as "voice_and_music" | "music_only")}
              disabled={!narrationEnabled}
              className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50"
            >
              <option value="voice_and_music">Voice + Music</option>
              <option value="music_only">Music Only</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block font-medium text-gray-300">
              {uiLang === "en" ? "11. Subtitles (SRT/ASS)" : "11. Phụ đề (SRT/ASS)"}
            </span>
            <label className="flex items-center gap-2 text-gray-300">
              <input
                type="checkbox"
                checked={subtitlesEnabled}
                onChange={(e) => setSubtitlesEnabled(e.target.checked)}
              />
              {uiLang === "en" ? "Generate Subtitles" : "Tạo phụ đề đồng bộ"}
            </label>
            <label className="flex items-center gap-2 text-gray-400">
              <input
                type="checkbox"
                checked={subtitleBurnIn}
                onChange={(e) => setSubtitleBurnIn(e.target.checked)}
                disabled={!subtitlesEnabled}
              />
              {uiLang === "en" ? "Burn subtitles into MP4" : "Gắn phụ đề vào video"}
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="block font-medium text-gray-300">
              {uiLang === "en" ? "12. Quality & Complexity" : "12. Chất lượng & Độ sâu"}
            </span>
            <select
              value={qualityTier}
              onChange={(e) => setQualityTier(e.target.value as "standard" | "high" | "strict_scientific")}
              className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white"
            >
              <option value="high">High (Scientific + Tech QC)</option>
              <option value="strict_scientific">Strict Scientific Gate</option>
              <option value="standard">Standard</option>
            </select>
            <select
              value={complexity}
              onChange={(e) => setComplexity(e.target.value as "beginner" | "intermediate" | "advanced")}
              className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block font-medium text-gray-300">
              {uiLang === "en" ? "13. M6.7 Template Selection" : "13. Chọn Template M6.7"}
            </span>
            <select
              value={templateMode}
              onChange={(e) => setTemplateMode(e.target.value as "auto" | "manual")}
              className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white"
            >
              <option value="auto">{uiLang === "en" ? "Automatic (M6.7 Planner)" : "Tự động chọn (M6.7 Planner)"}</option>
              <option value="manual">{uiLang === "en" ? "Manual Template" : "Chọn Template thủ công"}</option>
            </select>
            {templateMode === "manual" && (
              <select
                value={manualTemplateId}
                onChange={(e) => setManualTemplateId(e.target.value)}
                className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white"
              >
                <option value="">-- Select M6.7 template --</option>
                {(caps?.templates.items ?? []).map((t) => (
                  <option key={t.template_id} value={t.template_id}>
                    {t.name} ({t.category} · {t.capability_status})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <M74M75ControlsSection
          uiLang={uiLang}
          m74={{
            showControls: m74ShowControls,
            setShowControls: setM74ShowControls,
            mode: m74Mode,
            setMode: setM74Mode,
            audienceLevel: m74AudienceLevel,
            setAudienceLevel: setM74AudienceLevel,
            depth: m74Depth,
            setDepth: setM74Depth,
            style: m74Style,
            setStyle: setM74Style,
            mathDepth: m74MathDepth,
            setMathDepth: setM74MathDepth,
            exampleIntensity: m74ExampleIntensity,
            setExampleIntensity: setM74ExampleIntensity,
            analogyPref: m74AnalogyPref,
            setAnalogyPref: setM74AnalogyPref,
            visualPref: m74VisualPref,
            setVisualPref: setM74VisualPref,
            pacingPref: m74PacingPref,
            setPacingPref: setM74PacingPref,
            misconceptionCov: m74MisconceptionCov,
            setMisconceptionCov: setM74MisconceptionCov,
          }}
          advanced={{
            showAdvanced,
            setShowAdvanced,
            resolution,
            setResolution,
            priority,
            setPriority,
            productionMode,
            setProductionMode,
          }}
          m75={{
            showControls: m75ShowControls,
            setShowControls: setM75ShowControls,
            mode: m75Mode,
            setMode: setM75Mode,
            style: m75Style,
            setStyle: setM75Style,
            dimPref: m75DimPref,
            setDimPref: setM75DimPref,
            cameraMove: m75CameraMove,
            setCameraMove: setM75CameraMove,
            diagramIntensity: m75DiagramIntensity,
            setDiagramIntensity: setM75DiagramIntensity,
            animIntensity: m75AnimIntensity,
            setAnimIntensity: setM75AnimIntensity,
            sciDetail: m75SciDetail,
            setSciDetail: setM75SciDetail,
            complexity: m75Complexity,
            setComplexity: setM75Complexity,
            cinematic: m75Cinematic,
            setCinematic: setM75Cinematic,
            colorDir: m75ColorDir,
            setColorDir: setM75ColorDir,
          }}
        />

        {/* Actions: M7.1 Understand Topic + 14. Preview Plan + 15. Submit Video Job */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void handleAnalyzeUnderstanding()}
            disabled={understandingBusy || m74Busy || planBusy || submitBusy}
            className="rounded-lg border border-indigo-500/70 bg-indigo-950/50 px-4 py-2.5 text-sm font-medium text-indigo-200 hover:bg-indigo-900/60 disabled:opacity-50"
          >
            {understandingBusy
              ? uiLang === "en" ? "Understanding Topic…" : "Đang phân tích chủ đề…"
              : uiLang === "en" ? "Understand Topic (M7.1)" : "Phân tích Chủ đề (M7.1)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewExplanation()}
            disabled={m74Busy || m75Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-emerald-500/70 bg-emerald-950/50 px-4 py-2.5 text-sm font-medium text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-50"
          >
            {m74Busy
              ? uiLang === "en" ? "Building Explanation…" : "Đang lập kế hoạch giải thích…"
              : uiLang === "en" ? "Preview Explanation (M7.4)" : "Xem trước Giải thích (M7.4)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewVisualDirection()}
            disabled={m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-violet-500/70 bg-violet-950/50 px-4 py-2.5 text-sm font-medium text-violet-200 hover:bg-violet-900/60 disabled:opacity-50"
          >
            {m75Busy
              ? uiLang === "en" ? "Directing Visuals…" : "Đang lập đạo diễn hình ảnh…"
              : uiLang === "en" ? "Preview Visual Direction (M7.5)" : "Xem trước Đạo diễn Hình ảnh (M7.5)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewNarrative()}
            disabled={m78Busy || m77Busy || m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-amber-500/70 bg-amber-950/50 px-4 py-2.5 text-sm font-medium text-amber-200 hover:bg-amber-900/60 disabled:opacity-50"
          >
            {m77Busy
              ? uiLang === "en" ? "Planning Narrative…" : "Đang lập cấu trúc kể chuyện…"
              : uiLang === "en" ? "Preview Narrative (M7.7)" : "Xem trước Kể chuyện (M7.7)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewAudio()}
            disabled={m79Busy || m78Busy || m77Busy || m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-emerald-500/70 bg-emerald-950/50 px-4 py-2.5 text-sm font-medium text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-50"
          >
            {m78Busy
              ? uiLang === "en" ? "Planning Audio…" : "Đang lập âm thanh M7.8…"
              : uiLang === "en" ? "Preview Adaptive Audio (M7.8)" : "Xem trước Âm thanh Thích ứng (M7.8)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewQuality()}
            disabled={m710Busy || m79Busy || m78Busy || m77Busy || m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-sky-500/70 bg-sky-950/50 px-4 py-2.5 text-sm font-medium text-sky-200 hover:bg-sky-900/60 disabled:opacity-50"
          >
            {m79Busy
              ? uiLang === "en" ? "Evaluating Quality…" : "Đang đánh giá chất lượng M7.9…"
              : uiLang === "en" ? "Evaluate Educational Quality (M7.9)" : "Đánh giá Chất lượng Giáo dục (M7.9)"}
          </button>
          <select
            data-testid="m710-mode-select"
            aria-label="M7.10 Production Mode"
            value={m710Mode}
            onChange={(e) => setM710Mode(e.target.value as typeof m710Mode)}
            className="rounded-lg border border-violet-500/70 bg-slate-950 px-3 py-2.5 text-xs font-medium text-violet-200"
          >
            <option value="FAST">M7.10 Mode: FAST</option>
            <option value="STANDARD">M7.10 Mode: STANDARD</option>
            <option value="DEEP_RESEARCH">M7.10 Mode: DEEP_RESEARCH</option>
            <option value="SCIENTIFIC_DOCUMENTARY">M7.10 Mode: SCIENTIFIC_DOCUMENTARY</option>
            <option value="VISUAL_EXPLORATION">M7.10 Mode: VISUAL_EXPLORATION</option>
            <option value="FULL_AUTONOMOUS">M7.10 Mode: FULL_AUTONOMOUS</option>
          </select>
          <button
            type="button"
            onClick={() => void handlePreviewProductionIntelligence()}
            disabled={m710Busy || m79Busy || m78Busy || m77Busy || m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-violet-500/70 bg-violet-950/50 px-4 py-2.5 text-sm font-medium text-violet-200 hover:bg-violet-900/60 disabled:opacity-50"
          >
            {m710Busy
              ? uiLang === "en" ? "Planning M7.10 Intelligence…" : "Đang lập trí tuệ M7.10…"
              : uiLang === "en" ? "Preview Production Intelligence (M7.10)" : "Xem trước Trí tuệ Sản xuất (M7.10)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewPlan()}
            disabled={planBusy || submitBusy}
            className="rounded-lg border border-cyan-500/70 bg-cyan-950/50 px-4 py-2.5 text-sm font-medium text-cyan-200 hover:bg-cyan-900/60 disabled:opacity-50"
          >
            {planBusy
              ? uiLang === "en" ? "Analyzing Plan…" : "Đang lập kế hoạch…"
              : uiLang === "en" ? "14. Preview Production Plan (M6.7 + M4.5)" : "14. Xem trước Kế hoạch Sản xuất (M6.7 + M4.5)"}
          </button>
          <button
            type="submit"
            disabled={submitBusy}
            className="flex-1 min-w-[240px] rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50"
          >
            {submitBusy
              ? uiLang === "en" ? "Submitting to M6 Control Plane…" : "Đang khởi tạo Job trên M6…"
              : uiLang === "en" ? "15. Create Educational Video (Unified M4 × M6)" : "15. Tạo Video Giáo Dục (Luồng Thống Nhất M4 × M6)"}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-600 bg-rose-950/40 p-3 text-xs text-rose-200" role="alert">
            {errorMsg}
          </div>
        )}

        <IntelligencePreviewsSection
          uiLang={uiLang}
          m74Plan={m74Plan}
          m75Plan={m75Plan}
          m77={{
            showControls: m77ShowControls,
            setShowControls: setM77ShowControls,
            mode: m77Mode,
            setMode: setM77Mode,
            style: m77Style,
            setStyle: setM77Style,
            structure: m77Structure,
            setStructure: setM77Structure,
            durationPreset: m77DurationPreset,
            setDurationPreset: setM77DurationPreset,
            hookType: m77HookType,
            setHookType: setM77HookType,
            persona: m77Persona,
            setPersona: setM77Persona,
            compareVariants: m77CompareVariants,
            setCompareVariants: setM77CompareVariants,
          }}
          m77Plan={m77Plan}
          m77VariantSummary={m77VariantSummary}
          m78={{
            showControls: m78ShowControls,
            setShowControls: setM78ShowControls,
            provider: m78Provider,
            setProvider: setM78Provider,
            deliveryStyle: m78DeliveryStyle,
            setDeliveryStyle: setM78DeliveryStyle,
            speechPace: m78SpeechPace,
            setSpeechPace: setM78SpeechPace,
            musicStyle: m78MusicStyle,
            setMusicStyle: setM78MusicStyle,
            qualityProfile: m78QualityProfile,
            setQualityProfile: setM78QualityProfile,
            narrationEnabled: m78NarrationEnabled,
            setNarrationEnabled: setM78NarrationEnabled,
            musicEnabled: m78MusicEnabled,
            setMusicEnabled: setM78MusicEnabled,
            sfxEnabled: m78SfxEnabled,
            setSfxEnabled: setM78SfxEnabled,
            voiceOnly: m78VoiceOnly,
            setVoiceOnly: setM78VoiceOnly,
            audioDesc: m78AudioDesc,
            setAudioDesc: setM78AudioDesc,
          }}
          m78Plan={m78Plan}
          m79Report={m79Report}
          m710Plan={m710Plan}
          understandingPlan={understandingPlan}
          editedNormalizedTopic={editedNormalizedTopic}
          setEditedNormalizedTopic={setEditedNormalizedTopic}
          onApplyNormalizedTopic={(trimmed) => {
            setTopic(trimmed);
            onSyncTopic?.(trimmed);
          }}
          planPreview={planPreview}
        />
      </form>

      {activeJob && (
        <JobMonitorAndResultsSection
          activeJob={activeJob}
          actionBusy={actionBusy}
          resultTab={resultTab}
          onChangeTab={setResultTab}
          onJobAction={(action, stageId) => void handleJobAction(action, stageId)}
          onRefreshJob={(jobId) => void fetchJobById(jobId)}
        />
      )}

      <RecentJobsHistorySection
        uiLang={uiLang}
        jobsHistory={jobsHistory}
        activeJobId={activeJob?.create_job_id ?? null}
        onRefresh={() => void refreshHistory()}
        onSelectJob={(jobId) => void fetchJobById(jobId)}
      />
    </div>
  );
}
