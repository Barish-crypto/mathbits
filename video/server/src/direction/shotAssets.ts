/**
 * M30.1 context-aware stock retrieval: one asset per shot, chosen by lexical
 * metadata relevance (injected RelevanceScorer — no vision model), never
 * repeating an asset or a near-duplicate still unless the shot declares a
 * continuity reference.
 */
import fs from "node:fs";
import path from "node:path";
import { logger } from "../utils/logger.js";
import { isRateLimitedError } from "../providers/providerUtils.js";
import { isPexelsConfigured, pexelsSearchCandidates } from "../providers/adapters/pexelsAdapter.js";
import { isPixabayConfigured, pixabaySearchCandidates } from "../providers/adapters/pixabayAdapter.js";
import {
  downloadStockCandidate,
  stockCandidateId,
  type StockCandidate,
} from "../providers/adapters/stockCandidate.js";
import type { AlignmentResult, DiversityReport, RelevanceScorer, ShotAssetRef, ShotSpec } from "./types.js";
import { computeImageDHash } from "./dhash.js";
import { buildDiversityReport, DiversityTracker } from "./visualDiversity.js";

export type CandidateSearch = (query: string) => Promise<StockCandidate[]>;

export interface ResolveShotAssetsInput {
  shots: ShotSpec[];
  workDir: string;
  scorer: RelevanceScorer;
  /** Cross-job recent ids; matches "provider:photoId" or a bare photoId (recentStockIds.ts format). */
  recentIds?: Set<string>;
  acceptThreshold?: number;
  maxQueriesPerShot?: number;
  concurrency?: number;
  skipStock?: boolean;
  search?: { pexels?: CandidateSearch; pixabay?: CandidateSearch };
  download?: (c: StockCandidate, outPath: string) => Promise<{ localPath: string; bytes: number }>;
  hash?: (imagePath: string) => Promise<string | null>;
  fallback?: (shot: ShotSpec) => Promise<ShotAssetRef | null>;
}

export interface ShotAssetLogEntry {
  shotId: string;
  queries: string[];
  candidates: number;
  chosen?: string;
  score: number;
  confidence: string;
  rejected: Array<{ id: string; reason: string }>;
  source: "preset" | "continuity" | "stock" | "stock_low_confidence" | "fallback" | "none";
  errors?: Array<{ provider: string; query: string; error: string }>;
}

export interface ResolveShotAssetsResult {
  shots: ShotSpec[];
  report: DiversityReport;
  log: ShotAssetLogEntry[];
}

export const DEFAULT_ACCEPT_THRESHOLD = 0.35;
/** Minimum relevance for below-threshold stock to beat a procedural fallback plate. */
export const LOW_CONFIDENCE_FLOOR = 0.15;
export const MAX_STOCK_CONCURRENCY = 4;
/** Wider than this (w/h) crops badly to 9:16 portrait. */
export const EXTREME_LANDSCAPE_RATIO = 1.9;

type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;

/** Slot hand-off semaphore: a released slot passes straight to the next waiter. */
export function createLimiter(max: number): Limiter {
  let active = 0;
  const queue: Array<() => void> = [];
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((resolve) => queue.push(resolve));
    else active++;
    try {
      return await fn();
    } finally {
      const next = queue.shift();
      if (next) next();
      else active--;
    }
  };
}

function intOr(value: number | undefined, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

function safeName(s: string): string {
  return String(s).replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60) || "x";
}

function errMsg(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 200);
}

function defaultSearch(): NonNullable<ResolveShotAssetsInput["search"]> {
  const s: NonNullable<ResolveShotAssetsInput["search"]> = {};
  if (isPexelsConfigured()) s.pexels = (q) => pexelsSearchCandidates(q, { perPage: 15, orientation: "portrait" });
  if (isPixabayConfigured()) s.pixabay = (q) => pixabaySearchCandidates(q, { perPage: 15, orientation: "portrait" });
  return s;
}

