"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type Pane =
  | "dashboard"
  | "workspace"
  | "campaigns"
  | "series"
  | "storyboard"
  | "virtual"
  | "library"
  | "review"
  | "control"
  | "distribution"
  | "business-intelligence"
  | "autopilot";

interface DashboardPayload {
  milestone?: string;
  engineVersion?: string;
  jobStats?: { totalVideos: number; inProgress: number; completed: number; failed: number };
  packageCounts?: Record<string, number>;
  studioReliability?: {
    productionsCompleted: number;
    productionsFailed: number;
    productionsPartial: number;
    honestyNote: string;
  };
  ops?: { globalPaused: boolean; emergencyStopped: boolean };
  hardware?: {
    probed: boolean;
    cpuLogical?: number;
    totalMemGiB?: number;
    gpuName?: string | null;
    gpuVramMiB?: number | null;
    note: string;
  };
  virtualStudio?: { available: boolean; honestyNote: string; gpuOffline: string };
  freeProduceEntry?: string;
  agentCount?: number;
  recentProjects?: Array<{ id: string; title: string; kind: string; status: string; updatedAt: string }>;
  fabricatedMetrics?: boolean;
  error?: string;
}

interface ProjectSummary {
  id: string;
  title: string;
  kind: string;
  status: string;
  updatedAt: string;
}

interface CampaignSummary {
  id: string;
  title: string;
  niche: string;
  updatedAt: string;
}

interface SeriesSummary {
  id: string;
  title: string;
  seedTopic: string;
  updatedAt: string;
  episodeCount: number;
}

interface StoryboardPayload {
  creativePackageId: string;
  topic: string;
  frames: Array<{
    sceneNumber: number;
    role: string;
    text: string;
    description: string;
    durationSec: number;
    transition: string;
  }>;
  cinematographyExecutableOnVp: boolean;
  unsupportedCamera: string[];
  virtualStudioDeepLink: string;
}

interface LibraryPayload {
  characters: Array<{
    characterId: string;
    name: string;
    description: string;
    locked: boolean;
    continuityPackageId: string;
    packageTopic: string;
  }>;
  locations: Array<{
    locationId: string;
    name: string;
    continuityPackageId: string;
    packageTopic: string;
    worldId: string;
  }>;
  packagesIndexed: number;
}

interface ReviewPayload {
  jobId?: string;
  topic?: string;
  jobStatus?: string;
  videoUrl: string | null;
  videoExists: boolean;
  videoPath?: string | null;
  productionQa: { reportId: string; overallStatus: string; createdAt: string } | null;
  cinematic: { packageId: string; method?: string; preset?: string } | null;
  honestyNote: string;
}

interface ControlPayload {
  ops?: { globalPaused?: boolean; emergencyStopped?: boolean; [k: string]: unknown };
  studio?: {
    modes: string[];
    recentProductions: Array<{ id: string; topic: string; mode: string; status: string }>;
    reliability: { productionsCompleted: number; productionsFailed: number; productionsPartial: number; honestyNote: string };
  };
  perf?: { cpuLogical?: number; totalMemGiB?: number; gpuName?: string | null; note?: string } | null;
  virtualStudio?: { honesty?: { gpuOffline?: string; offlineRenderer?: string }; deepLink?: string } | null;
}

const PANES: Array<{ id: Pane; label: string }> = [
  { id: "dashboard", label: "Dashboard" },
  { id: "workspace", label: "Workspace" },
  { id: "campaigns", label: "Campaigns" },
  { id: "series", label: "Series" },
  { id: "storyboard", label: "Storyboard" },
  { id: "virtual", label: "Virtual Studio" },
  { id: "library", label: "Library" },
  { id: "review", label: "Review" },
  { id: "control", label: "Control" },
  { id: "distribution", label: "Distribution" },
  { id: "business-intelligence", label: "Business Intelligence" },
  { id: "autopilot", label: "Autopilot" },
];

