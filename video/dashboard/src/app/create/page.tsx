"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type BrandPick,
  type BrandSummary,
  type ChannelBrand,
  defaultPickFromBrand,
  fetchBrand,
  fetchBrandPreference,
  fetchBrandSummaries,
} from "@/lib/brands";
import { brandPreview } from "@/lib/brandPreview";
import {
  FREE_PRODUCE_ACCEPT_TIMEOUT_MS,
  freeProduceNetworkError,
  freeProduceProgressHint,
  isProduceNetworkFailure,
  parseDurationTargetInput,
} from "@/lib/createProduceUx";
import { ALGORITHM_TOPIC_SUGGESTIONS } from "@/lib/navGroups";
import { parseFetchJson } from "@/lib/parseFetchJson";

type CreateForm = {
  topic: string;
  mode: string;
  language: string;
  durationTarget: number;
};

const PROGRESS_STEPS = [
  "Gửi job cho server",
  "Chọn chủ đề chưa dùng và viết lời thoại",
  "Giọng + visualize thuật toán (array bars)",
  "FFmpeg cinematic render + QA",
  "Xong phần nhận job — theo dõi trang job",
];

type ScriptPreview = {
  topic: string;
  redirectedFrom: string | null;
  hook: string;
  script: string;
  wordCount: number;
  source: string;
  usedTopics: string[];
};

