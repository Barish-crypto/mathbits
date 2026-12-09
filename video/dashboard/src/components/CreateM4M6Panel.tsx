"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CREATE_ENGINE_SPECS,
  M45_VARIANT_OPTIONS,
  M66_FAILURE_POLICIES,
  M66_SCHEDULING_POLICIES,
  M67_COMPLEXITIES,
  M6_PRIORITIES,
  engineLabel,
  engineSummary,
  parseBatchTopics,
  type CreateEngineId,
  type CreateOrientation,
  type M43AudioMode,
  type M43ExecutionMode,
  type M45VariantType,
  type M66FailurePolicy,
  type M66SchedulingPolicy,
  type M67Complexity,
  type M6Priority,
} from "@/lib/createEngineCatalog";
import { parseFetchJson } from "@/lib/parseFetchJson";
import type { UiLang } from "@/lib/uiLocale";

export interface M4M6OptionsState {
  orientation: CreateOrientation;
  m43AudioMode: M43AudioMode;
  m43ExecutionMode: M43ExecutionMode;
  m43Audience: string;
  m43RunMediaRender: boolean;
  m45Variants: M45VariantType[];
  m45EnableRefinement: boolean;
  m45RunMediaRender: boolean;
  m45Async: boolean;
  m6Priority: M6Priority;
  m6RunMediaRender: boolean;
  m6EnableRefinement: boolean;
  m6WorkflowTemplateId: string;
  m67Complexity: M67Complexity;
  m66BatchName: string;
  m66BatchTopicsText: string;
  m66SchedulingPolicy: M66SchedulingPolicy;
  m66FailurePolicy: M66FailurePolicy;
  m66Concurrency: number;
  m66RunMediaRender: boolean;
}

export interface M4M6LiveSummary {
  m6Health?: string;
  cpuCores?: number;
  freeRamMb?: number;
  artifactCount?: number;
  m67TotalTemplates?: number;
  m67DomainCount?: number;
  m43Domains: Array<{ domainId: string; label?: string; status?: string }>;
  m62Templates: Array<{
    template_id: string;
    name: string;
    category: string;
    domain_id: string | null;
    capability_status: string;
  }>;
}

export interface M4M6ExecutionResult {
  engine: CreateEngineId;
  id: string;
  status: string;
  title: string;
  detailLines: string[];
  consoleHref: string;
  videoUrl?: string | null;
}

interface M45PlanPreview {
  ok?: boolean;
  error?: string;
  plan?: {
    planId: string;
    targetDurationSec: number;
    narrative?: {
      structureId: string;
      explanationStrategy: string;
      coreLearningObjective: string;
      scenes: Array<{ sceneId: string; stageLabel: string; title: string; targetDurationSec: number }>;
    };
    visualStrategy?: {
      primaryMethod: string;
      uses3D: boolean;
      decisions: Array<{ visualMethod: string; animationMethod: string; capabilityStatus: string }>;
    };
    decisions?: Array<{ decisionType: string; selectedStrategy: string; confidence: number }>;
  };
}

interface M67PlanPreview {
  selection?: {
    detected_domain: string | null;
    detected_concept: string | null;
    match_tier: string;
    explanation: string;
    alternatives: Array<{ template_id: string; capability_status: string; score: number }>;
  };
  plan?: {
    plan_id: string;
    selected_template_id: string;
    selected_template_version: string;
    capability_status: string;
    executable: boolean;
    estimated_duration_sec?: number;
    components?: string[];
    adaptations?: string[];
  };
  error?: string;
}

interface CreateM4M6PanelProps {
  uiLang: UiLang;
  engine: CreateEngineId;
  onEngineChange: (next: CreateEngineId) => void;
  options: M4M6OptionsState;
  onOptionsChange: (patch: Partial<M4M6OptionsState>) => void;
  effectiveTopic: string;
  language: string;
  durationTarget: number;
  filteredCatalogTopics: string[];
  loading: boolean;
  lastResult: M4M6ExecutionResult | null;
}

