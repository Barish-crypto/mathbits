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
  CREATE_DURATION_DEFAULT_SEC,
  CREATE_DURATION_MAX_SEC,
  CREATE_DURATION_MIN_SEC,
  FREE_PRODUCE_ACCEPT_TIMEOUT_MS,
  clampCreateDurationSec,
  freeProduceNetworkError,
  freeProduceProgressHint,
  isProduceNetworkFailure,
} from "@/lib/createProduceUx";
import {
  CREATE_ENGINE_SPECS,
  buildM43JobPayload,
  buildM45JobPayload,
  buildM6BatchPayload,
  buildM6OsJobPayload,
  buildM6WorkflowPayload,
  engineLabel,
  getCreateEngineSpec,
  parseBatchTopics,
  recommendedDurationForEngine,
  type CreateEngineId,
} from "@/lib/createEngineCatalog";
import {
  GRADE_LEVELS,
  buildGradeStyleHint,
  findSubjectForTopic,
  findSubjectTopic,
  gradeLabel,
  groupTopicsByGradeBand,
  maturityLabel,
  subjectBlurb,
  subjectGroupsForGrade,
  subjectLabel,
  type GradeLevel,
  type SubjectId,
} from "@/lib/createSubjectCatalog";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";
import { LangSwitch } from "@/components/LangSwitch";
import {
  CreateM4M6Panel,
  type M4M6ExecutionResult,
  type M4M6OptionsState,
} from "@/components/CreateM4M6Panel";
import { CreateUnifiedStudio } from "@/components/CreateUnifiedStudio";
import { M810OneClickExperienceCreator } from "@/components/M810OneClickExperienceCreator";

type CreateForm = {
  topic: string;
  language: string;
  /** Free-produce window (manual entry; server clamps the same). */
  durationTarget: number;
  /** VN secondary audience (lớp 6–12). */
  gradeLevel: GradeLevel;
};

const DURATION_PRESETS = [20, 22, 25, 30, 45, 52, 60] as const;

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

const SYNC_M4_M6_TIMEOUT_MS = 300_000;

