"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type CreateForm = {
  topic: string;
  mode: string;
  language: string;
  durationTarget: number;
};

export default function CreatePage() {
  const router = useRouter();
  const [formData, setFormData] = useState<CreateForm>({
    topic: "",
    mode: "faceless",
    language: "vi",
    durationTarget: 30,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [createdJobId, setCreatedJobId] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = formData.topic.trim();
    if (!topic) {
      setError("Topic is required");
      return;
    }
    if (
      !Number.isInteger(formData.durationTarget) ||
      formData.durationTarget < 15 ||
      formData.durationTarget > 300
    ) {
      setError("Duration must be an integer between 15 and 300 seconds");
      return;
    }

    setLoading(true);
    setError("");
    setCreatedJobId("");

    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          mode: formData.mode,
          language: formData.language,
          durationTarget: formData.durationTarget,
        }),
      });
      const text = await res.text();
      let data: {
        jobId?: string;
        status?: string;
        error?: string;
        durationTarget?: number | null;
      };
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text || `HTTP ${res.status}`);
      }
      if (!res.ok) throw new Error(data.error || `Failed to create job (${res.status})`);
      if (!data.jobId) throw new Error("API did not return jobId");

      setCreatedJobId(data.jobId);
      // Navigate to status page so form → API → status is one continuous flow
      router.push(`/jobs/${encodeURIComponent(data.jobId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-2">Create New Video</h1>
      <p className="text-sm text-gray-400 mb-6">
        Form → <code>POST /api/jobs</code> → job status page
      </p>

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
        <div>
          <label className="block text-sm font-medium mb-2" htmlFor="topic">
            Topic
          </label>
          <input
            id="topic"
            type="text"
            value={formData.topic}
            onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Enter video topic..."
            required
            maxLength={500}
            disabled={loading}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium mb-2" htmlFor="mode">
              Mode
            </label>
            <select
              id="mode"
              value={formData.mode}
              onChange={(e) => setFormData({ ...formData, mode: e.target.value })}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={loading}
            >
              <option value="faceless">Faceless</option>
              <option value="avatar">AI Avatar</option>
              <option value="cinematic">Cinematic</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2" htmlFor="language">
              Language
            </label>
            <select
              id="language"
              value={formData.language}
              onChange={(e) => setFormData({ ...formData, language: e.target.value })}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={loading}
            >
              <option value="vi">Vietnamese</option>
              <option value="en">English</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2" htmlFor="duration">
              Duration (seconds)
            </label>
            <input
              id="duration"
              type="number"
              value={formData.durationTarget}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                setFormData({
                  ...formData,
                  durationTarget: Number.isFinite(n) ? n : 0,
                });
              }}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
              min={15}
              max={300}
              disabled={loading}
            />
          </div>
        </div>

        {error && (
          <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300" role="alert">
            {error}
          </div>
        )}
        {createdJobId && (
          <div className="bg-green-900/30 border border-green-600 rounded-lg p-4 text-green-300">
            Job created:{" "}
            <Link href={`/jobs/${encodeURIComponent(createdJobId)}`} className="underline">
              {createdJobId}
            </Link>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg py-3 font-medium text-lg"
        >
          {loading ? "Creating…" : "Create Video Job"}
        </button>
      </form>

      <div className="mt-8 flex gap-4 text-sm">
        <Link href="/" className="text-blue-400 hover:text-blue-300">
          ← Back to Dashboard
        </Link>
        <Link href="/jobs" className="text-blue-400 hover:text-blue-300">
          View jobs
        </Link>
      </div>
    </main>
  );
}
