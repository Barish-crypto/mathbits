/**
 * CompetitorIntelligenceEngine — local gap heuristics only ($0).
 * No live scrape / paid social APIs. Signals labeled HYPOTHESIS or INSUFFICIENT_EVIDENCE.
 */
import { createHash } from "node:crypto";
import type { CompetitorSignal, DiscoveredTrend, ResearchDepth } from "./types.js";

function idFor(s: string): string {
  return createHash("sha1").update(s).digest("hex").slice(0, 10);
}

export class CompetitorIntelligenceEngine {
  analyze(input: {
    topic: string;
    language?: string;
    depth?: ResearchDepth;
    trends?: DiscoveredTrend[];
  }): CompetitorSignal[] {
    const depth = input.depth || "STANDARD";
    if (depth === "QUICK") {
      return [
        {
          id: idFor(`none:${input.topic}`),
          angle: "skipped_at_quick_depth",
          gap: "Competitor scan skipped at QUICK depth",
          status: "UNAVAILABLE",
          sources: [],
          note: "Set researchDepth=STANDARD or DEEP for local gap hypotheses (still no live scrape).",
        },
      ];
    }

    const vi = (input.language || "en").toLowerCase().startsWith("vi");
    const seed = (input.topic || "").trim() || "topic";
    const trends = input.trends || [];

    const gaps: CompetitorSignal[] = [
      {
        id: idFor(`beginner:${seed}`),
        angle: vi ? `${seed} cho người mới` : `${seed} for beginners`,
        gap: vi
          ? "Nhiều góc chung chung; thiếu khung beginner 20s"
          : "Crowded generic angles; beginner 20s frame under-served (hypothesis)",
        status: "HYPOTHESIS",
        sources: ["local_gap_heuristic"],
        note: "Not scraped from competitors — editorial gap hypothesis only.",
      },
      {
        id: idFor(`myth:${seed}`),
        angle: vi ? `Sai lầm về ${seed}` : `Myths about ${seed}`,
        gap: vi
          ? "Ít nội dung myth-busting có 1 CTA rõ"
          : "Few myth-bust pieces with one clear CTA (hypothesis)",
        status: "HYPOTHESIS",
        sources: ["local_gap_heuristic"],
        note: "No live competitor corpus — INSUFFICIENT for verified competitive claims.",
      },
    ];

    if (depth === "DEEP") {
      gaps.push({
        id: idFor(`compare:${seed}`),
        angle: vi ? `${seed}: khi nào đáng / không đáng` : `${seed}: when worth it / not`,
        gap: vi
          ? "Thiếu decision-frame trung thực (không hype)"
          : "Honest decision-frame under-served vs hype reviews (hypothesis)",
        status: "INSUFFICIENT_EVIDENCE",
        sources: ["local_gap_heuristic"],
        note: "Would need a verified competitor sample — unavailable at $0.",
      });
      if (trends.length) {
        gaps.push({
          id: idFor(`overlap:${trends[0]!.id}`),
          angle: trends[0]!.angle,
          gap: vi
            ? "Góc đã có trong bank — tránh trùng lặp máy móc"
            : "Angle already in local bank — avoid mechanical duplicates",
          status: "PARTIALLY_VERIFIED",
          sources: ["strategy_trend_set"],
          note: "Overlap checked against this package's discovered trends only.",
        });
      }
    }

    return gaps;
  }
}
