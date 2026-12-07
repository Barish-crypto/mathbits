/**
 * Persist Creator Studio project / campaign / series index under data/creator_studio/.
 * Links to existing M21–M26 package ids — does not duplicate engines.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CampaignRecord, CreatorProject, SeriesRecord } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CREATOR_STUDIO_DATA_ROOT = path.resolve(HERE, "../../data/creator_studio");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

function projectsDir(): string {
  const d = path.join(CREATOR_STUDIO_DATA_ROOT, "projects");
  ensureDir(d);
  return d;
}

function campaignsDir(): string {
  const d = path.join(CREATOR_STUDIO_DATA_ROOT, "campaigns");
  ensureDir(d);
  return d;
}

function seriesDir(): string {
  const d = path.join(CREATOR_STUDIO_DATA_ROOT, "series");
  ensureDir(d);
  return d;
}

function emptyArtifacts() {
  return {
    jobIds: [] as string[],
    strategyPackageIds: [] as string[],
    creativePackageIds: [] as string[],
    continuityPackageIds: [] as string[],
    cinematicPackageIds: [] as string[],
    learningPackageIds: [] as string[],
    studioProductionIds: [] as string[],
    productionQaReportIds: [] as string[],
    virtualStudioSceneIds: [] as string[],
  };
}

export function saveProject(project: CreatorProject): string {
  const out = path.join(projectsDir(), `${project.id}.json`);
  fs.writeFileSync(out, JSON.stringify(project, null, 2), "utf8");
  const indexPath = path.join(projectsDir(), "index.json");
  let index: Array<{
    id: string;
    title: string;
    kind: string;
    status: string;
    updatedAt: string;
  }> = [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as typeof index;
    } catch {
      index = [];
    }
  }
  index = [
    {
      id: project.id,
      title: project.title,
      kind: project.kind,
      status: project.status,
      updatedAt: project.updatedAt,
    },
    ...index.filter((x) => x.id !== project.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadProject(id: string): CreatorProject | null {
  const p = path.join(projectsDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as CreatorProject;
  } catch {
    return null;
  }
}

export function listProjects(limit = 40): Array<{
  id: string;
  title: string;
  kind: CreatorProject["kind"];
  status: CreatorProject["status"];
  updatedAt: string;
}> {
  const indexPath = path.join(projectsDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      title: string;
      kind: CreatorProject["kind"];
      status: CreatorProject["status"];
      updatedAt: string;
    }>;
    return index.slice(0, limit);
  } catch {
    return [];
  }
}

export function saveCampaign(campaign: CampaignRecord): string {
  const out = path.join(campaignsDir(), `${campaign.id}.json`);
  fs.writeFileSync(out, JSON.stringify(campaign, null, 2), "utf8");
  const indexPath = path.join(campaignsDir(), "index.json");
  let index: Array<{ id: string; title: string; niche: string; updatedAt: string }> = [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as typeof index;
    } catch {
      index = [];
    }
  }
  index = [
    {
      id: campaign.id,
      title: campaign.title,
      niche: campaign.niche,
      updatedAt: campaign.updatedAt,
    },
    ...index.filter((x) => x.id !== campaign.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadCampaign(id: string): CampaignRecord | null {
  const p = path.join(campaignsDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as CampaignRecord;
  } catch {
    return null;
  }
}

export function listCampaigns(limit = 40): Array<{
  id: string;
  title: string;
  niche: string;
  updatedAt: string;
}> {
  const indexPath = path.join(campaignsDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    return (
      JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
        id: string;
        title: string;
        niche: string;
        updatedAt: string;
      }>
    ).slice(0, limit);
  } catch {
    return [];
  }
}

export function saveSeries(series: SeriesRecord): string {
  const out = path.join(seriesDir(), `${series.id}.json`);
  fs.writeFileSync(out, JSON.stringify(series, null, 2), "utf8");
  const indexPath = path.join(seriesDir(), "index.json");
  let index: Array<{ id: string; title: string; seedTopic: string; updatedAt: string; episodeCount: number }> =
    [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as typeof index;
    } catch {
      index = [];
    }
  }
  index = [
    {
      id: series.id,
      title: series.title,
      seedTopic: series.seedTopic,
      updatedAt: series.updatedAt,
      episodeCount: series.episodes.length,
    },
    ...index.filter((x) => x.id !== series.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadSeries(id: string): SeriesRecord | null {
  const p = path.join(seriesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as SeriesRecord;
  } catch {
    return null;
  }
}

export function listSeries(limit = 40): Array<{
  id: string;
  title: string;
  seedTopic: string;
  updatedAt: string;
  episodeCount: number;
}> {
  const indexPath = path.join(seriesDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    return (
      JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
        id: string;
        title: string;
        seedTopic: string;
        updatedAt: string;
        episodeCount: number;
      }>
    ).slice(0, limit);
  } catch {
    return [];
  }
}

export function newEmptyArtifacts(): ReturnType<typeof emptyArtifacts> {
  return emptyArtifacts();
}
