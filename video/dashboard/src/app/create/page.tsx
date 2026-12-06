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
  const [progressNote, setProgressNote] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = formData.topic.trim();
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
    setProgressNote(
      topic
        ? "Running free 12-agent pipeline (script → assets → render)…"
        : "No topic given — app auto-picks topic, then runs full free pipeline…"
    );

    try {
      // Hands-off path: free-produce → WorkflowEngine.executePipeline(freeOnlyLive)
      // Empty topic → backend scheduler.pickTopic(); agents write their own prompts.
      const res = await fetch("/api/pipeline/free-produce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic || undefined,
          language: formData.language,
          durationTarget: formData.durationTarget,
          styleHint: "faceless vertical bright",
        }),
      });
      const text = await res.text();
      let data: {
        jobId?: string;
        workflowId?: string;
        outputPath?: string;
        topic?: string;
        topicAutoPicked?: boolean;
        agents?: Array<{ agent: string; status: string; reason?: string }>;
        error?: string;
      };
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text || `HTTP ${res.status}`);
      }
      if (!res.ok) throw new Error(data.error || `Produce failed (${res.status})`);
      if (!data.jobId) throw new Error("API did not return jobId");

      setCreatedJobId(data.jobId);
      setProgressNote(
        data.topicAutoPicked
          ? `Auto topic: “${data.topic}” — video ready`
          : "Video ready"
      );
      router.push(`/jobs/${encodeURIComponent(data.jobId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setProgressNote("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-2">Create New Video</h1>
      <p className="text-sm text-gray-400 mb-2">
        App tự làm: chọn topic (nếu để trống) → 12 agents free_only → render MP4. Không cần viết
        prompt.
      </p>
      <p className="text-xs text-gray-500 mb-6">
        <code>POST /api/pipeline/free-produce</code> →{" "}
        <code>executePipeline(freeOnlyLive)</code> → job status
      </p>

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
        <div>
          <label className="block text-sm font-medium mb-2" htmlFor="topic">
            Topic <span className="text-gray-500 font-normal">(optional)</span>
          </label>
          <input
            id="topic"
            type="text"
            value={formData.topic}
            onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Leave empty — app picks topic automatically"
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
              <option value="faceless">Faceless (auto)</option>
              <option value="avatar" disabled>
                AI Avatar (not in free auto yet)
              </option>
              <option value="cinematic" disabled>
                Cinematic (not in free auto yet)
              </option>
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
        {progressNote && !error && (
          <div className="bg-blue-900/20 border border-blue-700 rounded-lg p-4 text-blue-200 text-sm">
            {progressNote}
          </div>
        )}
        {createdJobId && (
          <div className="bg-green-900/30 border border-green-600 rounded-lg p-4 text-green-300">
            Job:{" "}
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
          {loading ? "Producing automatically…" : "Produce video automatically"}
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
