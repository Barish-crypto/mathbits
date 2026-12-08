/**
 * Offline-first provider router. FreeLLM enrichment is optional and never required.
 */
import { freeAgentChat } from "../agents/freeLlmAssist.js";

export async function maybeEnrichExplanation(opts: {
  topic: string;
  level: number;
  baseText: string;
  allowLive?: boolean;
}): Promise<{ text: string; offline: boolean; enriched: boolean }> {
  if (!opts.allowLive || process.env.TEACHER_LIVE === "0") {
    return { text: opts.baseText, offline: true, enriched: false };
  }
  try {
    const live = await freeAgentChat(
      `Improve clarity of this level-${opts.level} teaching draft about ${opts.topic}. Do NOT invent citations, DOIs, or facts. Keep uncertainty labels. Draft:\n${opts.baseText.slice(0, 2500)}`,
      { label: "TeacherEnrich" }
    );
    const text = String(live?.content || "").trim();
    if (text.length < 40) return { text: opts.baseText, offline: false, enriched: false };
    return {
      text: `${text}\n\n[AI enrichment — still not independent scientific evidence]`,
      offline: false,
      enriched: true,
    };
  } catch {
    return { text: opts.baseText, offline: true, enriched: false };
  }
}