export default function CreatorStudioPage() {
  const [pane, setPane] = useState<Pane>("dashboard");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProject, setSelectedProject] = useState<Record<string, unknown> | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [seriesList, setSeriesList] = useState<SeriesSummary[]>([]);
  const [storyboard, setStoryboard] = useState<StoryboardPayload | null>(null);
  const [library, setLibrary] = useState<LibraryPayload | null>(null);
  const [review, setReview] = useState<ReviewPayload | null>(null);
  const [control, setControl] = useState<ControlPayload | null>(null);
  const [distribution, setDistribution] = useState<{
    platforms?: Array<{ platform: string; connection: string; analytics?: string }>;
    packages?: Array<{ id: string; topic: string; variantCount: number }>;
    publishingDisabledByDefault?: boolean;
    distributionPath?: string;
  } | null>(null);
  const [autopilot, setAutopilot] = useState<{
    policy?: { mode?: string; dailyTarget?: number; dailyTargetIsClaim?: boolean };
    loopActive?: boolean;
    publishingDisabled?: boolean;
    financialOpsDisabled?: boolean;
    spendCents?: number;
    dailyTargetHonesty?: string;
    autopilotPath?: string;
  } | null>(null);
  const [bi, setBi] = useState<{
    revenue?: { message?: string; connected?: boolean; revenueUsd?: { value: null; provenance?: string } };
    jobStats?: { total?: { value: number; provenance?: string } };
    advisor?: { items?: Array<{ code: string; message: string }> };
    businessIntelligencePath?: string;
    fabricatedMetrics?: boolean;
  } | null>(null);

  const [projectTopic, setProjectTopic] = useState("study habits that stick");
  const [campaignTitle, setCampaignTitle] = useState("Q1 education shorts");
  const [seriesTitle, setSeriesTitle] = useState("Everyday AI agents");
  const [seriesTopic, setSeriesTopic] = useState("everyday AI agents");
  const [creativePackageId, setCreativePackageId] = useState("");
  const [reviewJobId, setReviewJobId] = useState("");
  const [reviewVideoPath, setReviewVideoPath] = useState("");
  const [reviewQaId, setReviewQaId] = useState("");
  const [orchTopic, setOrchTopic] = useState("forest canopy after rain");
  const [orchMode, setOrchMode] = useState("MANUAL");

  const refreshCore = useCallback(async () => {
    setError("");
    try {
      const dashRes = await fetch("/api/creator-studio/dashboard", { cache: "no-store" });
      const dash = await parseFetchJson<DashboardPayload>(dashRes);
      if (!dashRes.ok) throw new Error(dash.error || `dashboard ${dashRes.status}`);
      setDashboard(dash);

      const projRes = await fetch("/api/creator-studio/projects", { cache: "no-store" });
      const projBody = await parseFetchJson<{ projects?: ProjectSummary[]; error?: string }>(projRes);
      if (!projRes.ok) throw new Error(projBody.error || `projects ${projRes.status}`);
      setProjects(projBody.projects || []);

      const campRes = await fetch("/api/creator-studio/campaigns", { cache: "no-store" });
      const campBody = await parseFetchJson<{ campaigns?: CampaignSummary[]; error?: string }>(campRes);
      if (!campRes.ok) throw new Error(campBody.error || `campaigns ${campRes.status}`);
      setCampaigns(campBody.campaigns || []);

      const serRes = await fetch("/api/creator-studio/series", { cache: "no-store" });
      const serBody = await parseFetchJson<{ series?: SeriesSummary[]; error?: string }>(serRes);
      if (!serRes.ok) throw new Error(serBody.error || `series ${serRes.status}`);
      setSeriesList(serBody.series || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCore();
  }, [refreshCore]);

  const loadLibrary = async () => {
    const res = await fetch("/api/creator-studio/library", { cache: "no-store" });
    const body = await parseFetchJson<{ library?: LibraryPayload; error?: string }>(res);
    if (!res.ok || !body.library) throw new Error(body.error || "library failed");
    setLibrary(body.library);
  };

  const loadControl = async () => {
    const res = await fetch("/api/creator-studio/control", { cache: "no-store" });
    const body = await parseFetchJson<ControlPayload & { error?: string }>(res);
    if (!res.ok) throw new Error(body.error || "control failed");
    setControl(body);
  };

  const loadDistribution = async () => {
    const res = await fetch("/api/distribution/workspace", { cache: "no-store" });
    const body = await parseFetchJson<{
      platforms?: Array<{ platform: string; connection: string; analytics?: string }>;
      packages?: Array<{ id: string; topic: string; variantCount: number }>;
      publishingDisabledByDefault?: boolean;
      distributionPath?: string;
      error?: string;
    }>(res);
    if (!res.ok) throw new Error(body.error || "distribution workspace failed");
    setDistribution(body);
  };

  const loadBi = async () => {
    const res = await fetch("/api/business-intelligence/workspace", { cache: "no-store" });
    const body = await parseFetchJson<{
      revenue?: { message?: string; connected?: boolean; revenueUsd?: { value: null; provenance?: string } };
      jobStats?: { total?: { value: number; provenance?: string } };
      advisor?: { items?: Array<{ code: string; message: string }> };
      businessIntelligencePath?: string;
      fabricatedMetrics?: boolean;
      error?: string;
    }>(res);
    if (!res.ok) throw new Error(body.error || "BI workspace failed");
    setBi(body);
  };

  const loadAutopilot = async () => {
    const res = await fetch("/api/autopilot/workspace", { cache: "no-store" });
    const body = await parseFetchJson<{
      policy?: { mode?: string; dailyTarget?: number; dailyTargetIsClaim?: boolean };
      loopActive?: boolean;
      publishingDisabled?: boolean;
      financialOpsDisabled?: boolean;
      spendCents?: number;
      dailyTargetHonesty?: string;
      error?: string;
    }>(res);
    if (!res.ok) throw new Error(body.error || "autopilot workspace failed");
    setAutopilot({ ...body, autopilotPath: "/autopilot" });
  };

  useEffect(() => {
    if (pane === "library") void loadLibrary().catch((e) => setError(String(e.message || e)));
    if (pane === "control" || pane === "virtual") void loadControl().catch((e) => setError(String(e.message || e)));
    if (pane === "distribution") void loadDistribution().catch((e) => setError(String(e.message || e)));
    if (pane === "business-intelligence") void loadBi().catch((e) => setError(String(e.message || e)));
    if (pane === "autopilot") void loadAutopilot().catch((e) => setError(String(e.message || e)));
  }, [pane]);

  const createProject = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/creator-studio/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic: projectTopic, kind: "single", status: "active" }),
      });
      const body = await parseFetchJson<{ project?: Record<string, unknown>; error?: string }>(res);
      if (!res.ok || !body.project) throw new Error(body.error || "create project failed");
      setSelectedProject(body.project);
      await refreshCore();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const createCampaign = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/creator-studio/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: campaignTitle,
          niche: "education",
          goal: "multi_short_campaign",
          strategyPackageIds: [],
          creativePackageIds: creativePackageId ? [creativePackageId] : [],
        }),
      });
      const body = await parseFetchJson<{ error?: string }>(res);
      if (!res.ok) throw new Error(body.error || "create campaign failed");
      await refreshCore();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const createSeries = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/creator-studio/series", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: seriesTitle,
          seedTopic: seriesTopic,
          episodes: [
            { topic: `${seriesTopic} — ep1`, episodeIndex: 1 },
            { topic: `${seriesTopic} — ep2`, episodeIndex: 2 },
          ],
        }),
      });
      const body = await parseFetchJson<{ error?: string }>(res);
      if (!res.ok) throw new Error(body.error || "create series failed");
      await refreshCore();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const loadStoryboard = async () => {
    setBusy(true);
    setError("");
    try {
      if (!creativePackageId.trim()) throw new Error("Paste a creative package id (from /creative or M21)");
      const res = await fetch(
        `/api/creator-studio/storyboard?creativePackageId=${encodeURIComponent(creativePackageId.trim())}`,
        { cache: "no-store" }
      );
      const body = await parseFetchJson<{ storyboard?: StoryboardPayload; error?: string }>(res);
      if (!res.ok || !body.storyboard) throw new Error(body.error || "storyboard failed");
      setStoryboard(body.storyboard);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const loadReview = async () => {
    setBusy(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (reviewJobId.trim()) qs.set("jobId", reviewJobId.trim());
      if (reviewVideoPath.trim()) qs.set("videoPath", reviewVideoPath.trim());
      if (reviewQaId.trim()) qs.set("qaReportId", reviewQaId.trim());
      const res = await fetch(`/api/creator-studio/review?${qs.toString()}`, { cache: "no-store" });
      const body = await parseFetchJson<{ review?: ReviewPayload; error?: string }>(res);
      if (!res.ok || !body.review) throw new Error(body.error || "review failed");
      setReview(body.review);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const opsAction = async (action: "pause" | "resume" | "emergency-stop" | "emergency-clear" | "heal") => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/ops/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: `creator-studio-${action}` }),
      });
      const body = await parseFetchJson<{ error?: string }>(res);
      if (!res.ok) throw new Error(body.error || `${action} failed`);
      await loadControl();
      await refreshCore();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runOrchestrate = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/studio/orchestrate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          topic: orchTopic,
          mode: orchMode,
          language: "en",
          goal: "produce_verified_short",
          niche: "general",
          dryRun: orchMode === "AUTONOMOUS" ? false : undefined,
        }),
      });
      const body = await parseFetchJson<{ error?: string }>(res);
      if (!res.ok) throw new Error(body.error || "orchestrate failed");
      await loadControl();
      await refreshCore();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const openProject = async (id: string) => {
    const res = await fetch(`/api/creator-studio/projects/${encodeURIComponent(id)}`, { cache: "no-store" });
    const body = await parseFetchJson<{ project?: Record<string, unknown>; error?: string }>(res);
    if (!res.ok || !body.project) {
      setError(body.error || "Failed to load project");
      return;
    }
    setSelectedProject(body.project);
    setPane("workspace");
  };

  const counts = dashboard?.packageCounts;
  const hardwareLine = useMemo(() => {
    if (!dashboard?.hardware?.probed) return dashboard?.hardware?.note || "Hardware not probed";
    const h = dashboard.hardware;
    return `${h.cpuLogical ?? "?"} CPUs · ${h.totalMemGiB ?? "?"} GiB · GPU ${h.gpuName || "none"} (${h.gpuVramMiB ?? "?"} MiB)`;
  }, [dashboard]);

  return (
    <div className="space-y-6">
      <header className="space-y-2 border-b border-zinc-800 pb-4">
        <p className="text-xs uppercase tracking-[0.2em] text-cyan-400/80">Produce · Creator Studio</p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold text-white">Creator Studio</h1>
            <p className="mt-1 max-w-3xl text-sm text-zinc-400">
              Production control center over real M17–M26 surfaces. Free-produce stays on{" "}
              <Link className="text-cyan-300 underline" href="/create">
                Create
              </Link>
              . Jobs remains monitor · Virtual Studio stays separate · 9 pipeline agents · $0 · no fabricated
              metrics · no TikTok auto-publish.
            </p>
          </div>
          <Link
            href="/create"
            className="rounded border border-cyan-700/60 bg-cyan-950/40 px-4 py-2 text-sm text-cyan-100 hover:bg-cyan-900/40"
          >
            Free-produce entry →
          </Link>
        </div>
      </header>

      <nav className="flex flex-wrap gap-2">
        {PANES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPane(p.id)}
            className={`rounded px-3 py-1.5 text-sm ${
              pane === p.id
                ? "bg-cyan-700/40 text-cyan-50 border border-cyan-500/50"
                : "bg-zinc-900 text-zinc-300 border border-zinc-800 hover:border-zinc-600"
            }`}
          >
            {p.label}
          </button>
        ))}
      </nav>

      {loading && <p className="text-zinc-500">Loading Creator Studio…</p>}
      {error && (
        <p className="rounded border border-red-500/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">{error}</p>
      )}

      {pane === "dashboard" && dashboard && (
        <section className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <Metric label="Jobs total" value={String(dashboard.jobStats?.totalVideos ?? 0)} />
            <Metric label="In progress" value={String(dashboard.jobStats?.inProgress ?? 0)} />
            <Metric label="Completed" value={String(dashboard.jobStats?.completed ?? 0)} />
            <Metric label="Failed" value={String(dashboard.jobStats?.failed ?? 0)} />
            <Metric label="Creative pkgs" value={String(counts?.creative ?? 0)} />
            <Metric label="Strategy pkgs" value={String(counts?.strategy ?? 0)} />
            <Metric label="Continuity pkgs" value={String(counts?.continuity ?? 0)} />
            <Metric label="Studio productions" value={String(counts?.studioProductions ?? 0)} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2 text-sm">
            <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-2">
              <h2 className="text-zinc-200 font-medium">Hardware (probed)</h2>
              <p className="text-zinc-300">{hardwareLine}</p>
              <p className="text-zinc-500 text-xs">{dashboard.hardware?.note}</p>
            </div>
            <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-2">
              <h2 className="text-zinc-200 font-medium">Ops · Studio reliability</h2>
              <p className="text-zinc-300">
                Paused: {String(!!dashboard.ops?.globalPaused)} · Emergency:{" "}
                {String(!!dashboard.ops?.emergencyStopped)}
              </p>
              <p className="text-zinc-300">
                Studio C/F/P: {dashboard.studioReliability?.productionsCompleted ?? 0}/
                {dashboard.studioReliability?.productionsFailed ?? 0}/
                {dashboard.studioReliability?.productionsPartial ?? 0}
              </p>
              <p className="text-zinc-500 text-xs">{dashboard.studioReliability?.honestyNote}</p>
            </div>
          </div>
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 text-sm space-y-2">
            <h2 className="text-zinc-200 font-medium">Virtual Studio honesty</h2>
            <p className="text-zinc-300">
              Available path: {String(!!dashboard.virtualStudio?.available)} · gpuOffline=
              {dashboard.virtualStudio?.gpuOffline}
            </p>
            <p className="text-zinc-500 text-xs">{dashboard.virtualStudio?.honestyNote}</p>
          </div>
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 text-sm">
            <h2 className="text-zinc-200 font-medium mb-2">Recent projects</h2>
            <ul className="space-y-1">
              {(dashboard.recentProjects || []).length === 0 && (
                <li className="text-zinc-500">No projects yet — create one in Workspace.</li>
              )}
              {(dashboard.recentProjects || []).map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="text-cyan-300 hover:underline"
                    onClick={() => void openProject(p.id)}
                  >
                    {p.title}
                  </button>{" "}
                  <span className="text-zinc-500">
                    · {p.kind} · {p.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {pane === "workspace" && (
        <section className="space-y-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
            <h2 className="text-zinc-100 font-medium">Project workspace</h2>
            <p className="text-zinc-500 text-xs">
              Thin index linking jobs + M21–M26 packages. Does not replace Create free-produce.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                className="min-w-[16rem] flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                value={projectTopic}
                onChange={(e) => setProjectTopic(e.target.value)}
                placeholder="Project topic"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void createProject()}
                className="rounded bg-cyan-700 px-3 py-2 text-white disabled:opacity-50"
              >
                Create project
              </button>
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <ul className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-2">
              {projects.length === 0 && <li className="text-zinc-500">No projects.</li>}
              {projects.map((p) => (
                <li key={p.id}>
                  <button type="button" className="text-cyan-300 hover:underline" onClick={() => void openProject(p.id)}>
                    {p.title}
                  </button>
                  <span className="text-zinc-500"> · {p.status}</span>
                </li>
              ))}
            </ul>
            <pre className="overflow-auto rounded border border-zinc-800 bg-black/40 p-3 text-xs text-zinc-300 max-h-[28rem]">
              {selectedProject ? JSON.stringify(selectedProject, null, 2) : "Select a project"}
            </pre>
          </div>
        </section>
      )}

      {pane === "campaigns" && (
        <section className="space-y-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
            <h2 className="text-zinc-100 font-medium">Campaign manager (M22 / M21 links)</h2>
            <input
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
              value={campaignTitle}
              onChange={(e) => setCampaignTitle(e.target.value)}
            />
            <input
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
              value={creativePackageId}
              onChange={(e) => setCreativePackageId(e.target.value)}
              placeholder="Optional creativePackageId"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void createCampaign()}
              className="rounded bg-cyan-700 px-3 py-2 text-white disabled:opacity-50"
            >
              Create campaign
            </button>
            <p className="text-xs text-zinc-500">
              Strategy compose stays on <Link href="/strategy" className="text-cyan-300 underline">/strategy</Link> ·
              creative on <Link href="/creative" className="text-cyan-300 underline">/creative</Link>
            </p>
          </div>
          <ul className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-2">
            {campaigns.length === 0 && <li className="text-zinc-500">No campaigns yet.</li>}
            {campaigns.map((c) => (
              <li key={c.id} className="text-zinc-300">
                {c.title} <span className="text-zinc-500">· {c.niche} · {c.id}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pane === "series" && (
        <section className="space-y-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
            <h2 className="text-zinc-100 font-medium">Series manager (M23 + M26 SERIES)</h2>
            <input
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
              value={seriesTitle}
              onChange={(e) => setSeriesTitle(e.target.value)}
            />
            <input
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
              value={seriesTopic}
              onChange={(e) => setSeriesTopic(e.target.value)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void createSeries()}
              className="rounded bg-cyan-700 px-3 py-2 text-white disabled:opacity-50"
            >
              Create series (2 episodes)
            </button>
            <p className="text-xs text-zinc-500">
              Continuity bible: <Link href="/continuity" className="text-cyan-300 underline">/continuity</Link> ·
              orchestrate SERIES on Control pane or{" "}
              <Link href="/studio" className="text-cyan-300 underline">/studio</Link>
            </p>
          </div>
          <ul className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-2">
            {seriesList.length === 0 && <li className="text-zinc-500">No series yet.</li>}
            {seriesList.map((s) => (
              <li key={s.id} className="text-zinc-300">
                {s.title}{" "}
                <span className="text-zinc-500">
                  · {s.episodeCount} eps · {s.seedTopic}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pane === "storyboard" && (
        <section className="space-y-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
            <h2 className="text-zinc-100 font-medium">Storyboard workspace (M21 visual beats)</h2>
            <div className="flex flex-wrap gap-2">
              <input
                className="min-w-[16rem] flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                value={creativePackageId}
                onChange={(e) => setCreativePackageId(e.target.value)}
                placeholder="creativePackageId"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void loadStoryboard()}
                className="rounded bg-cyan-700 px-3 py-2 text-white disabled:opacity-50"
              >
                Load storyboard
              </button>
            </div>
          </div>
          {storyboard && (
            <div className="space-y-3">
              <p className="text-zinc-400">
                {storyboard.topic} · VP executable: {String(storyboard.cinematographyExecutableOnVp)} ·{" "}
                <Link href={storyboard.virtualStudioDeepLink} className="text-cyan-300 underline">
                  Open Virtual Studio
                </Link>
              </p>
              {storyboard.unsupportedCamera.length > 0 && (
                <p className="text-amber-300/90 text-xs">
                  Unsupported camera requests: {storyboard.unsupportedCamera.join(", ")}
                </p>
              )}
              <div className="grid gap-3 md:grid-cols-2">
                {storyboard.frames.map((f) => (
                  <article key={f.sceneNumber} className="rounded border border-zinc-800 bg-zinc-950/60 p-3 space-y-1">
                    <div className="text-cyan-300 text-xs uppercase tracking-wide">
                      Scene {f.sceneNumber} · {f.role} · {f.durationSec}s · {f.transition}
                    </div>
                    <p className="text-zinc-100">{f.text || f.description}</p>
                    <p className="text-zinc-500 text-xs">{f.description}</p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {pane === "virtual" && (
        <section className="space-y-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
            <h2 className="text-zinc-100 font-medium">Virtual Studio integration</h2>
            <p className="text-zinc-400">
              M19 stays on its own route. Creator Studio deep-links and surfaces honest capability status —
              never assumes dual GPU / 90GB.
            </p>
            <pre className="overflow-auto rounded bg-black/40 p-3 text-xs text-zinc-300 max-h-80">
              {JSON.stringify(control?.virtualStudio || dashboard?.virtualStudio || {}, null, 2)}
            </pre>
            <Link
              href="/virtual-studio"
              className="inline-block rounded border border-cyan-700/50 px-3 py-2 text-cyan-100 hover:bg-cyan-950/40"
            >
              Open Virtual Studio →
            </Link>
          </div>
        </section>
      )}

      {pane === "library" && (
        <section className="space-y-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4">
            <h2 className="text-zinc-100 font-medium mb-2">Character &amp; world library (M23)</h2>
            <p className="text-zinc-500 text-xs mb-3">
              Indexed continuity packages: {library?.packagesIndexed ?? "…"} · browse/reuse, not regenerate.
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="text-zinc-300 mb-2">Characters</h3>
                <ul className="space-y-2 max-h-96 overflow-auto">
                  {(library?.characters || []).length === 0 && (
                    <li className="text-zinc-500">No characters yet — resolve continuity packages first.</li>
                  )}
                  {(library?.characters || []).map((c) => (
                    <li key={`${c.continuityPackageId}:${c.characterId}`} className="border-b border-zinc-800/80 pb-2">
                      <div className="text-zinc-100">
                        {c.name}
                        {c.locked ? <span className="text-zinc-500"> · locked</span> : null}
                      </div>
                      <div className="text-zinc-500 text-xs">{c.description || c.packageTopic}</div>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-zinc-300 mb-2">Locations</h3>
                <ul className="space-y-2 max-h-96 overflow-auto">
                  {(library?.locations || []).length === 0 && (
                    <li className="text-zinc-500">No locations indexed.</li>
                  )}
                  {(library?.locations || []).map((l) => (
                    <li key={`${l.continuityPackageId}:${l.locationId}`} className="border-b border-zinc-800/80 pb-2">
                      <div className="text-zinc-100">{l.name}</div>
                      <div className="text-zinc-500 text-xs">
                        {l.packageTopic} · {l.worldId}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}

      {pane === "review" && (
        <section className="space-y-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
            <h2 className="text-zinc-100 font-medium">Video review (real MP4 + M20 / M24)</h2>
            <input
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
              value={reviewJobId}
              onChange={(e) => setReviewJobId(e.target.value)}
              placeholder="jobId (optional)"
            />
            <input
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
              value={reviewVideoPath}
              onChange={(e) => setReviewVideoPath(e.target.value)}
              placeholder="Absolute videoPath (e.g. production_qa fixture or outputs/*.mp4)"
            />
            <input
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
              value={reviewQaId}
              onChange={(e) => setReviewQaId(e.target.value)}
              placeholder="qaReportId (optional)"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void loadReview()}
              className="rounded bg-cyan-700 px-3 py-2 text-white disabled:opacity-50"
            >
              Load review
            </button>
          </div>
          {review && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded border border-zinc-800 bg-black/40 p-3 space-y-2">
                {review.videoExists && review.videoUrl ? (
                  <video className="w-full max-h-[28rem] rounded" controls src={review.videoUrl} />
                ) : review.videoExists && review.videoPath ? (
                  <p className="text-zinc-300 text-xs break-all">
                    MP4 on disk (no job stream): {review.videoPath}
                  </p>
                ) : (
                  <p className="text-amber-200/90">{review.honestyNote}</p>
                )}
              </div>
              <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-2">
                <p className="text-zinc-300">
                  Job: {review.jobId || "—"} · {review.jobStatus || "—"} · {review.topic || ""}
                </p>
                <p className="text-zinc-300">
                  M20 QA:{" "}
                  {review.productionQa
                    ? `${review.productionQa.overallStatus} (${review.productionQa.reportId})`
                    : "none bound"}
                </p>
                <p className="text-zinc-300">
                  M24 cinematic:{" "}
                  {review.cinematic
                    ? `${review.cinematic.packageId} · ${review.cinematic.method || "?"} · ${review.cinematic.preset || "?"}`
                    : "none bound"}
                </p>
                <p className="text-zinc-500 text-xs">{review.honestyNote}</p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Link href="/production-qa" className="text-cyan-300 underline">
                    Production QA
                  </Link>
                  <Link href="/cinematic" className="text-cyan-300 underline">
                    Cinematic
                  </Link>
                  <Link href="/jobs" className="text-cyan-300 underline">
                    Jobs
                  </Link>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {pane === "control" && (
        <section className="space-y-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
            <h2 className="text-zinc-100 font-medium">Production control center (M18 + M26)</h2>
            <p className="text-zinc-400">
              Real pause / resume / emergency cancel via Autonomous Ops. Modes via MasterOrchestrator.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void opsAction("pause")} className="rounded border border-amber-600/50 px-3 py-1.5 text-amber-100 disabled:opacity-50">
                Pause
              </button>
              <button type="button" disabled={busy} onClick={() => void opsAction("resume")} className="rounded border border-emerald-600/50 px-3 py-1.5 text-emerald-100 disabled:opacity-50">
                Resume
              </button>
              <button type="button" disabled={busy} onClick={() => void opsAction("emergency-stop")} className="rounded border border-red-600/50 px-3 py-1.5 text-red-100 disabled:opacity-50">
                Emergency stop
              </button>
              <button type="button" disabled={busy} onClick={() => void opsAction("emergency-clear")} className="rounded border border-zinc-600 px-3 py-1.5 text-zinc-200 disabled:opacity-50">
                Clear emergency
              </button>
              <button type="button" disabled={busy} onClick={() => void opsAction("heal")} className="rounded border border-cyan-700/50 px-3 py-1.5 text-cyan-100 disabled:opacity-50">
                Heal
              </button>
            </div>
            <p className="text-zinc-300">
              Ops paused: {String(!!control?.ops?.globalPaused)} · emergency:{" "}
              {String(!!control?.ops?.emergencyStopped)}
            </p>
            <p className="text-zinc-500 text-xs">{control?.perf?.note}</p>
          </div>

          <div className="rounded border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
            <h3 className="text-zinc-100 font-medium">Production modes</h3>
            <div className="flex flex-wrap gap-2">
              <input
                className="min-w-[14rem] flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                value={orchTopic}
                onChange={(e) => setOrchTopic(e.target.value)}
              />
              <select
                className="rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                value={orchMode}
                onChange={(e) => setOrchMode(e.target.value)}
              >
                {(control?.studio?.modes || ["MANUAL", "ASSISTED", "AUTONOMOUS", "BATCH", "SERIES"]).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runOrchestrate()}
                className="rounded bg-cyan-700 px-3 py-2 text-white disabled:opacity-50"
              >
                Orchestrate
              </button>
            </div>
            <ul className="space-y-1 max-h-60 overflow-auto">
              {(control?.studio?.recentProductions || []).map((p) => (
                <li key={p.id} className="text-zinc-400">
                  {p.topic} · {p.mode} · {p.status}
                </li>
              ))}
            </ul>
            <Link href="/studio" className="text-cyan-300 underline">
              Full Autonomous Studio →
            </Link>
          </div>
        </section>
      )}

      {pane === "distribution" && (
        <section className="space-y-4 rounded border border-zinc-800 bg-zinc-900/40 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-zinc-100 font-medium">Distribution workspace (M28)</h2>
            <Link href="/distribution" className="text-cyan-300 underline text-sm">
              Full Distribution →
            </Link>
          </div>
          <p className="text-zinc-400 text-sm">
            Platform adaptation + calendar. Publishing disabled by default:{" "}
            {String(distribution?.publishingDisabledByDefault ?? true)}. No fabricated analytics.
          </p>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {(distribution?.platforms || []).map((p) => (
              <li key={p.platform} className="rounded border border-zinc-800 px-3 py-2 text-zinc-300">
                {p.platform}: {p.connection}
                {p.analytics ? ` · analytics ${p.analytics}` : ""}
              </li>
            ))}
          </ul>
          <div>
            <h3 className="text-zinc-200 text-sm mb-2">Recent variant packages</h3>
            <ul className="space-y-1 text-sm text-zinc-400">
              {(distribution?.packages || []).length === 0 ? (
                <li>No packages yet — export from /distribution</li>
              ) : (
                (distribution?.packages || []).map((p) => (
                  <li key={p.id}>
                    {p.topic} · {p.variantCount} variants
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      )}

      {pane === "business-intelligence" && (
        <section className="space-y-4 rounded border border-zinc-800 bg-zinc-900/40 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-zinc-100 font-medium">Business Intelligence (M29)</h2>
            <Link href="/business-intelligence" className="text-cyan-300 underline text-sm">
              Full BI →
            </Link>
          </div>
          <p className="text-zinc-400 text-sm">
            Labeled provenance only. Fabricated metrics: {String(bi?.fabricatedMetrics ?? false)}. Auto
            ads/publish off.
          </p>
          <p className="text-amber-200/90 text-sm">
            {bi?.revenue?.message || "REVENUE DATA NOT CONNECTED"}
          </p>
          <ul className="grid gap-2 text-sm sm:grid-cols-2 text-zinc-300">
            <li>
              Jobs total: {bi?.jobStats?.total?.value ?? "—"} [
              {bi?.jobStats?.total?.provenance || "?"}]
            </li>
            <li>
              revenueUsd: {String(bi?.revenue?.revenueUsd?.value)} [
              {bi?.revenue?.revenueUsd?.provenance || "UNAVAILABLE"}]
            </li>
          </ul>
          <div>
            <h3 className="text-zinc-200 text-sm mb-2">Advisor (top)</h3>
            <ul className="space-y-1 text-sm text-zinc-400">
              {(bi?.advisor?.items || []).slice(0, 4).length === 0 ? (
                <li>No advice yet — open full BI</li>
              ) : (
                (bi?.advisor?.items || []).slice(0, 4).map((a) => (
                  <li key={a.code}>
                    {a.code}: {a.message}
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      )}

      {pane === "autopilot" && (
        <section className="space-y-4 rounded border border-zinc-800 bg-zinc-900/40 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-zinc-100 font-medium">Autopilot Control Center (M30)</h2>
            <Link href="/autopilot" className="text-cyan-300 underline text-sm">
              Full Autopilot →
            </Link>
          </div>
          <p className="text-zinc-400 text-sm">
            Default ASSISTED. Publishing {String(autopilot?.publishingDisabled !== false)}. Financial ops{" "}
            {String(autopilot?.financialOpsDisabled !== false)}. Spend ${autopilot?.spendCents ?? 0}.
          </p>
          <p className="text-amber-200/90 text-sm">
            {autopilot?.dailyTargetHonesty ||
              "dailyTarget is a configurable quota hint — not a sustained capacity claim"}
          </p>
          <ul className="grid gap-2 text-sm sm:grid-cols-2 text-zinc-300">
            <li>Mode: {autopilot?.policy?.mode || "ASSISTED"}</li>
            <li>Daily target: {autopilot?.policy?.dailyTarget ?? 20} (not a claim)</li>
            <li>Loop active: {String(autopilot?.loopActive ?? false)}</li>
            <li>Claim flag: {String(autopilot?.policy?.dailyTargetIsClaim ?? false)}</li>
          </ul>
        </section>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-zinc-800 bg-zinc-950/60 p-3">
      <div className="text-zinc-500">{label}</div>
      <div className="text-xl text-zinc-100">{value}</div>
    </div>
  );
}
