/**
 * M27 Creator Studio — project index + aggregation types.
 * Not a generation engine. Real metrics only. $0. No secrets. No TikTok auto-publish.
 */

export const CREATOR_STUDIO_ENGINE_VERSION = "creator-studio-1.0.0";
export const CREATOR_STUDIO_PACKAGE_VERSION = "1.0";

export type ProjectKind = "single" | "campaign" | "series";

export type ProjectStatus = "draft" | "active" | "review" | "completed" | "archived";

export interface LinkedArtifacts {
  jobIds: string[];
  strategyPackageIds: string[];
  creativePackageIds: string[];
  continuityPackageIds: string[];
  cinematicPackageIds: string[];
  learningPackageIds: string[];
  studioProductionIds: string[];
  productionQaReportIds: string[];
  virtualStudioSceneIds: string[];
}

export interface CreatorProject {
  id: string;
  title: string;
  topic: string;
  kind: ProjectKind;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  campaignId?: string;
  seriesId?: string;
  episodeIndex?: number;
  notes?: string;
  artifacts: LinkedArtifacts;
  /** Honest: never invent engagement or progress percentages. */
  fabricatedMetrics: false;
  spendCents: 0;
}

export interface CampaignRecord {
  id: string;
  title: string;
  niche: string;
  goal: string;
  createdAt: string;
  updatedAt: string;
  strategyPackageIds: string[];
  creativePackageIds: string[];
  projectIds: string[];
  jobIds: string[];
  notes?: string;
  fabricatedMetrics: false;
  spendCents: 0;
}

export interface SeriesEpisodeRef {
  projectId?: string;
  topic: string;
  episodeIndex: number;
  continuityPackageId?: string;
  studioProductionId?: string;
  jobId?: string;
}

export interface SeriesRecord {
  id: string;
  title: string;
  seedTopic: string;
  createdAt: string;
  updatedAt: string;
  continuityPackageId?: string;
  episodes: SeriesEpisodeRef[];
  studioMode: "SERIES";
  fabricatedMetrics: false;
  spendCents: 0;
}

export interface JobStatsSnapshot {
  totalVideos: number;
  inProgress: number;
  completed: number;
  failed: number;
  source: "video_jobs";
}

export interface PackageCounts {
  strategy: number;
  creative: number;
  continuity: number;
  cinematic: number;
  learning: number;
  studioProductions: number;
  productionQaReports: number;
  campaigns: number;
  series: number;
  projects: number;
}

export interface CreativeDashboard {
  milestone: "M27";
  engineVersion: typeof CREATOR_STUDIO_ENGINE_VERSION;
  jobStats: JobStatsSnapshot;
  packageCounts: PackageCounts;
  studioReliability: {
    productionsCompleted: number;
    productionsFailed: number;
    productionsPartial: number;
    honestyNote: string;
    fabricated: false;
  };
  ops: {
    globalPaused: boolean;
    emergencyStopped: boolean;
  };
  hardware: {
    probed: boolean;
    cpuLogical?: number;
    totalMemGiB?: number;
    gpuName?: string | null;
    gpuVramMiB?: number | null;
    note: string;
  };
  virtualStudio: {
    available: boolean;
    gpuOffline: "unimplemented";
    honestyNote: string;
  };
  freeProduceEntry: "/create";
  doesNotCompeteWithFreeProduce: true;
  spendCents: 0;
  fabricatedMetrics: false;
  tikTokAutoPublish: false;
  agentCount: number;
  recentProjects: Array<{ id: string; title: string; kind: ProjectKind; status: ProjectStatus; updatedAt: string }>;
}

export interface StoryboardFrame {
  sceneNumber: number;
  role: string;
  text: string;
  visualIntent: string;
  description: string;
  durationSec: number;
  transition: string;
  emotion?: string;
}

export interface StoryboardWorkspace {
  creativePackageId: string;
  topic: string;
  frames: StoryboardFrame[];
  cinematographyExecutableOnVp: boolean;
  unsupportedCamera: string[];
  virtualStudioDeepLink: "/virtual-studio";
  source: "M21_creative_package";
  fabricated: false;
}

export interface LibraryCharacter {
  characterId: string;
  name: string;
  description: string;
  locked: boolean;
  continuityPackageId: string;
  packageTopic: string;
}

export interface LibraryLocation {
  locationId: string;
  name: string;
  continuityPackageId: string;
  packageTopic: string;
  worldId: string;
}

export interface CharacterWorldLibrary {
  characters: LibraryCharacter[];
  locations: LibraryLocation[];
  packagesIndexed: number;
  source: "M23_continuity";
  fabricated: false;
}

export interface VideoReviewPayload {
  jobId?: string;
  topic?: string;
  jobStatus?: string;
  videoUrl: string | null;
  videoExists: boolean;
  videoPath?: string | null;
  productionQa: {
    reportId: string;
    overallStatus: string;
    createdAt: string;
  } | null;
  cinematic: {
    packageId: string;
    method?: string;
    preset?: string;
  } | null;
  honestyNote: string;
  fabricated: false;
}

export interface ProductionControlSnapshot {
  ops: Record<string, unknown>;
  studio: {
    modes: string[];
    recentProductions: Array<{
      id: string;
      createdAt: string;
      topic: string;
      mode: string;
      status: string;
    }>;
    reliability: {
      productionsCompleted: number;
      productionsFailed: number;
      productionsPartial: number;
      honestyNote: string;
      fabricated: false;
    };
  };
  perf: Record<string, unknown> | null;
  virtualStudio: Record<string, unknown> | null;
  controls: {
    pause: "POST /api/ops/pause";
    resume: "POST /api/ops/resume";
    cancelEmergency: "POST /api/ops/emergency-stop";
    clearEmergency: "POST /api/ops/emergency-clear";
    heal: "POST /api/ops/heal";
    orchestrate: "POST /api/studio/orchestrate";
  };
  fabricated: false;
  spendCents: 0;
}