function noAlignment(note: string): AlignmentResult {
  return { score: 0, method: "none", matchedTerms: [], contradictions: [], confidence: "uncertain", note };
}

function withNote(a: AlignmentResult, note: string): AlignmentResult {
  return { ...a, note: a.note ? `${a.note}; ${note}` : note };
}

interface Scored {
  c: StockCandidate;
  id: string;
  alignment: AlignmentResult;
  extreme: boolean;
  tried: boolean;
}

interface QueryResult {
  candidates: StockCandidate[];
  errors: Array<{ provider: string; query: string; error: string }>;
}

export async function resolveShotAssets(input: ResolveShotAssetsInput): Promise<ResolveShotAssetsResult> {
  const threshold =
    typeof input.acceptThreshold === "number" && Number.isFinite(input.acceptThreshold)
      ? Math.min(1, Math.max(0, input.acceptThreshold))
      : DEFAULT_ACCEPT_THRESHOLD;
  const maxQueries = intOr(input.maxQueriesPerShot, 3, 1, 10);
  const limit = createLimiter(intOr(input.concurrency, 3, 1, MAX_STOCK_CONCURRENCY));
  const recent = input.recentIds || new Set<string>();
  const download = input.download || downloadStockCandidate;
  const hash = input.hash || computeImageDHash;
  const search = input.skipStock ? {} : input.search || defaultSearch();
  const providers = (Object.entries(search) as Array<[string, CandidateSearch | undefined]>).filter(
    (e): e is [string, CandidateSearch] => typeof e[1] === "function"
  );
  const disabled = new Set<string>();
  const shotsDir = path.join(input.workDir, "shots");
  const tracker = new DiversityTracker();

  const cache = new Map<string, Promise<QueryResult>>();
  const fetchQuery = (query: string): Promise<QueryResult> => {
    const key = query.trim().toLowerCase();
    const hit = cache.get(key);
    if (hit) return hit;
    const p = (async (): Promise<QueryResult> => {
      const errors: QueryResult["errors"] = [];
      const lists = await Promise.all(
        providers.map(async ([name, fn]) => {
          if (disabled.has(name)) return [] as StockCandidate[];
          try {
            const list = await limit(() => fn(query));
            return (Array.isArray(list) ? list : []).map((c, i) => ({ ...c, query: c.query ?? query, rank: c.rank ?? i }));
          } catch (e) {
            if (isRateLimitedError(e)) disabled.add(name);
            errors.push({ provider: name, query, error: errMsg(e) });
            logger.warn("shotAssets: candidate search failed", { provider: name, query: query.slice(0, 60), error: errMsg(e) });
            return [] as StockCandidate[];
          }
        })
      );
      // Interleave providers by rank so score ties favour each provider's top results.
      const candidates: StockCandidate[] = [];
      const seen = new Set<string>();
      const longest = Math.max(0, ...lists.map((l) => l.length));
      for (let i = 0; i < longest; i++) {
        for (const l of lists) {
          const c = l[i];
          if (!c) continue;
          const id = stockCandidateId(c);
          if (seen.has(id)) continue;
          seen.add(id);
          candidates.push(c);
        }
      }
      return { candidates, errors };
    })();
    cache.set(key, p);
    return p;
  };

  const out: ShotSpec[] = (input.shots || []).map((s) => ({
    ...s,
    visualAssets: [...(s.visualAssets || [])],
    continuityReferences: [...(s.continuityReferences || [])],
  }));
  const byId = new Map<string, ShotSpec>();
  const log: ShotAssetLogEntry[] = [];

  // Warm the first query of every shot that will need stock, bounded by the limiter.
  if (providers.length) {
    for (const s of out) {
      const q = s.visualConcept?.queries?.[0];
      if (q && !s.visualAssets.length && !s.continuityReferences.length) void fetchQuery(q);
    }
  }

  const isRecent = (c: StockCandidate) => recent.has(stockCandidateId(c)) || recent.has(c.photoId);

  for (const shot of out) {
    const entry: ShotAssetLogEntry = {
      shotId: shot.shotId,
      queries: [],
      candidates: 0,
      score: 0,
      confidence: "uncertain",
      rejected: [],
      source: "none",
    };
    const concept = shot.visualConcept;
    const finish = (asset: ShotAssetRef | null, alignment: AlignmentResult, source: ShotAssetLogEntry["source"]) => {
      if (asset) {
        shot.visualAssets = [asset, ...shot.visualAssets.filter((a) => a.assetId !== asset.assetId)];
        tracker.register(shot, asset);
        entry.chosen = asset.assetId;
      }
      shot.alignment = alignment;
      entry.score = alignment.score;
      entry.confidence = alignment.confidence;
      entry.source = asset ? source : "none";
      byId.set(shot.shotId, shot);
      log.push(entry);
    };
    const scoreAsset = (asset: Pick<ShotAssetRef, "metadataText" | "query" | "provider" | "kind">) =>
      concept ? input.scorer(concept, asset) : noAlignment("shot has no visualConcept");

    const preset = shot.visualAssets[0];
    if (preset) {
      finish(preset, shot.alignment || scoreAsset(preset), "preset");
      continue;
    }

    const refAsset = shot.continuityReferences
      .map((r) => byId.get(r)?.visualAssets[0])
      .find((a): a is ShotAssetRef => !!a);
    if (refAsset) {
      const refShotId = shot.continuityReferences.find((r) => byId.get(r)?.visualAssets[0]?.assetId === refAsset.assetId);
      finish(refAsset, withNote(scoreAsset(refAsset), `intentional continuity reuse of ${refShotId}`), "continuity");
      continue;
    }

    if (concept && providers.length) {
      const pool: Scored[] = [];
      const seen = new Set<string>();
      const reject = (id: string, reason: string) => entry.rejected.push({ id, reason });

      const tryCandidate = async (s: Scored): Promise<ShotAssetRef | null> => {
        s.tried = true;
        const outPath = path.join(shotsDir, `${safeName(shot.shotId)}_${s.c.provider}_${safeName(s.c.photoId)}.jpg`);
        let dl: { localPath: string; bytes: number };
        try {
          dl = await limit(() => download(s.c, outPath));
        } catch (e) {
          reject(s.id, `download_failed: ${errMsg(e)}`);
          return null;
        }
        let dHash: string | null = null;
        try {
          dHash = await hash(dl.localPath);
        } catch {
          dHash = null;
        }
        const dup = tracker.nearDuplicateOf(dHash, shot.continuityReferences);
        if (dup) {
          reject(s.id, `near_duplicate_of:${dup.shotId} (hamming ${dup.hamming})`);
          try {
            fs.rmSync(dl.localPath, { force: true });
          } catch {
            /* best-effort cleanup */
          }
          return null;
        }
        return {
          assetId: s.id,
          localPath: dl.localPath,
          provider: s.c.provider,
          kind: "photo",
          metadataText: s.c.metadataText,
          query: s.c.query,
          ...(dHash ? { dHash } : {}),
          width: s.c.width,
          height: s.c.height,
          attribution: {
            provider: s.c.provider,
            author: s.c.author,
            authorUrl: s.c.authorUrl,
            sourceUrl: s.c.sourceUrl,
            license: s.c.license,
            licenseUrl: s.c.licenseUrl,
            photoId: s.c.photoId,
            fetchedAt: new Date().toISOString(),
          },
        };
      };

      // Portrait-friendly first, then extreme landscape only once alternatives are exhausted.
      const tryStage = async (minScore: number): Promise<{ asset: ShotAssetRef; s: Scored } | null> => {
        const stage = pool
          .filter((s) => !s.tried && s.alignment.score >= minScore)
          .sort((a, b) => Number(a.extreme) - Number(b.extreme) || b.alignment.score - a.alignment.score);
        for (const s of stage) {
          const asset = await tryCandidate(s);
          if (asset) return { asset, s };
        }
        return null;
      };

      let picked: { asset: ShotAssetRef; s: Scored } | null = null;
      for (const query of (concept.queries || []).filter((q) => q && q.trim()).slice(0, maxQueries)) {
        entry.queries.push(query);
        const res = await fetchQuery(query);
        if (res.errors.length) (entry.errors ||= []).push(...res.errors);
        for (const c of res.candidates) {
          const id = stockCandidateId(c);
          if (seen.has(id)) continue;
          seen.add(id);
          const alignment = input.scorer(concept, { metadataText: c.metadataText, query: c.query, provider: c.provider, kind: "photo" });
          if (alignment.contradictions.length) {
            reject(id, `contradiction: ${alignment.contradictions.join(", ")}`);
            continue;
          }
          if (tracker.isUsed(id)) {
            reject(id, `used_in_video:${tracker.shotsUsing(id).join(",")}`);
            continue;
          }
          if (isRecent(c)) {
            reject(id, "recent_cross_job");
            continue;
          }
          const extreme = c.width > 0 && c.height > 0 && c.width / c.height > EXTREME_LANDSCAPE_RATIO;
          pool.push({ c, id, alignment, extreme, tried: false });
        }
        picked = await tryStage(threshold);
        if (picked) break;
      }
      entry.candidates = seen.size;

      let source: ShotAssetLogEntry["source"] = "stock";
      if (!picked && input.fallback) {
        let fb: ShotAssetRef | null = null;
        try {
          fb = await input.fallback(shot);
        } catch (e) {
          (entry.errors ||= []).push({ provider: "fallback", query: "", error: errMsg(e) });
        }
        // An abstract procedural plate reads worse than a partially relevant photo.
        if (fb?.kind === "procedural") {
          picked = await tryStage(LOW_CONFIDENCE_FLOOR);
          if (picked) source = "stock_low_confidence";
        }
        if (fb && !picked) {
          finish(fb, withNote(scoreAsset(fb), `no stock above acceptThreshold ${threshold}; fallback asset`), "fallback");
          continue;
        }
      }
      if (!picked) {
        picked = await tryStage(-Infinity);
        source = "stock_low_confidence";
      }
      if (picked) {
        const chosen = picked;
        for (const s of pool) {
          if (!s.tried && s.extreme && s.alignment.score >= chosen.s.alignment.score) {
            reject(s.id, `extreme_landscape: w/h ${(s.c.width / s.c.height).toFixed(2)} > ${EXTREME_LANDSCAPE_RATIO}`);
          }
        }
        const alignment =
          source === "stock_low_confidence"
            ? withNote(chosen.s.alignment, `best available below acceptThreshold ${threshold}`)
            : chosen.s.alignment;
        finish(chosen.asset, alignment, source);
        continue;
      }
    }

    if (input.fallback) {
      let fb: ShotAssetRef | null = null;
      try {
        fb = await input.fallback(shot);
      } catch (e) {
        (entry.errors ||= []).push({ provider: "fallback", query: "", error: errMsg(e) });
      }
      if (fb) {
        finish(fb, withNote(scoreAsset(fb), "fallback asset"), "fallback");
        continue;
      }
    }
    finish(null, noAlignment("no asset resolved"), "none");
  }

  const report = buildDiversityReport(out);
  try {
    fs.mkdirSync(input.workDir, { recursive: true });
    fs.writeFileSync(
      path.join(input.workDir, "shot_assets_log.json"),
      JSON.stringify(
        {
          version: "m30.1",
          createdAt: new Date().toISOString(),
          acceptThreshold: threshold,
          alignmentMethod: "lexical_metadata (injected scorer; no vision model)",
          report,
          log,
        },
        null,
        2
      ),
      "utf8"
    );
  } catch (e) {
    logger.warn("shotAssets: could not write shot_assets_log.json", { error: errMsg(e) });
  }
  return { shots: out, report, log };
}
