/**
 * RequestUnderstanding — parse User Brief into structured UnderstoodRequest.
 * Owned functionally by ManagerAgent. Never invents engagement metrics.
 */
import type { EvidenceRef, UnderstoodRequest, UserBrief } from "./types.js";

function clampInt(n: unknown, fallback: number, min: number, max: number): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(v)));
}

function clampSec(n: unknown, fallback: number): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v) || v <= 0) return fallback;
  return Math.max(8, Math.min(180, Math.round(v)));
}

export class RequestUnderstanding {
  understand(brief: UserBrief): UnderstoodRequest {
    const topic = String(brief.topic || "").trim();
    if (!topic) {
      throw new Error("User brief topic is required");
    }

    const language = String(brief.language || "en").trim().toLowerCase() || "en";
    const niche = String(brief.niche || "general").trim() || "general";
    const goal = String(brief.goal || "produce_verified_short").trim() || "produce_verified_short";
    const episodeCount = clampInt(brief.count, 1, 1, 20);
    const durationTargetSec = clampSec(brief.durationTargetSec, 30);
    const seriesTitle = brief.seriesTitle ? String(brief.seriesTitle).trim() : null;

    const evidence: EvidenceRef[] = [
      {
        source: "user_brief",
        detail: `topic=${topic}; niche=${niche}; goal=${goal}; count=${episodeCount}`,
        status: "VERIFIED",
        at: new Date().toISOString(),
      },
    ];
    if (brief.notes) {
      evidence.push({
        source: "user_brief.notes",
        detail: String(brief.notes).slice(0, 240),
        status: "VERIFIED",
        at: new Date().toISOString(),
      });
    }

    let confidence = 0.7;
    if (brief.niche) confidence += 0.1;
    if (brief.goal) confidence += 0.1;
    if (brief.durationTargetSec) confidence += 0.05;
    confidence = Math.min(0.95, confidence);

    return {
      brief: {
        topic,
        niche,
        goal,
        count: episodeCount,
        language,
        durationTargetSec,
        seriesTitle: seriesTitle || undefined,
        notes: brief.notes ? String(brief.notes) : undefined,
      },
      normalizedTopic: topic,
      language,
      goal,
      niche,
      episodeCount,
      durationTargetSec,
      seriesTitle,
      confidence,
      evidence,
      spendCents: 0,
    };
  }
}
