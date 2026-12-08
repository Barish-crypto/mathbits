/**
 * M27 Creator Studio core — aggregates M17–M26 surfaces.
 * Does not duplicate orchestration / QA / render / memory engines.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { listPackages as listCreative, loadPackage as loadCreative } from "../creative/store.js";
import { listPackages as listStrategy } from "../strategy/store.js";
import { listPackages as listContinuity, loadPackage as loadContinuity } from "../continuity/store.js";
import { listPackages as listCinematic, loadPackage as loadCinematic } from "../cinematic/store.js";
import { listPackages as listLearning } from "../learning/store.js";
import { listProductions, loadReliability } from "../studio/store.js";
import { listReports, loadReport } from "../productionQa/store.js";
import { probeHardware } from "../perf/hardwareProbe.js";
import { probeVpHardware } from "../virtualProduction/hardwareCaps.js";
import { listScenes } from "../virtualProduction/sceneStudio.js";
import { autonomousOperationsCore } from "../ops/autonomousOperationsCore.js";
import {
  assertCreatorStudioNoThirteenthAgent,
  creatorStudioAgentMappingRecord,
} from "./agentMapping.js";
import {
  listCampaigns,
  listProjects,
  listSeries,
  loadCampaign,
  loadProject,
  loadSeries,
  newEmptyArtifacts,
  saveCampaign,
  saveProject,
  saveSeries,
} from "./store.js";
import {
  CREATOR_STUDIO_ENGINE_VERSION,
  CREATOR_STUDIO_PACKAGE_VERSION,
  type CampaignRecord,
  type CharacterWorldLibrary,
  type CreativeDashboard,
  type CreatorProject,
  type JobStatsSnapshot,
  type ProductionControlSnapshot,
  type SeriesRecord,
  type StoryboardWorkspace,
  type VideoReviewPayload,
} from "./types.js";

function nowIso(): string {
  return new Date().toISOString();
}

function refuseSecrets(payload: unknown): void {
  const s = JSON.stringify(payload ?? {});
  if (/(api[_-]?key|secret|password|token|bearer\s+[a-z0-9])/i.test(s)) {
    throw new Error("Creator Studio refuses secret-like payloads");
  }
}

export class CreatorStudioCore {
  status() {
    assertCreatorStudioNoThirteenthAgent();
    return {
      milestone: "M27" as const,
      engineVersion: CREATOR_STUDIO_ENGINE_VERSION,
      packageVersion: CREATOR_STUDIO_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: creatorStudioAgentMappingRecord(),
      spendCents: 0 as const,
      tikTokAutoPublish: false as const,
      fabricatedMetrics: false as const,
      freeProduceEntry: "/create" as const,
      doesNotCompeteWithFreeProduce: true as const,
      jobsRemainsMonitor: true as const,
      virtualStudioSeparate: true as const,
      autonomousStudioReused: true as const,
      features: {
        creativeDashboard: true,
        projectWorkspace: true,
        campaignManager: true,
        seriesManager: true,
        storyboardWorkspace: true,
        virtualStudioIntegration: true,
        characterWorldLibrary: true,
        videoReview: true,
        productionControlCenter: true,
        productionModes: true,
        unifiedCreativeEntry: true,
        distributionWorkspace: true,
        businessIntelligenceWorkspace: true,
        autopilotControlCenter: true,
        noThirteenthAgent: true,
        reusesM17toM26: true,
      },
      panes: [
        "dashboard",
        "workspace",
        "campaigns",
        "series",
        "storyboard",
        "virtual-studio",
        "library",
        "review",
        "control",
        "distribution",
        "business-intelligence",
        "autopilot",
      ],
      distributionPath: "/distribution" as const,
      businessIntelligencePath: "/business-intelligence" as const,
      autopilotPath: "/autopilot" as const,
    };
  }

  async buildDashboard(jobStats: JobStatsSnapshot): Promise<CreativeDashboard> {
    assertCreatorStudioNoThirteenthAgent();
    const reliability = loadReliability();
    const ops = await autonomousOperationsCore.snapshot();
    let hardware: CreativeDashboard["hardware"] = {
      probed: false,
      note: "Hardware probe unavailable — not assuming dual GPU / 120GB",
    };
    try {
      const hw = probeHardware();
      hardware = {
        probed: true,
        cpuLogical: hw.logicalCpus,
        totalMemGiB: hw.totalMemGb,
        gpuName: hw.gpu.name,
        gpuVramMiB: hw.gpu.memoryTotalMiB,
        note: "Measured host snapshot — do not assume dual/120GB SKUs",
      };
    } catch {
      /* keep unavailable note */
    }

    const vp = probeVpHardware();
    const virtualStudio = {
      available: vp.caps.offlineRenderer === "cpu_software",
      gpuOffline: "unimplemented" as const,
      honestyNote:
        "Offline VP is cpu_software; gpuOffline=unimplemented — interactive viewport may be limited on this host",
    };

    return {
      milestone: "M27",
      engineVersion: CREATOR_STUDIO_ENGINE_VERSION,
      jobStats: {
        ...jobStats,
        source: "video_jobs",
      },
      packageCounts: {
        strategy: listStrategy(200).length,
        creative: listCreative(200).length,
        continuity: listContinuity(200).length,
        cinematic: listCinematic(200).length,
        learning: listLearning(200).length,
        studioProductions: listProductions(200).length,
        productionQaReports: listReports(200).length,
        campaigns: listCampaigns(200).length,
        series: listSeries(200).length,
        projects: listProjects(200).length,
      },
      studioReliability: {
        productionsCompleted: reliability.productionsCompleted,
        productionsFailed: reliability.productionsFailed,
        productionsPartial: reliability.productionsPartial,
        honestyNote: reliability.honestyNote,
        fabricated: false,
      },
      ops: {
        globalPaused: !!ops.globalPaused,
        emergencyStopped: !!ops.emergencyStopped,
      },
      hardware,
      virtualStudio,
      freeProduceEntry: "/create",
      doesNotCompeteWithFreeProduce: true,
      spendCents: 0,
      fabricatedMetrics: false,
      tikTokAutoPublish: false,
      agentCount: expectedAgentCount(),
      recentProjects: listProjects(12),
    };
  }

  createProject(input: {
    title?: string;
    topic: string;
    kind?: CreatorProject["kind"];
    status?: CreatorProject["status"];
    campaignId?: string;
    seriesId?: string;
    episodeIndex?: number;
    notes?: string;
    artifacts?: Partial<CreatorProject["artifacts"]>;
  }): CreatorProject {
    refuseSecrets(input);
    const topic = String(input.topic || "").trim();
    if (!topic) throw new Error("topic is required");
    const ts = nowIso();
    const artifacts = { ...newEmptyArtifacts(), ...(input.artifacts || {}) };
    const project: CreatorProject = {
      id: `proj_${randomUUID().slice(0, 8)}`,
      title: (input.title || topic).trim(),
      topic,
      kind: input.kind || "single",
      status: input.status || "draft",
      createdAt: ts,
      updatedAt: ts,
      campaignId: input.campaignId,
      seriesId: input.seriesId,
      episodeIndex: input.episodeIndex,
      notes: input.notes,
      artifacts,
      fabricatedMetrics: false,
      spendCents: 0,
    };
    saveProject(project);
    return project;
  }

  updateProject(
    id: string,
    patch: Partial<Pick<CreatorProject, "title" | "status" | "notes" | "artifacts" | "kind">>
  ): CreatorProject {
    refuseSecrets(patch);
    const existing = loadProject(id);
    if (!existing) throw new Error("Project not found");
    const next: CreatorProject = {
      ...existing,
      ...patch,
      artifacts: patch.artifacts
        ? { ...existing.artifacts, ...patch.artifacts }
        : existing.artifacts,
      updatedAt: nowIso(),
      fabricatedMetrics: false,
      spendCents: 0,
    };
    saveProject(next);
    return next;
  }

  getProject(id: string): CreatorProject | null {
    return loadProject(id);
  }

  listProjects(limit = 40) {
    return listProjects(limit);
  }

  createCampaign(input: {
    title: string;
    niche?: string;
    goal?: string;
    strategyPackageIds?: string[];
    creativePackageIds?: string[];
    projectIds?: string[];
    jobIds?: string[];
    notes?: string;
  }): CampaignRecord {
    refuseSecrets(input);
    const title = String(input.title || "").trim();
    if (!title) throw new Error("title is required");
    const ts = nowIso();
    const campaign: CampaignRecord = {
      id: `camp_${randomUUID().slice(0, 8)}`,
      title,
      niche: String(input.niche || "general").trim() || "general",
      goal: String(input.goal || "content_campaign").trim() || "content_campaign",
      createdAt: ts,
      updatedAt: ts,
      strategyPackageIds: input.strategyPackageIds || [],
      creativePackageIds: input.creativePackageIds || [],
      projectIds: input.projectIds || [],
      jobIds: input.jobIds || [],
      notes: input.notes,
      fabricatedMetrics: false,
      spendCents: 0,
    };
    saveCampaign(campaign);
    return campaign;
  }

  getCampaign(id: string): CampaignRecord | null {
    return loadCampaign(id);
  }

  listCampaigns(limit = 40) {
    return listCampaigns(limit);
  }

  createSeries(input: {
    title: string;
    seedTopic: string;
    continuityPackageId?: string;
    episodes?: Array<{ topic: string; episodeIndex?: number; continuityPackageId?: string }>;
  }): SeriesRecord {
    refuseSecrets(input);
    const title = String(input.title || "").trim();
    const seedTopic = String(input.seedTopic || "").trim();
    if (!title || !seedTopic) throw new Error("title and seedTopic are required");
    const ts = nowIso();
    const episodes =
      input.episodes?.map((e, i) => ({
        topic: String(e.topic || seedTopic).trim(),
        episodeIndex: e.episodeIndex ?? i + 1,
        continuityPackageId: e.continuityPackageId || input.continuityPackageId,
      })) || [{ topic: seedTopic, episodeIndex: 1, continuityPackageId: input.continuityPackageId }];
    const series: SeriesRecord = {
      id: `series_${randomUUID().slice(0, 8)}`,
      title,
      seedTopic,
      createdAt: ts,
      updatedAt: ts,
      continuityPackageId: input.continuityPackageId,
      episodes,
      studioMode: "SERIES",
      fabricatedMetrics: false,
      spendCents: 0,
    };
    saveSeries(series);
    return series;
  }

  getSeries(id: string): SeriesRecord | null {
    return loadSeries(id);
  }

  listSeries(limit = 40) {
    return listSeries(limit);
  }

  getStoryboard(creativePackageId: string): StoryboardWorkspace {
    const pkg = loadCreative(creativePackageId);
    if (!pkg) throw new Error("Creative package not found");
    const frames = pkg.visualStory.map((v, i) => {
      const beat = pkg.narrative.beats[i];
      return {
        sceneNumber: v.sceneNumber,
        role: v.role,
        text: beat?.text || "",
        visualIntent: beat?.visualIntent || v.description,
        description: v.description,
        durationSec: v.durationSec,
        transition: v.transition,
        emotion: beat?.emotion,
      };
    });
    return {
      creativePackageId: pkg.id,
      topic: pkg.brief.topic,
      frames,
      cinematographyExecutableOnVp: pkg.cinematography.executableOnVp,
      unsupportedCamera: pkg.cinematography.unsupportedRequested || [],
      virtualStudioDeepLink: "/virtual-studio",
      source: "M21_creative_package",
      fabricated: false,
    };
  }

  getLibrary(limitPackages = 40): CharacterWorldLibrary {
    const summaries = listContinuity(limitPackages);
    const characters: CharacterWorldLibrary["characters"] = [];
    const locations: CharacterWorldLibrary["locations"] = [];
    for (const s of summaries) {
      const pkg = loadContinuity(s.id);
      if (!pkg) continue;
      for (const c of pkg.characters) {
        characters.push({
          characterId: c.characterId,
          name: c.identity?.name || c.characterId,
          description: c.appearance?.description || c.identity?.role || "",
          locked: !!c.locked,
          continuityPackageId: pkg.id,
          packageTopic: pkg.seedTopic,
        });
      }
      for (const loc of pkg.worldBible?.locations || []) {
        locations.push({
          locationId: loc.locationId,
          name: loc.name,
          continuityPackageId: pkg.id,
          packageTopic: pkg.seedTopic,
          worldId: loc.worldId || pkg.worldBible.world?.worldId || "world",
        });
      }
    }
    return {
      characters,
      locations,
      packagesIndexed: summaries.length,
      source: "M23_continuity",
      fabricated: false,
    };
  }

  buildReview(opts: {
    jobId?: string;
    videoPath?: string;
    qaReportId?: string;
    cinematicPackageId?: string;
    jobTopic?: string;
    jobStatus?: string;
  }): VideoReviewPayload {
    let videoPath = opts.videoPath ? String(opts.videoPath) : null;
    let videoExists = false;
    if (videoPath) {
      const resolved = path.resolve(videoPath.replace(/^file:\/\//, ""));
      videoExists = fs.existsSync(resolved);
      videoPath = resolved;
    }

    let productionQa: VideoReviewPayload["productionQa"] = null;
    if (opts.qaReportId) {
      const r = loadReport(opts.qaReportId);
      if (r) {
        productionQa = {
          reportId: r.id,
          overallStatus: r.overallStatus,
          createdAt: r.createdAt,
        };
        if (!videoPath && r.videoPath && fs.existsSync(r.videoPath)) {
          videoPath = r.videoPath;
          videoExists = true;
        }
      }
    } else if (opts.jobId) {
      const match = listReports(100).find((r) => r.videoPath && opts.jobId && r.videoPath.includes(opts.jobId));
      if (match) {
        productionQa = {
          reportId: match.id,
          overallStatus: match.overallStatus,
          createdAt: match.createdAt,
        };
      }
    }

    let cinematic: VideoReviewPayload["cinematic"] = null;
    if (opts.cinematicPackageId) {
      const c = loadCinematic(opts.cinematicPackageId);
      if (c) {
        cinematic = {
          packageId: c.id,
          method: c.strategy?.method || c.render?.method,
          preset: c.strategy?.preset?.id || c.render?.presetId,
        };
      }
    }

    const videoUrl =
      opts.jobId && videoExists ? `/api/jobs/${encodeURIComponent(opts.jobId)}/video` : null;

    return {
      jobId: opts.jobId,
      topic: opts.jobTopic,
      jobStatus: opts.jobStatus,
      videoUrl,
      videoExists,
      videoPath: videoExists ? videoPath : videoPath,
      productionQa,
      cinematic,
      honestyNote: videoExists
        ? "Review bound to real media path / job video URL"
        : "No verified MP4 on disk for this review — UI must not invent progress or scores",
      fabricated: false,
    };
  }

  async buildControl(): Promise<ProductionControlSnapshot> {
    const ops = await autonomousOperationsCore.snapshot();
    const reliability = loadReliability();
    let perf: Record<string, unknown> | null = null;
    try {
      const hw = probeHardware();
      perf = {
        cpuLogical: hw.logicalCpus,
        totalMemGiB: hw.totalMemGb,
        gpuName: hw.gpu.name,
        gpuVramMiB: hw.gpu.memoryTotalMiB,
        note: "Measured — not a dual/120GB assumption",
      };
    } catch {
      perf = { note: "perf probe unavailable" };
    }
    const vpHw = probeVpHardware();
    const virtualStudio: Record<string, unknown> = {
      milestone: "M19",
      scenes: listScenes().slice(0, 20),
      hardware: vpHw,
      honesty: {
        offlineRenderer: "cpu_software",
        gpuOffline: "unimplemented",
        interactiveViewport: "host_dependent",
      },
      deepLink: "/virtual-studio",
    };
    return {
      ops: ops as unknown as Record<string, unknown>,
      studio: {
        modes: ["MANUAL", "ASSISTED", "AUTONOMOUS", "BATCH", "SERIES"],
        recentProductions: listProductions(20),
        reliability: {
          productionsCompleted: reliability.productionsCompleted,
          productionsFailed: reliability.productionsFailed,
          productionsPartial: reliability.productionsPartial,
          honestyNote: reliability.honestyNote,
          fabricated: false,
        },
      },
      perf,
      virtualStudio,
      controls: {
        pause: "POST /api/ops/pause",
        resume: "POST /api/ops/resume",
        cancelEmergency: "POST /api/ops/emergency-stop",
        clearEmergency: "POST /api/ops/emergency-clear",
        heal: "POST /api/ops/heal",
        orchestrate: "POST /api/studio/orchestrate",
      },
      fabricated: false,
      spendCents: 0,
    };
  }
}

export const creatorStudioCore = new CreatorStudioCore();
