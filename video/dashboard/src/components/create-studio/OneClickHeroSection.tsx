"use client";

import React from "react";
import type { UiLang } from "@/lib/uiLocale";
import { QUICK_SAMPLE_TOPICS, type CreateCapabilities } from "./types";

interface OneClickHeroSectionProps {
  uiLang: UiLang;
  caps: CreateCapabilities | null;
  topic: string;
  submitBusy: boolean;
  onChangeTopic: (value: string) => void;
  onSubmitOneClick: (e: React.FormEvent) => void;
}

export function OneClickHeroSection({
  uiLang,
  caps,
  topic,
  submitBusy,
  onChangeTopic,
  onSubmitOneClick,
}: OneClickHeroSectionProps) {
  return (
    <>
      {/* ── M7.11 One-Click Universal Video Creator Hero ── */}
      <section
        data-testid="m711-one-click-hero"
        className="rounded-xl border border-emerald-500/70 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/30 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-[11px] font-mono text-emerald-200">
                M7.11 ONE-CLICK CREATE
              </span>
              <h2 className="text-lg font-bold text-white">
                {uiLang === "en"
                  ? "Universal Educational Video Creator"
                  : "Trình Tạo Video Giáo Dục Tự Động Một Chạm"}
              </h2>
            </div>
            <p className="text-xs text-gray-300 mt-1">
              {uiLang === "en"
                ? "Enter a topic and click CREATE VIDEO once — M7 Production Brain, M6 Operating System, M4 Video Engine, and M7.9 Quality Gate run automatically with intelligent defaults."
                : "Nhập chủ đề và bấm CREATE VIDEO đúng một lần — M7, M6, M4 và kiểm định chất lượng M7.9 tự động phối hợp trọn gói."}
            </p>
          </div>
          {caps && (
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="rounded border border-emerald-700/60 bg-emerald-950/50 px-2 py-1 text-emerald-200">
                CPU: {caps.host.cpu_cores}c · {caps.host.free_ram_mb}MB free ({caps.host.gpu_available ? "GPU" : "CPU-only"})
              </span>
              <span className="rounded border border-cyan-700/60 bg-cyan-950/50 px-2 py-1 text-cyan-200">
                M6.7: {caps.templates.total} templates
              </span>
              <span className="rounded border border-indigo-700/60 bg-indigo-950/50 px-2 py-1 text-indigo-200">
                M6.4 Artifacts: {caps.artifact_registry.total_artifacts}
              </span>
              <span className="rounded border border-purple-700/60 bg-purple-950/50 px-2 py-1 text-purple-200">
                Queue: {caps.scheduler.active_jobs}/{caps.scheduler.max_concurrent_jobs} active
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            data-testid="m711-topic-input"
            type="text"
            value={topic}
            onChange={(e) => onChangeTopic(e.target.value)}
            placeholder={
              uiLang === "en"
                ? "Enter any educational topic (e.g. Fourier Series and Signal Reconstruction, Photosynthesis, Merge Sort)"
                : "Nhập chủ đề giáo dục (VD: Giải thích thuyết tương đối rộng, Quang hợp, Merge Sort)"
            }
            className="flex-1 rounded-lg border border-emerald-700/70 bg-slate-950 px-4 py-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
          />
          <button
            data-testid="m711-one-click-submit"
            type="button"
            disabled={submitBusy || !topic.trim()}
            onClick={(e) => onSubmitOneClick(e as unknown as React.FormEvent)}
            className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-6 py-3 text-sm font-bold text-slate-950 disabled:opacity-50 whitespace-nowrap"
          >
            {submitBusy
              ? uiLang === "en"
                ? "Creating Video…"
                : "Đang tạo video…"
              : "CREATE VIDEO"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-400">
          <span>{uiLang === "en" ? "Quick topics:" : "Gợi ý nhanh:"}</span>
          {QUICK_SAMPLE_TOPICS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => onChangeTopic(sample)}
              className="rounded border border-emerald-800/60 bg-emerald-950/30 px-2 py-0.5 text-[11px] text-emerald-200 hover:border-emerald-400"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      {/* ── Unified Pipeline Architecture Banner + Live M6 Telemetry ── */}
      <section className="rounded-xl border border-cyan-700/60 bg-gradient-to-br from-slate-900 via-gray-900 to-cyan-950/30 p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-cyan-500/20 border border-cyan-400/50 px-2 py-0.5 text-[11px] font-mono text-cyan-200">
                M6.7.1 UNIFIED CREATE
              </span>
              <h2 className="text-lg font-bold text-white">
                {uiLang === "en"
                  ? "Unified M4 × M6 Educational Video Production Pipeline"
                  : "Luồng Sản Xuất Video Giáo Dục Thống Nhất M4 × M6"}
              </h2>
            </div>
            <p className="text-xs text-gray-300 mt-1">
              CREATE → M7.10 Production Brain (M7.1–M7.8) → M6.1 Job Control Plane → M6.7 Template Selection → M6.2 Executable DAG → M6.3/M6.6 Scheduler → M4 Production Engine → M7.9 Educational Quality Gate → M6.4 SHA256 Artifacts → M6.5 Traceability → Final Video Result.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