export function CreateM4M6Panel({
  uiLang,
  engine,
  onEngineChange,
  options,
  onOptionsChange,
  effectiveTopic,
  language,
  durationTarget,
  filteredCatalogTopics,
  loading,
  lastResult,
}: CreateM4M6PanelProps) {
  const [summary, setSummary] = useState<M4M6LiveSummary>({
    m43Domains: [],
    m62Templates: [],
  });
  const [m45Plan, setM45Plan] = useState<M45PlanPreview | null>(null);
  const [m45PlanBusy, setM45PlanBusy] = useState(false);
  const [m45PlanError, setM45PlanError] = useState("");
  const [m67Plan, setM67Plan] = useState<M67PlanPreview | null>(null);
  const [m67PlanBusy, setM67PlanBusy] = useState(false);
  const [m67PlanError, setM67PlanError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [statusRes, wfRes, tplRes, domRes] = await Promise.allSettled([
        fetch("/api/m6/status", { cache: "no-store" }),
        fetch("/api/m6/workflows/templates", { cache: "no-store" }),
        fetch("/api/m6/templates/v2/overview", { cache: "no-store" }),
        fetch("/api/m43/domains", { cache: "no-store" }),
      ]);
      if (cancelled) return;
      const next: M4M6LiveSummary = { m43Domains: [], m62Templates: [] };

      if (statusRes.status === "fulfilled") {
        const parsed = await parseFetchJson<{
          diagnostics?: {
            health?: string;
            artifactCount?: number;
            scheduler?: { host?: { cpuCores?: number; freeRamMb?: number } };
          };
        }>(statusRes.value).catch(() => null);
        if (parsed?.ok && parsed.data?.diagnostics) {
          next.m6Health = parsed.data.diagnostics.health;
          next.artifactCount = parsed.data.diagnostics.artifactCount;
          next.cpuCores = parsed.data.diagnostics.scheduler?.host?.cpuCores;
          next.freeRamMb = parsed.data.diagnostics.scheduler?.host?.freeRamMb;
        }
      }
      if (wfRes.status === "fulfilled") {
        const parsed = await parseFetchJson<{
          templates?: M4M6LiveSummary["m62Templates"];
        }>(wfRes.value).catch(() => null);
        if (parsed?.ok && Array.isArray(parsed.data?.templates)) {
          next.m62Templates = parsed.data.templates;
        }
      }
      if (tplRes.status === "fulfilled") {
        const parsed = await parseFetchJson<{
          totalTemplates?: number;
          domainCoverage?: Array<unknown>;
        }>(tplRes.value).catch(() => null);
        if (parsed?.ok && parsed.data) {
          next.m67TotalTemplates = parsed.data.totalTemplates;
          next.m67DomainCount = parsed.data.domainCoverage?.length;
        }
      }
      if (domRes.status === "fulfilled") {
        const parsed = await parseFetchJson<{
          domains?: Array<{ domainId?: string; id?: string; label?: string; status?: string }>;
        }>(domRes.value).catch(() => null);
        if (parsed?.ok && Array.isArray(parsed.data?.domains)) {
          next.m43Domains = parsed.data.domains.map((d) => ({
            domainId: String(d.domainId ?? d.id ?? ""),
            label: d.label,
            status: d.status,
          }));
        }
      }
      if (!cancelled) setSummary(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handlePreviewM45Plan = async () => {
    const topic = effectiveTopic.trim();
    if (!topic) {
      setM45PlanError(
        uiLang === "en"
          ? "Enter or select a topic first to preview the M4.5 Director Plan."
          : "Hãy nhập hoặc chọn một chủ đề trước để xem kế hoạch AI Director (M4.5)."
      );
      return;
    }
    setM45PlanBusy(true);
    setM45PlanError("");
    try {
      const res = await fetch("/api/m45/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          language: language === "en" ? "en" : "vi",
          orientation: options.orientation,
          targetDurationSec: Math.min(120, Math.max(20, Math.round(durationTarget || 52))),
          variantTypes: options.m45Variants.length ? options.m45Variants : ["scientific", "cinematic"],
        }),
      });
      const parsed = await parseFetchJson<M45PlanPreview>(res);
      if (!parsed.ok || !parsed.data?.plan) {
        setM45Plan(null);
        setM45PlanError(parsed.data?.error || parsed.error || `M4.5 plan failed (${parsed.status})`);
      } else {
        setM45Plan(parsed.data);
      }
    } catch (err) {
      setM45Plan(null);
      setM45PlanError(err instanceof Error ? err.message : String(err));
    } finally {
      setM45PlanBusy(false);
    }
  };

  const handlePreviewM67Plan = async () => {
    const topic = effectiveTopic.trim();
    if (!topic) {
      setM67PlanError(
        uiLang === "en"
          ? "Enter or select a topic first to run the M6.7 Adaptive Template Planner."
          : "Hãy nhập hoặc chọn chủ đề trước để chạy Bộ lập kế hoạch Template M6.7."
      );
      return;
    }
    setM67PlanBusy(true);
    setM67PlanError("");
    try {
      const res = await fetch("/api/m6/templates/v2/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          complexity: options.m67Complexity,
          desired_duration_sec: Math.min(60, Math.max(45, Math.round(durationTarget || 52))),
          aspect_ratio: options.orientation,
        }),
      });
      const parsed = await parseFetchJson<M67PlanPreview>(res);
      if (!parsed.ok || !parsed.data?.plan) {
        setM67Plan(null);
        setM67PlanError(parsed.data?.error || parsed.error || `M6.7 plan failed (${parsed.status})`);
      } else {
        setM67Plan(parsed.data);
      }
    } catch (err) {
      setM67Plan(null);
      setM67PlanError(err instanceof Error ? err.message : String(err));
    } finally {
      setM67PlanBusy(false);
    }
  };

  const toggleM45Variant = (variant: M45VariantType) => {
    const has = options.m45Variants.includes(variant);
    const next = has
      ? options.m45Variants.filter((v) => v !== variant)
      : [...options.m45Variants, variant];
    onOptionsChange({ m45Variants: next.length ? next : [variant] });
  };

  const batchTopics = parseBatchTopics(options.m66BatchTopicsText);

  return (
    <section
      className="rounded-xl border border-cyan-800/60 bg-gray-900/90 p-5 space-y-4"
      aria-labelledby="m4-m6-engine-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="m4-m6-engine-heading" className="text-base font-semibold text-cyan-300">
            {uiLang === "en"
              ? "Production Engine Hub — Full M4 (M4.1–M4.5) & M6 (M6.1–M6.7) Integration"
              : "Trung tâm Engine Sản xuất — Tích hợp toàn bộ M4 (M4.1–M4.5) & M6 (M6.1–M6.7)"}
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            {uiLang === "en"
              ? "Choose any M4 or M6 engine directly from /create: fast HUD reels, M4.3 evidence mode, M4.5 AI Director + M4.4 2D/3D motion, M6.1 Video OS, M6.2 DAG + M6.7 templates, or M6.6 multi-job batch."
              : "Chọn trực tiếp mọi engine M4 hoặc M6 ngay trên /create: Reel nhanh HUD, Chế độ bằng chứng M4.3, AI Director M4.5 + Motion 2D/3D M4.4, Video OS M6.1, DAG M6.2 + 68 Template M6.7, hoặc Batch tự hành M6.6."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px]">
          {summary.m6Health && (
            <span className="rounded-md border border-emerald-700/60 bg-emerald-950/50 px-2.5 py-1 text-emerald-200">
              M6 OS: <strong>{summary.m6Health}</strong>
              {Number.isFinite(summary.cpuCores) ? ` · ${summary.cpuCores}c` : ""}
              {Number.isFinite(summary.freeRamMb) ? ` · ${summary.freeRamMb}MB free` : ""}
            </span>
          )}
          {Number.isFinite(summary.m67TotalTemplates) && (
            <span className="rounded-md border border-cyan-700/60 bg-cyan-950/50 px-2.5 py-1 text-cyan-200">
              M6.7: <strong>{summary.m67TotalTemplates}</strong> templates
              {Number.isFinite(summary.m67DomainCount) ? ` · ${summary.m67DomainCount} domains` : ""}
            </span>
          )}
          {Number.isFinite(summary.artifactCount) && (
            <span className="rounded-md border border-indigo-700/60 bg-indigo-950/50 px-2.5 py-1 text-indigo-200">
              M6.4 Artifacts: <strong>{summary.artifactCount}</strong>
            </span>
          )}
        </div>
      </div>

      {/* 6-Engine Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5" role="radiogroup" aria-label="M4 and M6 Production Engine">
        {CREATE_ENGINE_SPECS.map((spec) => {
          const active = engine === spec.id;
          const isM6 = spec.family === "M6";
          return (
            <button
              key={spec.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={loading}
              onClick={() => onEngineChange(spec.id)}
              className={`rounded-lg border p-3 text-left transition ${
                active
                  ? isM6
                    ? "border-cyan-400 bg-cyan-950/50 text-white shadow-sm shadow-cyan-900/40"
                    : "border-teal-400 bg-teal-950/50 text-white shadow-sm shadow-teal-900/40"
                  : "border-gray-700 bg-gray-950/60 text-gray-300 hover:border-gray-500"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{engineLabel(spec, uiLang)}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                    isM6
                      ? "bg-cyan-900/70 text-cyan-200"
                      : "bg-teal-900/70 text-teal-200"
                  }`}
                >
                  {spec.badge}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-gray-400">
                {engineSummary(spec, uiLang)}
              </p>
            </button>
          );
        })}
      </div>

      {/* Shared Orientation control for M4.3 / M4.5 / M6.* */}
      {engine !== "free_produce" && (
        <div className="rounded-lg border border-gray-800 bg-gray-950/70 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-gray-300">
                {uiLang === "en" ? "Aspect Ratio:" : "Khung hình:"}
              </span>
              {(["vertical_9x16", "landscape_16x9"] as const).map((ori) => (
                <button
                  key={ori}
                  type="button"
                  disabled={loading}
                  onClick={() => onOptionsChange({ orientation: ori })}
                  className={`rounded-md border px-2.5 py-1 text-xs ${
                    options.orientation === ori
                      ? "border-cyan-400 bg-cyan-950/50 text-cyan-100"
                      : "border-gray-700 text-gray-400 hover:border-gray-500"
                  }`}
                >
                  {ori === "vertical_9x16" ? "9:16 Vertical (Shorts/Reels)" : "16:9 Landscape (YouTube/Class)"}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <Link href="/m43" className="text-sky-400 hover:underline">M4.3 Console</Link>
              <Link href="/m45" className="text-purple-300 hover:underline">M4.5 Director</Link>
              <Link href="/m6" className="text-cyan-300 hover:underline">M6 Video OS</Link>
            </div>
          </div>

          {/* ── M4.3 Evidence Mode Controls ── */}
          {engine === "m43" && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1" htmlFor="m43-audio">
                    {uiLang === "en" ? "Audio Mode" : "Chế độ âm thanh"}
                  </label>
                  <select
                    id="m43-audio"
                    value={options.m43AudioMode}
                    onChange={(e) =>
                      onOptionsChange({ m43AudioMode: e.target.value as M43AudioMode })
                    }
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white"
                    disabled={loading}
                  >
                    <option value="voice_and_music">Voice + Music (TTS + BGM)</option>
                    <option value="music_only">Music Only (No TTS)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 mb-1" htmlFor="m43-exec">
                    {uiLang === "en" ? "Execution Mode" : "Chế độ thực thi"}
                  </label>
                  <select
                    id="m43-exec"
                    value={options.m43ExecutionMode}
                    onChange={(e) =>
                      onOptionsChange({ m43ExecutionMode: e.target.value as M43ExecutionMode })
                    }
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white"
                    disabled={loading}
                  >
                    <option value="parallel_safe">parallel_safe (Faster)</option>
                    <option value="sequential">sequential (Strict step-by-step)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 mb-1" htmlFor="m43-audience">
                    {uiLang === "en" ? "Target Audience" : "Đối tượng người học"}
                  </label>
                  <input
                    id="m43-audience"
                    type="text"
                    value={options.m43Audience}
                    onChange={(e) => onOptionsChange({ m43Audience: e.target.value })}
                    placeholder={uiLang === "en" ? "e.g. Grade 10 students" : "VD: Học sinh lớp 10"}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white"
                    disabled={loading}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.m43RunMediaRender}
                  onChange={(e) => onOptionsChange({ m43RunMediaRender: e.target.checked })}
                  disabled={loading}
                />
                {uiLang === "en"
                  ? "Render full MP4 + SHA256 QC report (uncheck for fast plan/evidence dry run)"
                  : "Render MP4 đầy đủ + báo cáo QC SHA256 (bỏ chọn để chạy kiểm định nhanh không render)"}
              </label>
              {summary.m43Domains.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-gray-500">M4.3 Domains:</span>
                  {summary.m43Domains.map((d) => (
                    <span
                      key={d.domainId}
                      className="rounded border border-sky-800/60 bg-sky-950/40 px-2 py-0.5 text-[10px] text-sky-200"
                    >
                      {d.domainId}
                      {d.status ? ` (${d.status})` : ""}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── M4.5 AI Director + M4.4 2D/3D Scientific Motion Controls ── */}
          {engine === "m45" && (
            <div className="space-y-3 text-xs">
              <div>
                <span className="block text-gray-400 mb-1.5">
                  {uiLang === "en"
                    ? "Director Video Variants (M4.5 + M4.4 2D/3D Motion):"
                    : "Biến thể video AI Director (M4.5 + M4.4 Đồ họa khoa học 2D/3D):"}
                </span>
                <div className="flex flex-wrap gap-2">
                  {M45_VARIANT_OPTIONS.map((variant) => {
                    const checked = options.m45Variants.includes(variant);
                    return (
                      <button
                        key={variant}
                        type="button"
                        disabled={loading}
                        onClick={() => toggleM45Variant(variant)}
                        className={`rounded-md border px-2.5 py-1 capitalize ${
                          checked
                            ? "border-purple-400 bg-purple-950/60 text-purple-100"
                            : "border-gray-700 text-gray-400 hover:border-gray-500"
                        }`}
                      >
                        {checked ? "✓ " : ""}{variant}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.m45EnableRefinement}
                    onChange={(e) => onOptionsChange({ m45EnableRefinement: e.target.checked })}
                    disabled={loading}
                  />
                  {uiLang === "en" ? "Auto-Refinement Loop" : "Tự động tinh chỉnh (Refinement)"}
                </label>
                <label className="flex items-center gap-2 text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.m45RunMediaRender}
                    onChange={(e) => onOptionsChange({ m45RunMediaRender: e.target.checked })}
                    disabled={loading}
                  />
                  {uiLang === "en" ? "Render MP4 (CPU)" : "Render MP4 (CPU)"}
                </label>
                <label className="flex items-center gap-2 text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.m45Async}
                    onChange={(e) => onOptionsChange({ m45Async: e.target.checked })}
                    disabled={loading}
                  />
                  {uiLang === "en" ? "Background Async" : "Chạy nền (Async)"}
                </label>
                <button
                  type="button"
                  onClick={() => void handlePreviewM45Plan()}
                  disabled={loading || m45PlanBusy}
                  className="ml-auto rounded-lg border border-purple-500/70 bg-purple-950/50 px-3 py-1.5 text-purple-200 hover:bg-purple-900/60 disabled:opacity-50"
                >
                  {m45PlanBusy
                    ? uiLang === "en" ? "Planning…" : "Đang lập kế hoạch…"
                    : uiLang === "en" ? "Preview Director Plan (M4.5)" : "Xem trước kế hoạch AI Director (M4.5)"}
                </button>
              </div>
              {m45PlanError && <p className="text-rose-300">{m45PlanError}</p>}
              {m45Plan?.plan && (
                <div className="rounded-lg border border-purple-800/70 bg-purple-950/20 p-3 space-y-2">
                  <div className="flex flex-wrap justify-between gap-2 text-purple-200 font-medium">
                    <span>Director Plan: {m45Plan.plan.planId}</span>
                    <span>
                      Visual M4.4: {m45Plan.plan.visualStrategy?.primaryMethod ?? "—"} ·{" "}
                      {m45Plan.plan.visualStrategy?.uses3D ? "3D+2D" : "2D Precision"}
                    </span>
                  </div>
                  {m45Plan.plan.narrative && (
                    <p className="text-gray-300">
                      <strong>{m45Plan.plan.narrative.structureId}:</strong>{" "}
                      {m45Plan.plan.narrative.coreLearningObjective} ({m45Plan.plan.narrative.scenes.length} scenes)
                    </p>
                  )}
                  {m45Plan.plan.narrative?.scenes && m45Plan.plan.narrative.scenes.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {m45Plan.plan.narrative.scenes.slice(0, 6).map((sc) => (
                        <div key={sc.sceneId} className="rounded border border-gray-800 bg-gray-900/80 px-2 py-1 text-[11px]">
                          <span className="text-purple-300 font-mono">{sc.stageLabel}</span> · {sc.title} ({sc.targetDurationSec}s)
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── M6.1 Universal Video OS (M6.1 + M6.4 + M6.5) ── */}
          {engine === "m6_os" && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                <div>
                  <label className="block text-gray-400 mb-1" htmlFor="m6-priority">
                    {uiLang === "en" ? "Scheduler Priority (M6.3)" : "Độ ưu tiên Scheduler (M6.3)"}
                  </label>
                  <select
                    id="m6-priority"
                    value={options.m6Priority}
                    onChange={(e) => onOptionsChange({ m6Priority: e.target.value as M6Priority })}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white"
                    disabled={loading}
                  >
                    {M6_PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-gray-300 cursor-pointer pt-4">
                  <input
                    type="checkbox"
                    checked={options.m6RunMediaRender}
                    onChange={(e) => onOptionsChange({ m6RunMediaRender: e.target.checked })}
                    disabled={loading}
                  />
                  {uiLang === "en" ? "Render Final MP4 (CPU)" : "Render MP4 hoàn chỉnh (CPU)"}
                </label>
                <label className="flex items-center gap-2 text-gray-300 cursor-pointer pt-4">
                  <input
                    type="checkbox"
                    checked={options.m6EnableRefinement}
                    onChange={(e) => onOptionsChange({ m6EnableRefinement: e.target.checked })}
                    disabled={loading}
                  />
                  {uiLang === "en" ? "Enable Refinement + Traceability" : "Bật Refinement + Truy vết 10 mắt xích"}
                </label>
              </div>
              <p className="text-[11px] text-gray-400">
                {uiLang === "en"
                  ? "M6.1 automatically clamps duration to 45–60s, registers all artifacts in M6.4 SHA256 Registry, and builds a 10-link M6.5 Knowledge Traceability graph."
                  : "M6.1 tự chuẩn hóa thời lượng trong khung 45–60s, lưu mọi artifact vào Kho SHA256 M6.4 và dựng đồ thị truy vết tri thức 10 mắt xích M6.5."}
              </p>
            </div>
          )}

          {/* ── M6.2 DAG Workflow + M6.7 68-Template Intelligence ── */}
          {engine === "m6_workflow" && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1" htmlFor="m62-template">
                    {uiLang === "en" ? "M6.2 DAG Workflow Template" : "Template DAG Workflow (M6.2)"}
                  </label>
                  <select
                    id="m62-template"
                    value={options.m6WorkflowTemplateId}
                    onChange={(e) => onOptionsChange({ m6WorkflowTemplateId: e.target.value })}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white"
                    disabled={loading}
                  >
                    <option value="">
                      {uiLang === "en" ? "Auto-select by domain" : "Tự động chọn theo lĩnh vực"}
                    </option>
                    {summary.m62Templates.map((t) => (
                      <option key={t.template_id} value={t.template_id}>
                        {t.name} ({t.category} · {t.capability_status})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 mb-1" htmlFor="m67-complexity">
                    {uiLang === "en" ? "M6.7 Complexity Level" : "Độ sâu kiến thức (M6.7)"}
                  </label>
                  <select
                    id="m67-complexity"
                    value={options.m67Complexity}
                    onChange={(e) => onOptionsChange({ m67Complexity: e.target.value as M67Complexity })}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white"
                    disabled={loading}
                  >
                    {M67_COMPLEXITIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 mb-1" htmlFor="m62-priority">
                    {uiLang === "en" ? "Priority" : "Độ ưu tiên"}
                  </label>
                  <select
                    id="m62-priority"
                    value={options.m6Priority}
                    onChange={(e) => onOptionsChange({ m6Priority: e.target.value as M6Priority })}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white"
                    disabled={loading}
                  >
                    {M6_PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.m6RunMediaRender}
                    onChange={(e) => onOptionsChange({ m6RunMediaRender: e.target.checked })}
                    disabled={loading}
                  />
                  {uiLang === "en" ? "Render MP4 in workflow" : "Render MP4 trong luồng DAG"}
                </label>
                <button
                  type="button"
                  onClick={() => void handlePreviewM67Plan()}
                  disabled={loading || m67PlanBusy}
                  className="ml-auto rounded-lg border border-cyan-500/70 bg-cyan-950/50 px-3 py-1.5 text-cyan-200 hover:bg-cyan-900/60 disabled:opacity-50"
                >
                  {m67PlanBusy
                    ? uiLang === "en" ? "Analyzing…" : "Đang phân tích…"
                    : uiLang === "en" ? "Run M6.7 Adaptive Template Planner" : "Phân tích & chọn Template M6.7"}
                </button>
              </div>
              {m67PlanError && <p className="text-rose-300">{m67PlanError}</p>}
              {m67Plan?.plan && (
                <div className="rounded-lg border border-cyan-800/70 bg-cyan-950/20 p-3 space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-2 text-cyan-200 font-medium">
                    <span>
                      Template: {m67Plan.plan.selected_template_id} (v{m67Plan.plan.selected_template_version})
                    </span>
                    <span className="font-mono">
                      {m67Plan.plan.capability_status} · {m67Plan.selection?.match_tier}
                    </span>
                  </div>
                  {m67Plan.selection?.explanation && (
                    <p className="text-gray-300">{m67Plan.selection.explanation}</p>
                  )}
                  {m67Plan.plan.components && m67Plan.plan.components.length > 0 && (
                    <p className="text-[11px] text-gray-400">
                      Components ({m67Plan.plan.components.length}): {m67Plan.plan.components.join(" → ")}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── M6.6 Multi-Job Autonomous Batch Controls ── */}
          {engine === "m6_batch" && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1" htmlFor="m66-batch-name">
                    {uiLang === "en" ? "Batch Name" : "Tên lô sản xuất (Batch)"}
                  </label>
                  <input
                    id="m66-batch-name"
                    type="text"
                    value={options.m66BatchName}
                    onChange={(e) => onOptionsChange({ m66BatchName: e.target.value })}
                    placeholder={uiLang === "en" ? "e.g. Grade 10 STEM Sprint" : "VD: Chuỗi bài STEM Lớp 10"}
                    className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white"
                    disabled={loading}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-400 mb-1" htmlFor="m66-policy">
                      {uiLang === "en" ? "Scheduling Policy" : "Lập lịch M6.6"}
                    </label>
                    <select
                      id="m66-policy"
                      value={options.m66SchedulingPolicy}
                      onChange={(e) =>
                        onOptionsChange({ m66SchedulingPolicy: e.target.value as M66SchedulingPolicy })
                      }
                      className="w-full rounded-lg border border-gray-700 bg-gray-900 px-2.5 py-2 text-white"
                      disabled={loading}
                    >
                      {M66_SCHEDULING_POLICIES.map((pol) => (
                        <option key={pol} value={pol}>{pol}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1" htmlFor="m66-failure">
                      {uiLang === "en" ? "Failure Policy" : "Xử lý lỗi"}
                    </label>
                    <select
                      id="m66-failure"
                      value={options.m66FailurePolicy}
                      onChange={(e) =>
                        onOptionsChange({ m66FailurePolicy: e.target.value as M66FailurePolicy })
                      }
                      className="w-full rounded-lg border border-gray-700 bg-gray-900 px-2.5 py-2 text-white"
                      disabled={loading}
                    >
                      {M66_FAILURE_POLICIES.map((fp) => (
                        <option key={fp} value={fp}>{fp}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-gray-400" htmlFor="m66-topics">
                    {uiLang === "en"
                      ? `Batch Topics — one per line (${batchTopics.length} queued)`
                      : `Danh sách chủ đề trong Batch — mỗi dòng 1 chủ đề (${batchTopics.length} chủ đề)`}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={loading || !effectiveTopic.trim()}
                      onClick={() => {
                        const existing = parseBatchTopics(options.m66BatchTopicsText);
                        const merged = parseBatchTopics([...existing, effectiveTopic.trim()].join("\n"));
                        onOptionsChange({ m66BatchTopicsText: merged.join("\n") });
                      }}
                      className="rounded border border-cyan-700 bg-cyan-950/40 px-2 py-0.5 text-[11px] text-cyan-200 hover:bg-cyan-900/50 disabled:opacity-40"
                    >
                      {uiLang === "en" ? "+ Add current topic" : "+ Thêm chủ đề đang chọn"}
                    </button>
                    <button
                      type="button"
                      disabled={loading || filteredCatalogTopics.length === 0}
                      onClick={() => {
                        const picked = filteredCatalogTopics.slice(0, 6);
                        const merged = parseBatchTopics(
                          [...parseBatchTopics(options.m66BatchTopicsText), ...picked].join("\n")
                        );
                        onOptionsChange({ m66BatchTopicsText: merged.join("\n") });
                      }}
                      className="rounded border border-amber-700 bg-amber-950/40 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-900/50 disabled:opacity-40"
                    >
                      {uiLang === "en"
                        ? `+ Load ${Math.min(6, filteredCatalogTopics.length)} topics from filter`
                        : `+ Nạp ${Math.min(6, filteredCatalogTopics.length)} chủ đề từ bộ lọc`}
                    </button>
                  </div>
                </div>
                <textarea
                  id="m66-topics"
                  rows={4}
                  value={options.m66BatchTopicsText}
                  onChange={(e) => onOptionsChange({ m66BatchTopicsText: e.target.value })}
                  placeholder={
                    uiLang === "en"
                      ? "Binary Search\nMerge Sort divide and conquer\nFourier series"
                      : "Binary Search tìm kiếm nhị phân\nMerge Sort chia để trị\nĐạo hàm và tiếp tuyến"
                  }
                  className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white font-mono text-xs"
                  disabled={loading}
                />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-gray-300">
                  {uiLang === "en" ? "Concurrency:" : "Số luồng song song:"}
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={options.m66Concurrency}
                    onChange={(e) =>
                      onOptionsChange({
                        m66Concurrency: Math.min(4, Math.max(1, Math.round(Number(e.target.value) || 2))),
                      })
                    }
                    className="w-16 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-white"
                    disabled={loading}
                  />
                </label>
                <label className="flex items-center gap-2 text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.m66RunMediaRender}
                    onChange={(e) => onOptionsChange({ m66RunMediaRender: e.target.checked })}
                    disabled={loading}
                  />
                  {uiLang === "en" ? "Render MP4 for each batch job" : "Render MP4 cho từng job trong batch"}
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inline Result Card for M4.5 / M6.1 / M6.2+M6.7 / M6.6 */}
      {lastResult && (
        <div className="rounded-lg border border-emerald-600/70 bg-emerald-950/25 p-4 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-emerald-200">
              {lastResult.title} · <span className="font-mono">{lastResult.id}</span> ({lastResult.status})
            </div>
            <Link
              href={lastResult.consoleHref}
              className="rounded-md border border-emerald-500/70 bg-emerald-900/40 px-2.5 py-1 text-emerald-100 hover:bg-emerald-800/50"
            >
              {uiLang === "en" ? "Open Full Console →" : "Mở Console chi tiết →"}
            </Link>
          </div>
          {lastResult.detailLines.length > 0 && (
            <ul className="list-disc pl-4 space-y-0.5 text-gray-300">
              {lastResult.detailLines.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          )}
          {lastResult.videoUrl && (
            <video
              controls
              className="mt-2 max-h-[360px] rounded-lg border border-gray-700 bg-black"
              src={lastResult.videoUrl}
            />
          )}
        </div>
      )}
    </section>
  );
}
