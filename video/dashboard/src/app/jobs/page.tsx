"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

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
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchJobs = async (opts?: { quiet?: boolean }) => {
    try {
      const res = await fetch("/api/jobs", { cache: "no-store" });
      const text = await res.text();
      let data: Job[] | { error?: string };
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text || `HTTP ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(
          !Array.isArray(data) && data.error ? data.error : `Failed to fetch jobs (${res.status})`
        );
      }
      setJobs(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  };

  useEffect(() => {
    void fetchJobs();
    const t = setInterval(() => {
      void fetchJobs({ quiet: true });
    }, 5000);
    return () => clearInterval(t);
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed": return "bg-green-600";
      case "failed": return "bg-red-600";
      case "processing": case "researching": case "scripting": case "storyboarding": case "generating_assets": case "generating_video": case "generating_voice": case "editing": case "qa": case "metadata": case "publishing":
        return "bg-yellow-600";
      default: return "bg-gray-600";
    }
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Video Jobs</h1>
        <Link href="/create" className="bg-blue-600 hover:bg-blue-700 rounded-lg px-4 py-2 font-medium">
          Create New Job
        </Link>
      </div>

      {error && <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">{error}</div>}

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : jobs.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          No jobs yet. <Link href="/create" className="text-blue-400 hover:text-blue-300 ml-2">Create your first job</Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-gray-700">
                <th className="pb-3 font-medium">ID</th>
                <th className="pb-3 font-medium">Topic</th>
                <th className="pb-3 font-medium">Mode</th>
                <th className="pb-3 font-medium">Language</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Created</th>
                <th className="pb-3 font-medium">Actions</th>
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
                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(job.status)}`}>
                      {job.status}
                    </span>
                  </td>
                  <td className="py-3 text-sm text-gray-400">{new Date(job.created_at).toLocaleString()}</td>
                  <td className="py-3">
                    <Link href={`/jobs/${job.id}`} className="text-blue-400 hover:text-blue-300 text-sm font-medium">
                      View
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