export default function CreatePage() {
  const router = useRouter();
  const [formData, setFormData] = useState<CreateForm>({
    topic: "",
    mode: "cinematic",
    language: "vi",
    durationTarget: 15,
  });
  const [brand, setBrand] = useState<ChannelBrand | null>(null);
  const [brandList, setBrandList] = useState<BrandSummary[]>([]);
  const [pick, setPick] = useState<BrandPick | null>(null);
  const [brandError, setBrandError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [createdJobId, setCreatedJobId] = useState("");
  const [progressNote, setProgressNote] = useState("");
  const [stepIndex, setStepIndex] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [scriptPreview, setScriptPreview] = useState<ScriptPreview | null>(null);
  const [previewError, setPreviewError] = useState("");

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("topic");
      if (q?.trim()) setFormData((f) => ({ ...f, topic: q.trim() }));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const summaries = await fetchBrandSummaries().catch(() => [] as BrandSummary[]);
        if (!cancelled) setBrandList(summaries);
        const prefWrap = await fetchBrandPreference().catch(() => null);
        let preferredId = prefWrap?.preference.brandId || prefWrap?.brand?.id || summaries[0]?.id;
        if (!preferredId) {
          if (!cancelled) setBrandError("Chưa có brand pack trên server (GET /api/brands)");
          return;
        }
        const pack =
          prefWrap?.brand?.id === preferredId ? prefWrap.brand : await fetchBrand(preferredId);
        if (cancelled) return;
        setBrand(pack);
        setPick(defaultPickFromBrand(pack, prefWrap?.preference || null));
        setBrandError("");
      } catch (e) {
        if (!cancelled) {
          setBrand(null);
          setPick(null);
          setBrandList([]);
          setBrandError(
            e instanceof Error
              ? `${e.message} — restart BE trên nhánh brand-dashboard rồi F5.`
              : String(e)
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!pick) return;
    const ac = new AbortController();
    const params = new URLSearchParams({
      language: formData.language,
      brandId: pick.brandId,
      nicheId: pick.nicheId || "",
      hookStyle: pick.hookStyle || "",
      scriptTemplateId: pick.scriptTemplateId || "",
    });
    if (formData.topic.trim()) params.set("topic", formData.topic.trim());
    const timer = window.setTimeout(() => {
      fetch(`/api/pipeline/create-preview?${params.toString()}`, {
        cache: "no-store",
        signal: ac.signal,
      })
        .then((res) => res.json())
        .then((data: ScriptPreview & { error?: string }) => {
          if (ac.signal.aborted) return;
          if (!data?.script && data?.error) {
            setPreviewError(data.error);
            setScriptPreview(null);
            return;
          }
          setScriptPreview(data);
          setPreviewError("");
        })
        .catch((err: unknown) => {
          if (ac.signal.aborted) return;
          setPreviewError(err instanceof Error ? err.message : "Không lấy được lời thoại");
        });
    }, 250);
    return () => {
      ac.abort();
      window.clearTimeout(timer);
    };
  }, [
    pick,
    formData.topic,
    formData.language,
  ]);

  const selectedNiche = brand?.niches.find((n) => n.id === pick?.nicheId);
  const selectedHook = brand?.hooks.find((h) => h.style === pick?.hookStyle);
  const selectedTemplate = brand?.scriptTemplates.find((t) => t.id === pick?.scriptTemplateId);
  const preview = brandPreview(brand);

  const applySampleTopic = (topic: string) => {
    setFormData((f) => ({ ...f, topic }));
  };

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
    setElapsedSec(0);
    setProgressNote(
      topic
        ? "Gửi job async (stock/Pollinations + render nền 3–5 phút)…"
        : "No topic — auto-pick brand niche rồi job async (render nền 3–5 phút)…"
    );

    const startedAt = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSec(elapsed);
      setStepIndex((i) => Math.min(i + 1, PROGRESS_STEPS.length - 1));
      setProgressNote(freeProduceProgressHint(elapsed));
    }, 2000);

    const ac = new AbortController();
    const acceptTimer = window.setTimeout(() => ac.abort(), FREE_PRODUCE_ACCEPT_TIMEOUT_MS);

    try {
      const res = await fetch("/api/pipeline/free-produce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({
          topic: topic || scriptPreview?.topic || undefined,
          language: formData.language,
          durationTarget: formData.durationTarget,
          mode: formData.mode || "cinematic",
          enableCinematic: formData.mode !== "faceless",
          cinematicPreset: formData.mode === "faceless" ? undefined : "CINEMATIC",
          brandId: pick?.brandId,
          nicheId: pick?.nicheId || undefined,
          hookStyle: pick?.hookStyle || undefined,
          scriptTemplateId: pick?.scriptTemplateId || undefined,
          async: true,
        }),
      });
      const { ok, status, data } = await parseFetchJson<{
        jobId?: string;
        workflowId?: string;
        outputPath?: string;
        topic?: string;
        topicAutoPicked?: boolean;
        async?: boolean;
        status?: string;
        agents?: Array<{ agent: string; status: string; reason?: string }>;
        error?: string;
      }>(res);
      // 202 = async accepted; 201 = legacy sync complete
      if (!ok) throw new Error(data.error || `Produce failed (${status})`);
      if (!data.jobId) throw new Error("API did not return jobId");

      setCreatedJobId(data.jobId);
      setStepIndex(PROGRESS_STEPS.length - 1);
      if (data.async || status === 202) {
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
      const acceptSec = Math.round(FREE_PRODUCE_ACCEPT_TIMEOUT_MS / 1000);
      const raw =
        err instanceof Error
          ? err.name === "AbortError"
            ? `Accept timeout (${acceptSec}s) — BE chậm`
            : err.message
          : "Unknown error";
      const msg = String(raw);
      setError(
        isProduceNetworkFailure(msg) || /timeout/i.test(msg)
          ? freeProduceNetworkError(msg)
          : msg
      );
      setProgressNote("");
    } finally {
      window.clearTimeout(acceptTimer);
      window.clearInterval(tick);
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-2">Create — MathBits visualize</h1>
      <p className="text-sm text-gray-400 mb-2">
        Chủ đề phải là thuật toán. Mặc định <strong className="text-teal-300/90 font-medium">Cinematic</strong> +
        visualize array bars (Bubble Sort lấy state từ execution engine). Pipeline: script → visualize →
        render → QA → TikTok.
      </p>
      <p className="text-xs text-gray-500 mb-6">
        Brand MathBits · Duration gợi ý <strong className="text-gray-400 font-medium">15s</strong> cho một
        thuật toán · <code>POST /api/pipeline/free-produce</code>
      </p>

      <div className="max-w-2xl mb-6">
        <p className="text-sm font-medium mb-2">Gợi ý chủ đề thuật toán</p>
        <ul className="flex flex-wrap gap-2">
          {ALGORITHM_TOPIC_SUGGESTIONS.map((t) => (
            <li key={t}>
              <button
                type="button"
                onClick={() => applySampleTopic(t)}
                disabled={loading}
                className="text-left text-xs bg-gray-900 border border-teal-800/60 hover:border-teal-500 rounded-lg px-3 py-2 text-teal-100/90"
              >
                {t}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
        <section className="bg-gray-800/60 border border-gray-700 rounded-lg p-4 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Brand pack</h2>
            {brand ? (
              <p className="text-sm text-gray-400 mt-1">
                {brand.displayName} — {brand.tagline}
              </p>
            ) : (
              <p className="text-sm text-gray-500 mt-1">Đang tải brand…</p>
            )}
            {brandError && <p className="text-sm text-red-300 mt-2">{brandError}</p>}
          </div>

          {brand && pick && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-2" htmlFor="brand">
                  Brand
                </label>
                <select
                  id="brand"
                  value={pick.brandId}
                  onChange={async (e) => {
                    const id = e.target.value;
                    try {
                      const pack = await fetchBrand(id);
                      setBrand(pack);
                      setPick(defaultPickFromBrand(pack));
                      setBrandError("");
                    } catch (err) {
                      setBrandError(err instanceof Error ? err.message : String(err));
                    }
                  }}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={loading}
                >
                  {(brandList.length
                    ? brandList
                    : [{ id: brand.id, displayName: brand.displayName } as BrandSummary]
                  ).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.displayName}
                    </option>
                  ))}
                </select>
                {preview && (
                  <div className="mt-2 rounded-lg border border-gray-700 bg-gray-900/50 px-3 py-2 text-xs text-gray-300 space-y-1">
                    <div className="font-medium text-gray-200">{preview.title}</div>
                    <div className="text-gray-400">{preview.tagline}</div>
                    <div>
                      <span className="text-gray-500">visual: </span>
                      {preview.visual}
                    </div>
                    <div className="font-mono text-gray-500">
                      {preview.language} · {preview.counts}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-2" htmlFor="niche">
                  Niche
                </label>
                <select
                  id="niche"
                  value={pick.nicheId}
                  onChange={(e) => setPick({ ...pick, nicheId: e.target.value })}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={loading}
                >
                  {brand.niches.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.labelVi}
                    </option>
                  ))}
                </select>
                {selectedNiche && (
                  <p className="text-xs text-gray-500 mt-1">{selectedNiche.audience}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-2" htmlFor="hookStyle">
                  Hook style
                </label>
                <select
                  id="hookStyle"
                  value={pick.hookStyle}
                  onChange={(e) => setPick({ ...pick, hookStyle: e.target.value })}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={loading}
                >
                  {brand.hooks.map((h) => (
                    <option key={h.style} value={h.style}>
                      {h.style}
                    </option>
                  ))}
                </select>
                {selectedHook && (
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2">{selectedHook.example}</p>
                )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-2" htmlFor="template">
                  Script template
                </label>
                <select
                  id="template"
                  value={pick.scriptTemplateId}
                  onChange={(e) => setPick({ ...pick, scriptTemplateId: e.target.value })}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={loading}
                >
                  {brand.scriptTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nameVi} ({t.preferStyle})
                    </option>
                  ))}
                </select>
                {selectedTemplate && (
                  <p className="text-xs text-gray-500 mt-1">
                    Beats: {selectedTemplate.beats.join(" → ")}
                  </p>
                )}
              </div>

              {selectedNiche && selectedNiche.sampleTopics.length > 0 && (
                <div className="md:col-span-2">
                  <p className="text-sm font-medium mb-2">Sample topics (bấm để điền)</p>
                  <ul className="flex flex-wrap gap-2">
                    {selectedNiche.sampleTopics.map((t) => (
                      <li key={t}>
                        <button
                          type="button"
                          onClick={() => applySampleTopic(t)}
                          disabled={loading}
                          className={`text-left text-xs bg-gray-900 border hover:border-blue-500 rounded-lg px-3 py-2 max-w-full ${
                            scriptPreview?.usedTopics?.includes(t)
                              ? "border-amber-700 text-amber-100"
                              : "border-gray-600"
                          }`}
                        >
                          {t}
                          {scriptPreview?.usedTopics?.includes(t) ? " · đã có video" : ""}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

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
            placeholder="Trống = chủ đề chưa dùng trong niche này"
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
              <option value="cinematic">Cinematic (điện ảnh — mặc định)</option>
              <option value="faceless">Faceless (auto nhanh)</option>
              <option value="avatar" disabled>
                AI Avatar (not in free auto yet)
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
                setFormData({
                  ...formData,
                  durationTarget: parseDurationTargetInput(e.target.value, 15),
                });
              }}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
              min={15}
              max={120}
              disabled={loading}
            />
            <p className="text-xs text-gray-500 mt-1">15s = một ý thuật toán (hook → giải thích → ví dụ).</p>
          </div>
        </div>

        {scriptPreview?.script && (
          <section className="bg-gray-800/60 border border-gray-700 rounded-lg p-4 space-y-2">
            <h2 className="text-lg font-semibold">Lời sẽ đọc</h2>
            <p className="text-sm text-gray-300">
              Chủ đề: <span className="text-white">{scriptPreview.topic}</span>
              <span className="text-gray-500"> · {scriptPreview.wordCount} từ</span>
            </p>
            {scriptPreview.redirectedFrom && (
              <p className="text-xs text-amber-200">
                “{scriptPreview.redirectedFrom}” đã có video, nên job này dùng chủ đề khác.
              </p>
            )}
            <p className="text-sm leading-relaxed text-gray-100 whitespace-pre-wrap">
              {scriptPreview.script}
            </p>
            <p className="text-xs text-gray-500">
              Đây là lời mẫu local (brand template). Pipeline có thể tinh chỉnh nhưng không lặp video cũ.
            </p>
          </section>
        )}
        {previewError && (
          <p className="text-sm text-amber-200">{previewError}</p>
        )}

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
            <p className="text-xs text-gray-500">
              Accept timeout {Math.round(FREE_PRODUCE_ACCEPT_TIMEOUT_MS / 1000)}s · pipeline nền
              thường 3–5 phút (visualize + Pollinations/SVG + render). Đã chờ {elapsedSec}s — nếu treo,
              mở /jobs.
            </p>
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
          disabled={loading || !pick}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg py-3 font-medium text-lg"
        >
          {loading ? "Producing automatically…" : "Produce video automatically"}
        </button>
      </form>

      <div className="mt-8 flex gap-4 text-sm">
        <Link href="/dashboard" className="text-blue-400 hover:text-blue-300">
          ← Back to Dashboard
        </Link>
        <Link href="/jobs" className="text-blue-400 hover:text-blue-300">
          View jobs
        </Link>
        <Link href="/settings" className="text-blue-400 hover:text-blue-300">
          Brand defaults (Settings)
        </Link>
      </div>
    </main>
  );
}
