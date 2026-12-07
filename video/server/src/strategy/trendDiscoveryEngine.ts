/**
 * TrendDiscoveryEngine — local + optional FreeLLM angles.
 * Owned functionally by TrendHunterAgent. Never fabricates views/%.
 */
import { createHash } from "node:crypto";
import type { DiscoveredTrend, EvidenceStatus, ResearchDepth } from "./types.js";

function norm(s: string): string {
  return (s || "").toLowerCase().trim();
}

function idFor(topic: string, angle: string): string {
  return createHash("sha1").update(`${norm(topic)}|${norm(angle)}`).digest("hex").slice(0, 10);
}

function localAngles(seed: string, language: string, depth: ResearchDepth): DiscoveredTrend[] {
  const vi = language.toLowerCase().startsWith("vi");
  const bank = vi
    ? [
        {
          angle: `3 điều ít ai nói về ${seed}`,
          hookStyle: "list",
          whyNow: "Góc list dễ sản xuất faceless, không cần số liệu trend sống",
        },
        {
          angle: `${seed}: sai lầm phổ biến cần tránh`,
          hookStyle: "myth",
          whyNow: "Myth-busting giữ người xem khi seed còn chung chung",
        },
        {
          angle: `Giải thích ${seed} trong 20 giây`,
          hookStyle: "curiosity",
          whyNow: "Khung thời gian ngắn khớp free-produce duration",
        },
        {
          angle: `${seed} cho người mới bắt đầu`,
          hookStyle: "educational",
          whyNow: "Audience beginner — góc evergreen local",
        },
        {
          angle: `Khi nào ${seed} thực sự đáng dùng`,
          hookStyle: "decision",
          whyNow: "Decision frame — không cần competitor scrape",
        },
      ]
    : [
        {
          angle: `3 underrated truths about ${seed}`,
          hookStyle: "list",
          whyNow: "List frame is producible without live trend APIs",
        },
        {
          angle: `${seed}: the common mistake to avoid`,
          hookStyle: "myth",
          whyNow: "Myth-busting works when seed is generic",
        },
        {
          angle: `Explain ${seed} in 20 seconds`,
          hookStyle: "curiosity",
          whyNow: "Short duration matches free-produce targets",
        },
        {
          angle: `${seed} for absolute beginners`,
          hookStyle: "educational",
          whyNow: "Beginner evergreen angle from local bank",
        },
        {
          angle: `When ${seed} is actually worth it`,
          hookStyle: "decision",
          whyNow: "Decision frame — no competitor scrape required",
        },
      ];

  const take = depth === "QUICK" ? 2 : depth === "DEEP" ? 5 : 3;
  return bank.slice(0, take).map((row, i) => ({
    id: idFor(seed, row.angle),
    topic: seed,
    angle: row.angle,
    hookStyle: row.hookStyle,
    whyNow: row.whyNow,
    confidence: 0.72 - i * 0.02,
    status: "HYPOTHESIS" as EvidenceStatus,
    sources: ["local_angle_bank"],
    engagementMetrics: null,
  }));
}

export class TrendDiscoveryEngine {
  /**
   * Discover angles. FreeLLM enrichment is optional and gated — failures fall back to local bank.
   * Any FreeLLM result is labeled ESTIMATED/HYPOTHESIS, never VERIFIED trend stats.
   */
  async discover(input: {
    topic: string;
    language?: string;
    depth?: ResearchDepth;
    /** Pre-seeded angles from TrendHunterAgent when available. */
    hunterTrends?: Array<{
      topic?: string;
      source?: string;
      confidence?: number;
      metadata?: Record<string, unknown>;
    }>;
    allowFreeLlm?: boolean;
  }): Promise<DiscoveredTrend[]> {
    const topic = (input.topic || "").trim() || "untitled topic";
    const language = (input.language || "en").trim() || "en";
    const depth = input.depth || "STANDARD";
    const local = localAngles(topic, language, depth);

    const fromHunter: DiscoveredTrend[] = [];
    (input.hunterTrends || []).forEach((t, i) => {
      const angle = String(t.topic || "").trim();
      if (!angle) return;
      const meta = t.metadata || {};
      const source = String(t.source || "trend_hunter");
      const status: EvidenceStatus =
        source === "seed_topic" || source === "local_angle_bank"
          ? "HYPOTHESIS"
          : source.includes("freellm")
            ? "ESTIMATED"
            : "PARTIALLY_VERIFIED";
      fromHunter.push({
        id: idFor(topic, angle),
        topic,
        angle,
        hookStyle: String(meta.hookStyle || "curiosity"),
        whyNow: String(meta.whyNow || "TrendHunterAgent angle"),
        confidence:
          typeof t.confidence === "number" && Number.isFinite(t.confidence)
            ? Math.max(0, Math.min(1, t.confidence))
            : 0.7 - i * 0.02,
        status,
        sources: [source],
        engagementMetrics: null,
      });
    });

    let merged = [...fromHunter];
    for (const row of local) {
      if (!merged.some((m) => m.angle.toLowerCase() === row.angle.toLowerCase())) {
        merged.push(row);
      }
    }

    if (input.allowFreeLlm && depth !== "QUICK") {
      try {
        const { freeAgentChat, extractJson } = await import("../agents/freeLlmAssist.js");
        const vi = language.toLowerCase().startsWith("vi");
        const prompt = vi
          ? `Đề xuất ${depth === "DEEP" ? 4 : 3} góc content faceless cho: "${topic}".
JSON: {"trends":[{"angle":"...","hookStyle":"list|myth|curiosity","whyNow":"...","confidence":0.7}]}
CẤM bịa % trend, view, like, engagement.`
          : `Suggest ${depth === "DEEP" ? 4 : 3} faceless content angles for: "${topic}".
JSON: {"trends":[{"angle":"...","hookStyle":"list|myth|curiosity","whyNow":"...","confidence":0.7}]}
Do NOT invent trend %, views, likes, or engagement.`;
        const live = await freeAgentChat(prompt, { label: "TrendDiscoveryEngine", requireJson: true });
        if (live) {
          const parsed = extractJson<{
            trends?: Array<{ angle?: string; hookStyle?: string; whyNow?: string; confidence?: number }>;
          }>(live.content);
          for (const t of parsed?.trends || []) {
            const angle = String(t.angle || "").trim();
            if (!angle) continue;
            if (merged.some((m) => m.angle.toLowerCase() === angle.toLowerCase())) continue;
            merged.push({
              id: idFor(topic, angle),
              topic,
              angle,
              hookStyle: String(t.hookStyle || "curiosity"),
              whyNow: String(t.whyNow || "FreeLLM angle (unverified)"),
              confidence:
                typeof t.confidence === "number" && Number.isFinite(t.confidence)
                  ? Math.max(0, Math.min(1, t.confidence))
                  : 0.68,
              status: "ESTIMATED",
              sources: ["freellmapi", live.provider || "freellm"],
              engagementMetrics: null,
            });
          }
        }
      } catch {
        /* local/hunter only */
      }
    }

    const cap = depth === "QUICK" ? 3 : depth === "DEEP" ? 8 : 5;
    return merged.slice(0, cap);
  }
}
