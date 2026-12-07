/**
 * ContentDiversityGovernor — blocks near-duplicate topics in the planning window.
 * Never invents engagement/diversity marketing scores.
 */
import { listPackages as listStrategy } from "../strategy/store.js";
import { listPackages as listCreative } from "../creative/store.js";
import { recentTopics } from "./store.js";
import type { DiversityGovernorResult } from "./types.js";

function normalizeTopic(topic: string): string {
  return topic
    .toLowerCase()
    .replace(/[^a-z0-9\s\u00c0-\u024f]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(topic: string): Set<string> {
  return new Set(normalizeTopic(topic).split(" ").filter((t) => t.length > 2));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

export class ContentDiversityGovernor {
  evaluate(topic: string, niche = "general"): DiversityGovernorResult {
    const needle = normalizeTopic(topic || "");
    if (!needle) {
      return {
        decision: "block",
        topic: topic || "",
        niche,
        duplicateOf: null,
        recentCount: 0,
        honestyNote: "Empty topic — diversity governor blocks planning slot",
        evidence: [
          { source: "contentDiversityGovernor", detail: "empty topic", status: "VERIFIED" },
        ],
        fabricatedMetrics: false,
      };
    }

    const recent = [
      ...recentTopics(30),
      ...listStrategy(20).map((p) => (p as { topic?: string }).topic || ""),
      ...listCreative(20).map((p) => (p as { topic?: string }).topic || ""),
    ].filter(Boolean);

    const needleTokens = tokenSet(needle);
    let best: { topic: string; score: number } | null = null;
    for (const prev of recent) {
      const score = jaccard(needleTokens, tokenSet(prev));
      if (!best || score > best.score) best = { topic: prev, score };
      if (normalizeTopic(prev) === needle || score >= 0.85) {
        return {
          decision: "block",
          topic,
          niche,
          duplicateOf: prev,
          recentCount: recent.length,
          honestyNote: `Near-duplicate of recent topic (similarity=${score.toFixed(2)}) — blocked`,
          evidence: [
            {
              source: "contentDiversityGovernor",
              detail: `duplicateOf=${prev}; similarity=${score.toFixed(2)}`,
              status: "ESTIMATED",
            },
          ],
          fabricatedMetrics: false,
        };
      }
    }

    // Fix evidence status typing — use proper union
    const evidenceStatus =
      best && best.score >= 0.5 ? ("PARTIALLY_VERIFIED" as const) : ("VERIFIED" as const);

    return {
      decision: "allow",
      topic,
      niche,
      duplicateOf: null,
      recentCount: recent.length,
      honestyNote:
        best && best.score > 0
          ? `Topic accepted; closest prior similarity=${best.score.toFixed(2)} (not an engagement metric)`
          : "Topic accepted; no close prior matches in window",
      evidence: [
        {
          source: "contentDiversityGovernor",
          detail: `recentCount=${recent.length}; closest=${best?.score?.toFixed(2) ?? "n/a"}`,
          status: evidenceStatus,
        },
      ],
      fabricatedMetrics: false,
    };
  }
}

export const contentDiversityGovernor = new ContentDiversityGovernor();
