"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  countInFlightJobs,
  isJobInFlight,
  jobStatusBadgeClass,
  jobsPollIntervalMs,
} from "@/lib/jobsStatus";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { localeTag, uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";
import { unwrapList } from "@/lib/unwrapList";

interface Job {
  id: string;
  user_id: string;
  topic: string;
  status: string;
  mode: string;
  language: string;
  created_at: string;
}

export default function JobsPage() {
  const [lang] = useUiLang();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastRefresh, setLastRefresh] = useState<string>("");
  const jobsRef = useRef<Job[]>([]);

  const fetchJobs = async (opts?: { quiet?: boolean }) => {
    try {
      const res = await fetch("/api/jobs?limit=50", { cache: "no-store" });
      const { ok, status, data } = await parseFetchJson<
        Job[] | { items?: Job[]; error?: string }
      >(res);
      if (!ok) {
        throw new Error(
          data && typeof data === "object" && "error" in data && data.error
            ? String(data.error)
            : `Failed to fetch jobs (${status})`
        );
      }
      const list = unwrapList<Job>(data);
      jobsRef.current = list;
      setJobs(list);
      setLastRefresh(new Date().toLocaleTimeString(localeTag(lang)));
      setError("");
    } catch (e) {
      jobsRef.current = [];
      setJobs([]);
      setLastRefresh("");
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  };

  useEffect(() => {
    void fetchJobs();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      const ms = jobsPollIntervalMs(countInFlightJobs(jobsRef.current));
      timer = setTimeout(() => {
        void fetchJobs({ quiet: true }).finally(schedule);
      }, ms);
    };
    schedule();
    return () => {
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- poll loop once on mount
  }, []);

  const inFlight = countInFlightJobs(jobs);
  const banner =
    inFlight > 0 ? uiCopy.jobs(lang, "banner", { n: inFlight }) : "";

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-2">
        <h1 className="text-3xl font-bold">{uiCopy.jobs(lang, "title")}</h1>
        <div className="flex items-center gap-3">
          {lastRefresh && (
            <span className="text-xs text-gray-500 font-mono">
              {uiCopy.jobs(lang, "refresh", { t: lastRefresh })}
            </span>
          )}
          <Link
            href="/create"
            className="bg-teal-600 hover:bg-teal-500 rounded-lg px-4 py-2 font-medium"
          >
            {uiCopy.jobs(lang, "create")}
          </Link>
        </div>
      </div>
      <p className="text-sm text-gray-400 mb-1">{uiCopy.jobs(lang, "subtitle")}</p>
      <p className="text-xs text-gray-500 mb-6">{uiCopy.jobs(lang, "statusLegend")}</p>

      {banner && (
        <div className="mb-4 rounded-lg border border-amber-700/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">
          {banner}
        </div>
      )}

      {error && (
        <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-400">{uiCopy.jobs(lang, "loading")}</div>
      ) : jobs.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          {uiCopy.jobs(lang, "empty")}{" "}
          <Link href="/create" className="text-teal-400 hover:text-teal-300 ml-2">
            {uiCopy.jobs(lang, "emptyCta")}
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-gray-700">
                <th className="pb-3 font-medium">{uiCopy.jobs(lang, "colId")}</th>
                <th className="pb-3 font-medium">{uiCopy.jobs(lang, "colTopic")}</th>
                <th className="pb-3 font-medium">{uiCopy.jobs(lang, "colMode")}</th>
                <th className="pb-3 font-medium">{uiCopy.jobs(lang, "colLang")}</th>
                <th className="pb-3 font-medium">{uiCopy.jobs(lang, "colStatus")}</th>
                <th className="pb-3 font-medium">{uiCopy.jobs(lang, "colCreated")}</th>
                <th className="pb-3 font-medium">{uiCopy.jobs(lang, "colActions")}</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id} className="border-b border-gray-800">
                  <td className="py-3 font-mono text-sm">{job.id}</td>
                  <td className="py-3 max-w-xs truncate">{job.topic}</td>
                  <td className="py-3 capitalize">{job.mode}</td>
                  <td className="py-3">{job.language}</td>
                  <td className="py-3">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${jobStatusBadgeClass(job.status)}`}
                    >
                      {job.status}
                      {isJobInFlight(job.status) ? uiCopy.jobs(lang, "asyncMark") : ""}
                    </span>
                  </td>
                  <td className="py-3 text-sm text-gray-400">
                    {Number.isFinite(Date.parse(job.created_at))
                      ? new Date(job.created_at).toLocaleString(localeTag(lang))
                      : "—"}
                  </td>
                  <td className="py-3">
                    <Link
                      href={`/jobs/${job.id}`}
                      className="text-teal-400 hover:text-teal-300 text-sm font-medium"
                    >
                      {uiCopy.jobs(lang, "view")}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
