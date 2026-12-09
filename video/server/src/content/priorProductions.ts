/**
 * Recent free-produce jobs — topics and spoken scripts.
 * A new video must not reuse a topic or a sentence already spoken.
 */
import type { DatabaseSync } from "node:sqlite";
import { topicSimilarity } from "./topicIntelligence.js";

export type PriorProduction = {
  jobId: string;
  topic: string;
  script: string;
  /** Basename / title of the music track used, so subsequent videos avoid repeating it. */
  musicTrack?: string;
};

export function foldSpoken(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function topicTooClose(topic: string, priors: string[], threshold = 0.72): boolean {
  const needle = foldSpoken(topic);
  if (!needle) return false;
  return priors.some((prev) => {
    const other = foldSpoken(prev);
    if (!other) return false;
    return other === needle || topicSimilarity(topic, prev) >= threshold;
  });
}

/** First candidate that is not a near-duplicate of a recent topic. */
export function pickFreshTopic(candidates: string[], priors: string[]): string | null {
  for (const raw of candidates) {
    const topic = (raw || "").trim();
    if (!topic) continue;
    if (!topicTooClose(topic, priors)) return topic;
  }
  return null;
}

/** True when this sentence already appears inside a prior voiceover. */
export function sentenceWasSpoken(sentence: string, priors: string[]): boolean {
  const n = foldSpoken(sentence);
  if (n.length < 18) return false;
  return priors.some((p) => foldSpoken(p).includes(n));
}

/** True when the whole voiceover is too close to one already produced. */
export function scriptTooClose(script: string, priors: string[], threshold = 0.5): boolean {
  const text = (script || "").trim();
  if (!text) return false;
  return priors.some((p) => p.trim() && topicSimilarity(text, p) >= threshold);
}

export function loadPriorProductions(
  db: DatabaseSync,
  opts?: { limit?: number; excludeJobId?: string }
): PriorProduction[] {
  const limitRaw = opts?.limit;
  const limit =
    typeof limitRaw === "number" && Number.isFinite(limitRaw) && limitRaw > 0
      ? Math.min(40, Math.floor(limitRaw))
      : 12;
  const exclude = (opts?.excludeJobId || "").trim();
  let rows: Array<{ id: string; topic: string; state_json: string | null }> = [];
  try {
    rows = db
      .prepare(
        `SELECT v.id AS id, v.topic AS topic, w.state_json AS state_json
         FROM video_jobs v
         LEFT JOIN workflows w ON w.video_job_id = v.id
         WHERE v.topic IS NOT NULL AND trim(v.topic) != ''
         ORDER BY v.created_at DESC
         LIMIT ?`
      )
      .all(limit * 3) as Array<{ id: string; topic: string; state_json: string | null }>;
  } catch {
    return [];
  }

  const out: PriorProduction[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row?.id || seen.has(row.id)) continue;
    if (exclude && row.id === exclude) continue;
    seen.add(row.id);
    let script = "";
    let musicTrack = "";
    try {
      const state = JSON.parse(row.state_json || "{}") as {
        data?: {
          scriptLive?: string;
          musicTrack?: string;
          audioReport?: { music?: { attribution?: { title?: string; trackId?: string } } };
        };
      };
      script = String(state?.data?.scriptLive || "").trim();
      musicTrack = String(
        state?.data?.musicTrack ||
          state?.data?.audioReport?.music?.attribution?.trackId ||
          state?.data?.audioReport?.music?.attribution?.title ||
          ""
      ).trim();
    } catch {
      script = "";
      musicTrack = "";
    }
    out.push({
      jobId: row.id,
      topic: String(row.topic || "").trim(),
      script,
      ...(musicTrack ? { musicTrack } : {}),
    });
    if (out.length >= limit) break;
  }
  return out;
}
