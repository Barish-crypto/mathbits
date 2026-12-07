/**
 * Source discovery registry — extensible adapters.
 */
import { searchCrossref } from "./crossref.js";
import { searchLocalCorpus, registerManualSource } from "./localCorpus.js";
import { searchOpenAlex } from "./openAlex.js";
import type { ResearchPlan, SourceRecord } from "../types.js";

export interface DiscoveryOptions {
  offline?: boolean;
  fetchImpl?: typeof fetch;
  preferLocalOnly?: boolean;
}

export interface DiscoveryResult {
  sources: SourceRecord[];
  liveAdaptersUsed: string[];
  errors: string[];
  offlineFallback: boolean;
}

function dedupe(sources: SourceRecord[]): SourceRecord[] {
  const byDoi = new Map<string, SourceRecord>();
  const byTitle = new Map<string, SourceRecord>();
  const out: SourceRecord[] = [];
  for (const s of sources) {
    const doi = s.doi?.toLowerCase();
    const titleKey = s.title.toLowerCase().replace(/\s+/g, " ").trim();
    if (doi && byDoi.has(doi)) continue;
    if (!doi && byTitle.has(titleKey)) continue;
    if (doi) byDoi.set(doi, s);
    byTitle.set(titleKey, s);
    out.push(s);
  }
  return out;
}

export async function discoverSources(
  plan: ResearchPlan,
  opts: DiscoveryOptions = {}
): Promise<DiscoveryResult> {
  const q = [plan.subject, ...plan.terminology.slice(0, 3)].join(" ");
  const local = searchLocalCorpus(q, 6);
  const errors: string[] = [];
  const liveAdaptersUsed: string[] = [];
  let remote: SourceRecord[] = [];
  let offlineFallback = false;

  const preferLocal =
    opts.preferLocalOnly ||
    opts.offline ||
    plan.skipLiveSearch ||
    (process.env.RESEARCH_LIVE || "1").toLowerCase() === "0";

  if (!preferLocal) {
    const [oa, cr] = await Promise.all([
      searchOpenAlex(plan.subject, { offline: opts.offline, fetchImpl: opts.fetchImpl }),
      searchCrossref(plan.subject, { offline: opts.offline, fetchImpl: opts.fetchImpl }),
    ]);
    if (oa.error) errors.push(`openalex: ${oa.error}`);
    if (cr.error) errors.push(`crossref: ${cr.error}`);
    if (oa.sources.length) liveAdaptersUsed.push("openalex");
    if (cr.sources.length) liveAdaptersUsed.push("crossref");
    remote = [...oa.sources, ...cr.sources];
    if (!remote.length) offlineFallback = true;
  } else {
    offlineFallback = true;
  }

  const sources = dedupe([...local, ...remote]);
  if (!sources.length) {
    errors.push("no_sources_found");
  }

  return { sources, liveAdaptersUsed, errors, offlineFallback };
}

export { registerManualSource, searchLocalCorpus };
