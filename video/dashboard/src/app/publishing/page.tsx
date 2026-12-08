"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface SocialAccount {
  id: string;
  user_id: string;
  platform: string;
  account_id: string;
  account_name: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface PublishingJob {
  id: string;
  video_job_id: string;
  platform: string;
  status: string;
  progress: number;
  error: string | null;
  output_url: string | null;
  created_at: string;
  updated_at?: string;
}

export default function PublishingPage() {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [jobs, setJobs] = useState<PublishingJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    try {
      const [accountsRes, jobsRes] = await Promise.all([
        fetch("/api/social-accounts", { cache: "no-store" }),
        fetch("/api/publishing-jobs", { cache: "no-store" }),
      ]);
      const accountsParsed = await parseFetchJson<SocialAccount[] | { error?: string }>(accountsRes);
      const jobsParsed = await parseFetchJson<PublishingJob[] | { error?: string }>(jobsRes);
      if (!accountsParsed.ok) {
        throw new Error(
          !Array.isArray(accountsParsed.data) && accountsParsed.data.error
            ? accountsParsed.data.error
            : `Failed to fetch accounts (${accountsParsed.status})`
        );
      }
      if (!jobsParsed.ok) {
        throw new Error(
          !Array.isArray(jobsParsed.data) && jobsParsed.data.error
            ? jobsParsed.data.error
            : `Failed to fetch publishing jobs (${jobsParsed.status})`
        );
      }
      setAccounts(Array.isArray(accountsParsed.data) ? accountsParsed.data : []);
      setJobs(Array.isArray(jobsParsed.data) ? jobsParsed.data : []);
      setError("");
    } catch (e) {
      setAccounts([]);
      setJobs([]);
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "connected": return "bg-green-600";
      case "published": return "bg-green-600";
      case "failed": return "bg-red-600";
      case "disconnected": return "bg-gray-600";
      case "processing": return "bg-yellow-600";
      case "pending": return "bg-blue-600";
      default: return "bg-gray-600";
    }
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-3xl font-bold">Publishing Center</h1>
          <p className="text-sm text-gray-400 mt-1">
            Free path never posts TikTok — use Settings dry-run to smoke OAuth without publish.
          </p>
        </div>
        <Link
          href="/settings"
          className="rounded-lg bg-slate-600 hover:bg-slate-500 px-4 py-2 text-sm font-medium"
        >
          Settings → Publisher dry-run
        </Link>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Social Accounts */}
        <section className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-xl font-bold mb-4">Social Accounts</h2>
          {accounts.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              No accounts connected.
            </div>
          ) : (
            <div className="space-y-3">
              {accounts.map((acc) => (
                <div key={acc.id} className="flex items-center justify-between p-4 bg-gray-700 rounded-lg">
                  <div className="flex items-center gap-4">
                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium capitalize ${
                      acc.status === "connected" ? "bg-green-600" : "bg-gray-600"
                    }`}>
                      {acc.platform}
                    </span>
                    <div>
                      <div className="font-medium">{acc.account_name}</div>
                      <div className="text-sm text-gray-400">{acc.account_id}</div>
                    </div>
                  </div>
                  <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(acc.status)}`}>
                    {acc.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Publishing Jobs */}
        <section className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-xl font-bold mb-4">Publishing Jobs</h2>
          {loading ? (
            <div className="text-center py-8 text-gray-400">Loading...</div>
          ) : jobs.length === 0 ? (
            <div className="text-center py-8 text-gray-400">No publishing jobs yet.</div>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => (
                <div key={job.id} className="bg-gray-700 rounded-lg p-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3">
                      <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium capitalize ${getStatusColor(job.status)}`}>
                        {job.status}
                      </span>
                      <span className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-slate-600 capitalize">
                        {job.platform}
                      </span>
                    </div>
                    <div className="text-sm text-gray-400 font-mono">{job.id}</div>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-gray-400">
                    <span>Video Job: {job.video_job_id}</span>
                    <span>
                      Created:{" "}
                      {Number.isFinite(Date.parse(job.created_at))
                        ? new Date(job.created_at).toLocaleString()
                        : "—"}
                    </span>
                    <span>
                      Updated:{" "}
                      {job.updated_at && Number.isFinite(Date.parse(job.updated_at))
                        ? new Date(job.updated_at).toLocaleString()
                        : "—"}
                    </span>
                  </div>
                  {job.error && (
                    <div className="mt-2 p-2 bg-red-900/30 border border-red-600 rounded text-red-300 text-sm">
                      Error: {job.error}
                    </div>
                  )}
                  {job.output_url && (
                    <div className="mt-2">
                      <a href={job.output_url} target="_blank" className="text-blue-400 hover:text-blue-300 font-medium">
                        → View Published Post
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
