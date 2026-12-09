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
} from "@/lib/createProduceUx";
import { ALGORITHM_TOPIC_SUGGESTIONS } from "@/lib/navGroups";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";
import { LangSwitch } from "@/components/LangSwitch";

type CreateForm = {
  topic: string;
  language: string;
  /** Algorithm teaching pace — server also clamps ~20–25s. */
  durationTarget: 20 | 22 | 25;
};

const ALGO_DURATIONS = [20, 22, 25] as const;

const PROGRESS_KEYS = [
  "progress1",
  "progress2",
  "progress3",
  "progress4",
  "progress5",
] as const;

type ScriptPreview = {
  topic: string;
  redirectedFrom: string | null;
  usedTopics: string[];
  error?: string;
};

export default function CreatePage() {
  const router = useRouter();
  const [uiLang, setUiLang] = useUiLang();
  const [formData, setFormData] = useState<CreateForm>({
    topic: "",
    language: "vi",
    durationTarget: 22,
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

  // Keep produce content language aligned with UI preference by default.
  useEffect(() => {
    setFormData((f) => (f.language === uiLang ? f : { ...f, language: uiLang }));
  }, [uiLang]);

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
          if (data?.error && !data?.topic && !data?.usedTopics) {
            setPreviewError(data.error);
            setScriptPreview(null);
            return;
          }
          setScriptPreview(data);
          setPreviewError("");
        })
        .catch((err: unknown) => {
          if (ac.signal.aborted) return;
          setPreviewError(err instanceof Error ? err.message : "Không lấy được preview chủ đề");
        });
    }, 250);
    return () => {
      ac.abort();
      window.clearTimeout(timer);
    };
  }, [pick, formData.topic, formData.language]);

  const selectedNiche = brand?.niches.find((n) => n.id === pick?.nicheId);
  const preview = brandPreview(brand);

  const applySampleTopic = (topic: string) => {
    setFormData((f) => ({ ...f, topic }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = formData.topic.trim();
    if (!ALGO_DURATIONS.includes(formData.durationTarget)) {
      setError("Duration thuật toán: chọn 20 / 22 / 25 giây");
      return;
    }

    setLoading(true);
    setError("");
    setCreatedJobId("");
    setStepIndex(0);
    setElapsedSec(0);
    setProgressNote(
      topic
        ? uiCopy.create(uiLang, "startWithTopic")
        : uiCopy.create(uiLang, "startNoTopic")
    );

    const startedAt = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSec(elapsed);
      setStepIndex((i) => Math.min(i + 1, PROGRESS_KEYS.length - 1));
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
          mode: "cinematic",
          enableCinematic: true,
          cinematicPreset: "CINEMATIC",
          brandId: pick?.brandId,
          nicheId: pick?.nicheId || undefined,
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
      if (!ok) throw new Error(data.error || `Produce failed (${status})`);
      if (!data.jobId) throw new Error("API did not return jobId");

      setCreatedJobId(data.jobId);
      setStepIndex(PROGRESS_KEYS.length - 1);
      if (data.async || status === 202) {
        setProgressNote(
          data.topicAutoPicked
            ? uiCopy.create(uiLang, "jobAcceptedAuto", {
                topic: data.topic || "",
                status: data.status || "scripting",
              })
            : uiCopy.create(uiLang, "jobAccepted", {
                status: data.status || "scripting",
              })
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
      <div className="flex flex-wrap items-start justify-between gap-4 mb-2">
        <h1 className="text-3xl font-bold">{uiCopy.create(uiLang, "title")}</h1>
        <LangSwitch lang={uiLang} onChange={setUiLang} />
      </div>
      <p className="text-sm text-gray-400 mb-2">
        {uiCopy.create(uiLang, "blurbLead")}{" "}
        <strong className="text-teal-300/90 font-medium">
          {uiCopy.create(uiLang, "blurbStrong")}
        </strong>
        {uiCopy.create(uiLang, "blurbTail")}
      </p>
      <p className="text-xs text-gray-500 mb-6">
        {uiCopy.create(uiLang, "metaLine")}{" "}
        <Link href="/knowledge" className="text-teal-400/90 hover:underline">
          {uiCopy.create(uiLang, "metaSim")}
        </Link>
        <span className="text-gray-600"> · {uiCopy.create(uiLang, "metaDomains")}</span>
      </p>

      <div className="max-w-2xl mb-6">
        <p className="text-sm font-medium mb-2">{uiCopy.create(uiLang, "topics")}</p>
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
            <h2 className="text-lg font-semibold">{uiCopy.create(uiLang, "brandNiche")}</h2>
            {brand ? (
              <p className="text-sm text-gray-400 mt-1">
                {brand.displayName} — {brand.tagline}
              </p>
            ) : (
              <p className="text-sm text-gray-500 mt-1">{uiCopy.create(uiLang, "brandLoading")}</p>
            )}
            {brandError && <p className="text-sm text-red-300 mt-2">{brandError}</p>}
          </div>

          {brand && pick && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2" htmlFor="brand">
                  {uiCopy.create(uiLang, "brand")}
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
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500"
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
                  <p className="mt-2 text-xs text-gray-500">{preview.visual}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-2" htmlFor="niche">
                  {uiCopy.create(uiLang, "niche")}
                </label>
                <select
                  id="niche"
                  value={pick.nicheId}
                  onChange={(e) => setPick({ ...pick, nicheId: e.target.value })}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500"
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

              {selectedNiche && selectedNiche.sampleTopics.length > 0 && (
                <div className="md:col-span-2">
                  <p className="text-sm font-medium mb-2">{uiCopy.create(uiLang, "nicheSamples")}</p>
                  <ul className="flex flex-wrap gap-2">
                    {selectedNiche.sampleTopics.map((t) => (
                      <li key={t}>
                        <button
                          type="button"
                          onClick={() => applySampleTopic(t)}
                          disabled={loading}
                          className={`text-left text-xs bg-gray-900 border hover:border-teal-500 rounded-lg px-3 py-2 max-w-full ${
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
            {uiCopy.create(uiLang, "topic")}{" "}
            <span className="text-gray-500 font-normal">{uiCopy.create(uiLang, "topicOptional")}</span>
          </label>
          <input
            id="topic"
            type="text"
            value={formData.topic}
            onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="Trống = chủ đề chưa dùng trong niche"
            maxLength={500}
            disabled={loading}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-2" htmlFor="language">
              {uiCopy.create(uiLang, "contentLang")}
            </label>
            <select
              id="language"
              value={formData.language}
              onChange={(e) => setFormData({ ...formData, language: e.target.value })}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500"
              disabled={loading}
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">{uiCopy.create(uiLang, "contentLangHelp")}</p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2" htmlFor="duration">
              {uiCopy.create(uiLang, "duration")}
            </label>
            <select
              id="duration"
              value={formData.durationTarget}
              onChange={(e) => {
                const n = Number(e.target.value);
                const next = (ALGO_DURATIONS as readonly number[]).includes(n)
                  ? (n as 20 | 22 | 25)
                  : 22;
                setFormData({ ...formData, durationTarget: next });
              }}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500"
              disabled={loading}
            >
              <option value={20}>{uiCopy.create(uiLang, "dur20")}</option>
              <option value={22}>{uiCopy.create(uiLang, "dur22")}</option>
              <option value={25}>{uiCopy.create(uiLang, "dur25")}</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">{uiCopy.create(uiLang, "durationHelp")}</p>
          </div>
        </div>

        {scriptPreview?.redirectedFrom ? (
          <p className="text-xs text-amber-200">
            {uiCopy.create(uiLang, "redirectedTopic", {
              from: scriptPreview.redirectedFrom,
            })}
          </p>
        ) : null}
        {previewError ? <p className="text-sm text-amber-200">{previewError}</p> : null}

        {loading && (
          <div className="bg-gray-800/80 border border-teal-800 rounded-lg p-4 space-y-3">
            <p className="text-teal-200 text-sm font-medium">{progressNote}</p>
            <ol className="space-y-2 text-sm">
              {PROGRESS_KEYS.map((key, i) => {
                const label = uiCopy.create(uiLang, key);
                return (
                  <li
                    key={key}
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
                );
              })}
            </ol>
            <p className="text-xs text-gray-500">
              {uiCopy.create(uiLang, "progressFoot", {
                sec: Math.round(FREE_PRODUCE_ACCEPT_TIMEOUT_MS / 1000),
                elapsed: elapsedSec,
              })}
            </p>
          </div>
        )}

        {error && (
          <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300" role="alert">
            {error}
          </div>
        )}
        {progressNote && !error && !loading && (
          <div className="bg-teal-900/20 border border-teal-700 rounded-lg p-4 text-teal-200 text-sm">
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
          className="w-full bg-teal-600 hover:bg-teal-500 disabled:opacity-50 rounded-lg py-3 font-medium text-lg"
        >
          {loading ? uiCopy.create(uiLang, "submitBusy") : uiCopy.create(uiLang, "submitIdle")}
        </button>
      </form>

      <div className="mt-8 flex gap-4 text-sm">
        <Link href="/dashboard" className="text-teal-400 hover:text-teal-300">
          {uiCopy.create(uiLang, "linkDash")}
        </Link>
        <Link href="/jobs" className="text-teal-400 hover:text-teal-300">
          {uiCopy.create(uiLang, "linkJobs")}
        </Link>
        <Link href="/settings" className="text-teal-400 hover:text-teal-300">
          {uiCopy.create(uiLang, "linkSettings")}
        </Link>
      </div>
    </main>
  );
}
