"use client";

import React from "react";
import type { UiLang } from "@/lib/uiLocale";
import { statusTone, type UnifiedCreateJob } from "./types";

interface RecentJobsHistorySectionProps {
  uiLang: UiLang;
  jobsHistory: UnifiedCreateJob[];
  activeJobId: string | null;
  onRefresh: () => void;
  onSelectJob: (jobId: string) => void;
}

export function RecentJobsHistorySection({
  uiLang,
  jobsHistory,
  activeJobId,
  onRefresh,
  onSelectJob,
}: RecentJobsHistorySectionProps) {
  if (jobsHistory.length === 0) return null;

  return (
    <section className="rounded-xl border border-gray-800 bg-gray-900/70 p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-200">
          {uiLang === "en"
            ? `Unified Create Job History (${jobsHistory.length})`
            : `Lịch sử Sản xuất Create (${jobsHistory.length})`}
        </h3>
        <button
          type="button"
          onClick={onRefresh}
          className="text-xs text-cyan-300 hover:underline"
        >
          Refresh
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {jobsHistory.slice(0, 9).map((j) => (
          <button
            key={j.create_job_id}
            type="button"
            onClick={() => onSelectJob(j.create_job_id)}
            className={`rounded-lg border p-2.5 text-left text-xs ${
              activeJobId === j.create_job_id
                ? "border-cyan-400 bg-cyan-950/40"
                : "border-gray-800 bg-gray-950/70 hover:border-gray-600"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-white truncate">{j.request.topic}</span>
              <span className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${statusTone(j.status)}`}>
                {j.status}
              </span>
            </div>
            <div className="mt-1 text-[10px] text-gray-400 font-mono truncate">
              {j.create_job_id} · {j.progress_pct}% · {j.detected_domain ?? "auto"}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