export default function CreatePage() {
  const router = useRouter();
  const [uiLang, setUiLang] = useUiLang();
  const [formData, setFormData] = useState<CreateForm>({
    topic: "",
    language: "vi",
    durationTarget: CREATE_DURATION_DEFAULT_SEC,
    gradeLevel: 10,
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
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | "all">("all");
  const [engine, setEngine] = useState<CreateEngineId>("free_produce");
  const [m4m6Options, setM4M6Options] = useState<M4M6OptionsState>({
    orientation: "vertical_9x16",
    m43AudioMode: "voice_and_music",
    m43ExecutionMode: "parallel_safe",
    m43Audience: "",
    m43RunMediaRender: true,
    m45Variants: ["scientific", "cinematic"],
    m45EnableRefinement: true,
    m45RunMediaRender: true,
    m45Async: true,
    m6Priority: "normal",
    m6RunMediaRender: false,
    m6EnableRefinement: true,
    m6WorkflowTemplateId: "",
    m67Complexity: "intermediate",
    m66BatchName: "",
    m66BatchTopicsText: "",
    m66SchedulingPolicy: "FAIR_SHARE",
    m66FailurePolicy: "CONTINUE_OTHER_JOBS",
    m66Concurrency: 2,
    m66RunMediaRender: false,
  });
  const [m4m6Result, setM4M6Result] = useState<M4M6ExecutionResult | null>(null);

  const evidenceMode = engine === "m43";
  const gradeGroups = subjectGroupsForGrade(formData.gradeLevel);
  const visibleGroups =
    subjectFilter === "all" ? gradeGroups : gradeGroups.filter((g) => g.id === subjectFilter);
  const filteredCatalogTopics = visibleGroups.flatMap((g) => g.topics.map((t) => t.topic));
  const effectiveTopic = (formData.topic.trim() || scriptPreview?.topic || "").trim();

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get("topic");
      if (q?.trim()) {
        const topic = q.trim();
        const hit = findSubjectTopic(topic);
        setFormData((f) => ({
          ...f,
          topic,
          gradeLevel: hit ? hit.gradeMin : f.gradeLevel,
        }));
      }
      const eng = params.get("engine") as CreateEngineId | null;
      if (eng && CREATE_ENGINE_SPECS.some((s) => s.id === eng)) {
        setEngine(eng);
      }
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

  const handleEngineChange = (next: CreateEngineId) => {
    setEngine(next);
    setError("");
    setM4M6Result(null);
    setFormData((f) => ({
      ...f,
      durationTarget: recommendedDurationForEngine(next, f.durationTarget),
    }));
  };

  const patchM4M6Options = (patch: Partial<M4M6OptionsState>) => {
    setM4M6Options((prev) => ({ ...prev, ...patch }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = formData.topic.trim();
    const durationTarget = clampCreateDurationSec(formData.durationTarget);
    if (durationTarget !== formData.durationTarget) {
      setFormData((f) => ({ ...f, durationTarget }));
    }

    setLoading(true);
    setError("");
    setCreatedJobId("");
    setM4M6Result(null);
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

    const isSyncHeavyEngine =
      engine === "m6_os" ||
      engine === "m6_workflow" ||
      (engine === "m45" && !m4m6Options.m45Async);
    const timeoutMs = isSyncHeavyEngine ? SYNC_M4_M6_TIMEOUT_MS : FREE_PRODUCE_ACCEPT_TIMEOUT_MS;
    const ac = new AbortController();
    const acceptTimer = window.setTimeout(() => ac.abort(), timeoutMs);

    try {
      // ── 1. M4.3 Evidence Mode ──
      if (evidenceMode) {
        const m43Topic = (topic || scriptPreview?.topic || "").trim();
        if (!m43Topic) {
          throw new Error(
            uiLang === "en"
              ? "Please enter a topic for Evidence Mode (M4.3)."
              : "Vui lòng nhập chủ đề khi bật Chế độ bằng chứng (M4.3)."
          );
        }
        const m43Payload = buildM43JobPayload({
          topic: m43Topic,
          language: formData.language,
          orientation: m4m6Options.orientation,
          durationTarget,
          audioMode: m4m6Options.m43AudioMode,
          executionMode: m4m6Options.m43ExecutionMode,
          targetAudience:
            m4m6Options.m43Audience.trim() || gradeLabel(formData.gradeLevel, uiLang),
          runMediaRender: m4m6Options.m43RunMediaRender,
        });
        const m43Res = await fetch("/api/m43/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ac.signal,
          body: JSON.stringify(m43Payload),
        });
        const m43Parsed = await parseFetchJson<{ jobId?: string; status?: string; error?: string }>(
          m43Res
        );
        if (!m43Parsed.ok) {
          throw new Error(m43Parsed.data?.error || `M4.3 failed (${m43Parsed.status})`);
        }
        if (!m43Parsed.data?.jobId) throw new Error("M4.3 API did not return jobId");
        setCreatedJobId(m43Parsed.data.jobId);
        setStepIndex(PROGRESS_KEYS.length - 1);
        router.push(`/m43?jobId=${encodeURIComponent(m43Parsed.data.jobId)}`);
        return;
      }

      // ── 2. M4.5 AI Director + M4.4 2D/3D Scientific Motion ──
      if (engine === "m45") {
        const m45Topic = (topic || scriptPreview?.topic || "").trim();
        if (!m45Topic) {
          throw new Error(
            uiLang === "en"
              ? "Please enter a topic for AI Director (M4.5)."
              : "Vui lòng nhập chủ đề cho AI Director (M4.5)."
          );
        }
        const payload = buildM45JobPayload({
          topic: m45Topic,
          language: formData.language,
          orientation: m4m6Options.orientation,
          durationTarget,
          variantTypes: m4m6Options.m45Variants,
          enableRefinement: m4m6Options.m45EnableRefinement,
          runMediaRender: m4m6Options.m45RunMediaRender,
          asyncRun: m4m6Options.m45Async,
        });
        const res = await fetch("/api/m45/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ac.signal,
          body: JSON.stringify(payload),
        });
        const parsed = await parseFetchJson<{
          accepted?: boolean;
          directorJobId?: string;
          status?: string;
          topic?: string;
          plannedVariants?: string[];
          selectedVariantId?: string | null;
          variants?: Array<{ variantType: string; status: string }>;
          error?: string;
        }>(res);
        if (!parsed.ok) {
          throw new Error(parsed.data?.error || parsed.error || `M4.5 failed (${parsed.status})`);
        }
        const jobId = parsed.data?.directorJobId || "async-director";
        const detailLines: string[] = [`Topic: ${parsed.data?.topic || m45Topic}`];
        if (parsed.data?.plannedVariants?.length) {
          detailLines.push(`Variants: ${parsed.data.plannedVariants.join(", ")}`);
        }
        if (parsed.data?.variants?.length) {
          detailLines.push(
            `Rendered variants: ${parsed.data.variants.map((v) => `${v.variantType} (${v.status})`).join(", ")}`
          );
        }
        setStepIndex(PROGRESS_KEYS.length - 1);
        setProgressNote(
          parsed.data?.accepted
            ? uiLang === "en"
              ? "M4.5 AI Director job accepted in background — open /m45 to inspect variants & refinement."
              : "Đã gửi job AI Director (M4.5) chạy nền — mở /m45 để xem các biến thể & tinh chỉnh."
            : `M4.5 AI Director finished (${parsed.data?.status || "DONE"}).`
        );
        setM4M6Result({
          engine: "m45",
          id: jobId,
          status: parsed.data?.status || (parsed.data?.accepted ? "ACCEPTED" : "DONE"),
          title: "M4.5 AI Director + M4.4 Motion",
          detailLines,
          consoleHref: "/m45",
          videoUrl:
            parsed.data?.directorJobId && m4m6Options.m45RunMediaRender && !parsed.data?.accepted
              ? `/api/m45/jobs/${encodeURIComponent(parsed.data.directorJobId)}/video`
              : null,
        });
        return;
      }

      // ── 3. M6.1 Universal Video OS (M6.1 + M6.4 + M6.5) ──
      if (engine === "m6_os") {
        const m6Topic = (topic || scriptPreview?.topic || "").trim();
        if (!m6Topic) {
          throw new Error(
            uiLang === "en"
              ? "Please enter a topic for Universal Video OS (M6.1)."
              : "Vui lòng nhập chủ đề cho Universal Video OS (M6.1)."
          );
        }
        const payload = buildM6OsJobPayload({
          topic: m6Topic,
          language: formData.language,
          orientation: m4m6Options.orientation,
          durationTarget,
          priority: m4m6Options.m6Priority,
          runMediaRender: m4m6Options.m6RunMediaRender,
          enableRefinement: m4m6Options.m6EnableRefinement,
        });
        const res = await fetch("/api/m6/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ac.signal,
          body: JSON.stringify(payload),
        });
        const parsed = await parseFetchJson<{
          job?: {
            jobId: string;
            status: string;
            topic: string;
            templateId?: string | null;
            independentQaVerdict?: string | null;
            artifactIds?: string[];
            finalVideo?: { width: number; height: number; durationSec: number } | null;
            error?: string | null;
          };
          error?: string;
        }>(res);
        if (!parsed.data?.job) {
          throw new Error(parsed.data?.error || parsed.error || `M6.1 job failed (${parsed.status})`);
        }
        const j = parsed.data.job;
        const lines = [
          `Topic: ${j.topic}`,
          `Template: ${j.templateId || "auto"} · QA: ${j.independentQaVerdict || "NOT_VERIFIED"} · M6.4 Artifacts: ${j.artifactIds?.length ?? 0}`,
        ];
        if (j.finalVideo) {
          lines.push(
            `Final MP4: ${j.finalVideo.width}×${j.finalVideo.height} (${j.finalVideo.durationSec}s)`
          );
        }
        if (j.error) lines.push(`Note: ${j.error}`);
        setStepIndex(PROGRESS_KEYS.length - 1);
        setProgressNote(`M6.1 Universal Video OS job ${j.jobId} → ${j.status}`);
        setM4M6Result({
          engine: "m6_os",
          id: j.jobId,
          status: j.status,
          title: "M6.1 Universal Video OS (M6.4 + M6.5)",
          detailLines: lines,
          consoleHref: "/m6",
          videoUrl: j.finalVideo ? `/api/m6/jobs/${encodeURIComponent(j.jobId)}/video` : null,
        });
        return;
      }

      // ── 4. M6.2 DAG Workflow + M6.7 68-Template Intelligence ──
      if (engine === "m6_workflow") {
        const wfTopic = (topic || scriptPreview?.topic || "").trim();
        if (!wfTopic) {
          throw new Error(
            uiLang === "en"
              ? "Please enter a topic for M6.2 DAG Workflow + M6.7 Templates."
              : "Vui lòng nhập chủ đề cho luồng DAG M6.2 + Template M6.7."
          );
        }
        const payload = buildM6WorkflowPayload({
          topic: wfTopic,
          language: formData.language,
          orientation: m4m6Options.orientation,
          durationTarget,
          priority: m4m6Options.m6Priority,
          templateId: m4m6Options.m6WorkflowTemplateId || undefined,
          runMediaRender: m4m6Options.m6RunMediaRender,
        });
        const res = await fetch("/api/m6/workflows/executions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ac.signal,
          body: JSON.stringify(payload),
        });
        const parsed = await parseFetchJson<{
          execution?: {
            execution_id: string;
            job_id: string;
            workflow_id: string;
            workflow_version: string;
            status: string;
            artifact_ids?: string[];
            topological_order?: string[];
          };
          error?: string;
        }>(res);
        if (!parsed.ok || !parsed.data?.execution) {
          throw new Error(
            parsed.data?.error || parsed.error || `M6.2 workflow failed (${parsed.status})`
          );
        }
        const ex = parsed.data.execution;
        setStepIndex(PROGRESS_KEYS.length - 1);
        setProgressNote(`M6.2 DAG Workflow ${ex.execution_id} (${ex.workflow_id}) → ${ex.status}`);
        setM4M6Result({
          engine: "m6_workflow",
          id: ex.execution_id,
          status: ex.status,
          title: `M6.2 DAG Workflow (${ex.workflow_id} v${ex.workflow_version})`,
          detailLines: [
            `Job ID: ${ex.job_id} · Topic: ${wfTopic}`,
            `Nodes (${ex.topological_order?.length ?? 0}): ${(ex.topological_order || []).join(" → ")}`,
            `M6.4 Artifacts: ${ex.artifact_ids?.length ?? 0}`,
          ],
          consoleHref: "/m6",
        });
        return;
      }

      // ── 5. M6.6 Multi-Job Autonomous Batch ──
      if (engine === "m6_batch") {
        let topics = parseBatchTopics(m4m6Options.m66BatchTopicsText);
        if (topics.length === 0 && effectiveTopic) {
          topics = [effectiveTopic];
        }
        if (topics.length === 0) {
          throw new Error(
            uiLang === "en"
              ? "Add at least one topic in the M6.6 Batch Topics box (or enter a topic above)."
              : "Hãy nhập ít nhất 1 chủ đề vào danh sách Batch M6.6 (hoặc nhập chủ đề phía trên)."
          );
        }
        const payload = buildM6BatchPayload({
          batchName: m4m6Options.m66BatchName,
          topics,
          language: formData.language,
          orientation: m4m6Options.orientation,
          priority: m4m6Options.m6Priority,
          schedulingPolicy: m4m6Options.m66SchedulingPolicy,
          failurePolicy: m4m6Options.m66FailurePolicy,
          concurrencyLimit: m4m6Options.m66Concurrency,
          runMediaRender: m4m6Options.m66RunMediaRender,
        });
        const res = await fetch("/api/m6/multijob/batches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ac.signal,
          body: JSON.stringify(payload),
        });
        const parsed = await parseFetchJson<{
          batch?: {
            batch_id: string;
            name: string;
            status: string;
            job_ids?: string[];
            scheduling_policy: string;
            concurrency_limit: number;
          };
          error?: string;
        }>(res);
        if (!parsed.ok || !parsed.data?.batch) {
          throw new Error(
            parsed.data?.error || parsed.error || `M6.6 batch failed (${parsed.status})`
          );
        }
        const b = parsed.data.batch;
        setStepIndex(PROGRESS_KEYS.length - 1);
        setProgressNote(`M6.6 Batch ${b.batch_id} queued (${b.job_ids?.length ?? topics.length} jobs)`);
        setM4M6Result({
          engine: "m6_batch",
          id: b.batch_id,
          status: b.status,
          title: `M6.6 Autonomous Batch — ${b.name}`,
          detailLines: [
            `Queued jobs: ${b.job_ids?.length ?? topics.length} · Policy: ${b.scheduling_policy} · Concurrency: ${b.concurrency_limit}`,
            `Topics: ${topics.join(" | ")}`,
          ],
          consoleHref: "/m6",
        });
        return;
      }

      // ── 6. Default: Fast Reel M4.1 / M4.2 (free-produce) ──
      const res = await fetch("/api/pipeline/free-produce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({
          topic: topic || scriptPreview?.topic || undefined,
          language: formData.language,
          durationTarget,
          gradeLevel: formData.gradeLevel,
          styleHint: buildGradeStyleHint(
            formData.gradeLevel,
            formData.language === "en" ? "en" : "vi"
          ),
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
      const acceptSec = Math.round(timeoutMs / 1000);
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

  const activeSpec = getCreateEngineSpec(engine);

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

      {/* Primary Unified M6.7.1 Create Experience (Single M4 × M6 Pipeline) */}
      <div className="max-w-6xl mb-8">
        <CreateUnifiedStudio
          uiLang={uiLang}
          externalTopic={formData.topic}
          externalLanguage={formData.language}
          externalAudience={gradeLabel(formData.gradeLevel, uiLang)}
          onSyncTopic={(nextTopic) => setFormData((f) => ({ ...f, topic: nextTopic }))}
        />
      </div>

      {/* M8.10 One-Click Universal Interactive Experience Creator */}
      <div className="max-w-6xl mb-8">
        <M810OneClickExperienceCreator />
      </div>

      <section className="max-w-4xl mb-8 space-y-4" aria-labelledby="create-subjects-heading">
        <div>
          <h2 id="create-subjects-heading" className="text-sm font-medium text-gray-200">
            {uiCopy.create(uiLang, "topics")}
          </h2>
          <p className="text-xs text-gray-500 mt-1">{uiCopy.create(uiLang, "subjectsHelp")}</p>
        </div>
        <div className="space-y-2">
          <p className="text-xs text-gray-400">{uiCopy.create(uiLang, "gradeLabel")}</p>
          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label={uiCopy.create(uiLang, "gradeLabel")}
          >
            {GRADE_LEVELS.map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={formData.gradeLevel === g}
                disabled={loading}
                onClick={() => {
                  setFormData((f) => {
                    const hit = findSubjectTopic(f.topic.trim());
                    const keep =
                      hit && g >= hit.gradeMin && g <= hit.gradeMax ? f.topic : "";
                    return { ...f, gradeLevel: g, topic: keep };
                  });
                  setSubjectFilter("all");
                }}
                className={`text-xs rounded-lg px-3 py-1.5 border ${
                  formData.gradeLevel === g
                    ? "border-amber-500/80 bg-amber-950/40 text-amber-100"
                    : "border-gray-700 text-gray-400 hover:border-gray-500"
                }`}
              >
                {gradeLabel(g, uiLang)}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-gray-500">{uiCopy.create(uiLang, "gradeHelp")}</p>
        </div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={uiCopy.create(uiLang, "subjects")}>
          <button
            type="button"
            role="tab"
            aria-selected={subjectFilter === "all"}
            onClick={() => setSubjectFilter("all")}
            disabled={loading}
            className={`text-xs rounded-lg px-3 py-1.5 border ${
              subjectFilter === "all"
                ? "border-teal-500 bg-teal-950/50 text-teal-100"
                : "border-gray-700 text-gray-400 hover:border-gray-500"
            }`}
          >
            {uiCopy.create(uiLang, "subjectAll")}
            <span className="text-gray-600 ml-1">
              ({gradeGroups.reduce((n, g) => n + g.topics.length, 0)})
            </span>
          </button>
          {gradeGroups.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={subjectFilter === g.id}
              onClick={() => setSubjectFilter(g.id)}
              disabled={loading}
              className={`text-xs rounded-lg px-3 py-1.5 border ${
                subjectFilter === g.id
                  ? "border-teal-500 bg-teal-950/50 text-teal-100"
                  : "border-gray-700 text-gray-400 hover:border-gray-500"
              }`}
            >
              {subjectLabel(g, uiLang)}
              <span className="text-gray-600 ml-1">({g.topics.length})</span>
            </button>
          ))}
        </div>
        <div className="space-y-5">
          {visibleGroups.length === 0 ? (
            <p className="text-xs text-gray-500">{uiCopy.create(uiLang, "gradeEmpty")}</p>
          ) : (
            visibleGroups.map((g) => (
              <div key={g.id} className="rounded-lg border border-gray-800 bg-gray-950/40 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <h3 className="text-sm font-semibold text-teal-200/90">{subjectLabel(g, uiLang)}</h3>
                  <p className="text-[11px] text-gray-500">{subjectBlurb(g, uiLang)}</p>
                </div>
                <div className="space-y-3">
                  {groupTopicsByGradeBand(g.topics, uiLang).map((band) => (
                    <div key={band.key}>
                      {g.id === "mathematics" || band.topics.length !== g.topics.length ? (
                        <p className="text-[11px] text-amber-200/80 mb-1.5">{band.label}</p>
                      ) : null}
                      <ul className="flex flex-wrap gap-2">
                        {band.topics.map((item) => {
                          const selected = formData.topic.trim() === item.topic;
                          return (
                            <li key={item.topic}>
                              <button
                                type="button"
                                onClick={() => applySampleTopic(item.topic)}
                                disabled={loading}
                                className={`text-left text-xs rounded-lg px-3 py-2 border max-w-full ${
                                  selected
                                    ? "border-teal-400 bg-teal-950/40 text-teal-50"
                                    : "border-teal-900/50 bg-gray-900 text-teal-100/90 hover:border-teal-500"
                                }`}
                              >
                                <span className="block">{item.topic}</span>
                                <span className="block mt-0.5 text-[10px] text-gray-500">
                                  {item.engine === "domain_viz"
                                    ? uiCopy.create(uiLang, "engineDomain")
                                    : uiCopy.create(uiLang, "engineAlgo")}
                                  {item.maturity !== "implemented"
                                    ? ` · ${maturityLabel(item.maturity, uiLang)}`
                                    : ""}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
        {formData.topic.trim() && findSubjectForTopic(formData.topic) && (
          <p className="text-xs text-gray-500">
            {gradeLabel(formData.gradeLevel, uiLang)} ·{" "}
            {subjectLabel(findSubjectForTopic(formData.topic)!, uiLang)} · {formData.topic}
          </p>
        )}
      </section>

      <details className="max-w-4xl rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <summary className="cursor-pointer text-sm font-medium text-gray-300">
          {uiLang === "en"
            ? "Optional: Legacy Fast-Reel (Cyber-Lab HUD) & Direct Subsystem Access"
            : "Tùy chọn: Fast-Reel nhanh (Cyber-Lab HUD) & Truy cập trực tiếp từng phân hệ cũ"}
        </summary>
        <form onSubmit={handleSubmit} className="mt-4 max-w-4xl space-y-6">
        <CreateM4M6Panel
          uiLang={uiLang}
          engine={engine}
          onEngineChange={handleEngineChange}
          options={m4m6Options}
          onOptionsChange={patchM4M6Options}
          effectiveTopic={effectiveTopic}
          language={formData.language}
          durationTarget={formData.durationTarget}
          filteredCatalogTopics={filteredCatalogTopics}
          loading={loading}
          lastResult={m4m6Result}
        />

        {engine === "free_produce" && (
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
        )}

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
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="duration"
                type="number"
                inputMode="numeric"
                min={CREATE_DURATION_MIN_SEC}
                max={CREATE_DURATION_MAX_SEC}
                step={1}
                value={formData.durationTarget}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (!Number.isFinite(n)) return;
                  // Allow intermediate typing; clamp on blur / submit.
                  setFormData({ ...formData, durationTarget: Math.round(n) });
                }}
                onBlur={() =>
                  setFormData((f) => ({
                    ...f,
                    durationTarget: clampCreateDurationSec(f.durationTarget),
                  }))
                }
                className="w-28 bg-gray-800 border border-gray-700 rounded-lg px-3 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500"
                disabled={loading}
                aria-describedby="duration-help"
              />
              <span className="text-sm text-gray-400">{uiCopy.create(uiLang, "durationUnit")}</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={uiCopy.create(uiLang, "durationPresets")}>
                {DURATION_PRESETS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      setFormData((f) => ({ ...f, durationTarget: clampCreateDurationSec(sec) }))
                    }
                    className={`text-xs rounded-lg px-2.5 py-1.5 border ${
                      formData.durationTarget === sec
                        ? "border-teal-500 bg-teal-950/50 text-teal-100"
                        : "border-gray-700 text-gray-400 hover:border-gray-500"
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
            <p id="duration-help" className="text-xs text-gray-500 mt-1">
              {uiCopy.create(uiLang, "durationHelp")}
            </p>
          </div>
        </div>

        {scriptPreview?.redirectedFrom && engine === "free_produce" && !formData.topic.trim() ? (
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
          disabled={loading || (engine === "free_produce" && !pick)}
          className={`w-full disabled:opacity-50 rounded-lg py-3 font-medium text-lg ${
            activeSpec.family === "M6"
              ? "bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-semibold"
              : "bg-teal-600 hover:bg-teal-500 text-white"
          }`}
        >
          {loading
            ? uiCopy.create(uiLang, "submitBusy")
            : engine === "free_produce"
              ? uiCopy.create(uiLang, "submitIdle")
              : `${uiLang === "en" ? "Produce" : "Sản xuất"} — ${engineLabel(activeSpec, uiLang)} (${activeSpec.badge})`}
        </button>
        </form>
      </details>

      <div className="mt-8 flex flex-wrap gap-4 text-sm">
        <Link href="/dashboard" className="text-teal-400 hover:text-teal-300">
          {uiCopy.create(uiLang, "linkDash")}
        </Link>
        <Link href="/jobs" className="text-teal-400 hover:text-teal-300">
          {uiCopy.create(uiLang, "linkJobs")}
        </Link>
        <Link href="/m43" className="text-sky-400 hover:text-sky-300">
          {uiCopy.create(uiLang, "linkM43")}
        </Link>
        <Link href="/m45" className="text-purple-300 hover:text-purple-200">
          M4.5 AI Director
        </Link>
        <Link href="/m6" className="text-cyan-300 hover:text-cyan-200">
          M6 Video OS
        </Link>
        <Link href="/settings" className="text-teal-400 hover:text-teal-300">
          {uiCopy.create(uiLang, "linkSettings")}
        </Link>
      </div>
    </main>
  );
}
