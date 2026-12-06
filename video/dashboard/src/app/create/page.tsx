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

const PROGRESS_STEPS = [
  "Manager + trends + research",
  "Script + storyboard (free LLM)",
  "Voice + images (free providers)",
  "FFmpeg render + QA",
  "Metadata — almost done",
];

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
  const [stepIndex, setStepIndex] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = formData.topic.trim();
    if (
      !Number.isInteger(formData.durationTarget) ||
      formData.durationTarget < 15 ||
      formData.durationTarget > 120
    ) {
      setError("Duration must be an integer between 15 and 120 seconds (free path)");
      return;
    }

    setLoading(true);
    setError("");
    setCreatedJobId("");
    setStepIndex(0);
    setProgressNote(
      topic
        ? "Running free 12-agent pipeline…"
        : "No topic — app auto-picks, then full free pipeline…"
    );

    const tick = window.setInterval(() => {
      setStepIndex((i) => Math.min(i + 1, PROGRESS_STEPS.length - 1));
    }, 8000);

    try {
      const res = await fetch("/api/pipeline/free-produce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic || undefined,
          language: formData.language,
          durationTarget: formData.durationTarget,
          styleHint: "faceless vertical bright",
          async: true,
        }),
      });
      const text = await res.text();
      let data: {
        jobId?: string;
        workflowId?: string;
        outputPath?: string;
        topic?: string;
        topicAutoPicked?: boolean;
        async?: boolean;
        status?: string;
        agents?: Array<{ agent: string; status: string; reason?: string }>;
        error?: string;
      };
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text || `HTTP ${res.status}`);
      }
      // 202 = async accepted; 201 = legacy sync complete
      if (!res.ok) throw new Error(data.error || `Produce failed (${res.status})`);
      if (!data.jobId) throw new Error("API did not return jobId");

      setCreatedJobId(data.jobId);
      setStepIndex(PROGRESS_STEPS.length - 1);
      if (data.async || res.status === 202) {
        setProgressNote(
          data.topicAutoPicked
            ? `Đã nhận job — topic tự chọn: “${data.topic}” · đang chạy nền (${data.status || "scripting"})`
            : `Đã nhận job — đang chạy nền (${data.status || "scripting"}). Theo dõi trang job.`
        );
        router.push(`/jobs/${encodeURIComponent(data.jobId)}?produced=1&async=1`);
      } else {
        const ran = (data.agents || []).filter((a) => a.status === "ran").length;
        const skipped = (data.agents || []).filter((a) => a.status === "skipped").length;
        setProgressNote(
          data.topicAutoPicked
            ? `Xong — topic tự chọn: “${data.topic}” · agents ran ${ran} / skip ${skipped}`
            : `Xong — agents ran ${ran} / skip ${skipped}`
        );
        router.push(`/jobs/${encodeURIComponent(data.jobId)}?produced=1`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      const looksNetwork =
        /failed to fetch|networkerror|fetch failed|aborted|timeout|econnreset|socket/i.test(msg);
      setError(
        looksNetwork
          ? `${msg} — nếu job đã tạo, kiểm tra /jobs (status scripting/generating_*).`
          : msg
      );
      setProgressNote("");
    } finally {
      window.clearInterval(tick);
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-2">Create New Video</h1>
      <p className="text-sm text-gray-400 mb-2">
        App tự làm: topic (nếu trống) → 12 agents free_only → MP4. Không cần viết prompt.
      </p>
      <p className="text-xs text-gray-500 mb-6">
        <code>POST /api/pipeline/free-produce</code> →{" "}
        <code>executePipeline(freeOnlyLive)</code>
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
              max={120}
              disabled={loading}
            />
          </div>
        </div>

        {loading && (
          <div className="bg-gray-800/80 border border-blue-800 rounded-lg p-4 space-y-3">
            <p className="text-blue-200 text-sm font-medium">{progressNote}</p>
            <ol className="space-y-2 text-sm">
              {PROGRESS_STEPS.map((label, i) => (
                <li
                  key={label}
                  className={
                    i < stepIndex
                      ? "text-green-400"
                      : i === stepIndex
                        ? "text-white"
                        : "text-gray-500"
                  }
                >
                  {i < stepIndex ? "✓" : i === stepIndex ? "→" : "·"} {label}
                </li>
              ))}
            </ol>
            <p className="text-xs text-gray-500">Thường 30–90 giây tùy FreeLLM / ảnh.</p>
          </div>
        )}

        {error && (
          <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300" role="alert">
            {error}
          </div>
        )}
        {progressNote && !error && !loading && (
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
        <Link href="/settings" className="text-blue-400 hover:text-blue-300">
          Daily auto (Settings)
        </Link>
      </div>
    </main>
  );
}
