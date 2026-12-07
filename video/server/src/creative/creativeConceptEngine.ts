/**
 * CreativeConceptEngine — logline + visual thesis from brief.
 * Owned by ManagerAgent (concept) with TrendHunter seeds.
 */
import type { CreativeBrief, CreativeConcept } from "./types.js";

export class CreativeConceptEngine {
  build(brief: CreativeBrief): CreativeConcept {
    const vi = brief.language.toLowerCase().startsWith("vi");
    const topic = brief.topic;

    const byGenre: Record<string, Omit<CreativeConcept, "genre" | "confidence" | "source">> = {
      educational: {
        title: vi ? `1 mẹo rõ về ${topic}` : `One clear tip on ${topic}`,
        logline: vi
          ? `Hook nỗi đau → 1 quy tắc → ví dụ 10 giây → CTA đo được.`
          : `Pain hook → one rule → 10s example → measurable CTA.`,
        visualThesis: vi
          ? `Cận tay/vật thể → cắt rộng ngữ cảnh → demo trung cảnh → CTA sạch.`
          : `CU object/hands → wide context → medium demo → clean CTA.`,
        emotionalArc: "curiosity → clarity → confidence",
        uniqueHook: vi
          ? `Đừng học hết ${topic} — làm đúng 1 bước hôm nay.`
          : `Don't learn all of ${topic} — do one step today.`,
      },
      futuristic: {
        title: vi ? `${topic}: tương lai gần, hành động nhỏ` : `${topic}: near-future, small action`,
        logline: vi
          ? `Mở bằng hình ảnh tương lai → hạ cánh bằng bước thực tế hôm nay.`
          : `Open on a future image → land on a practical step today.`,
        visualThesis: "cool key light subject → orbit/dolly reveal → grounded CTA card",
        emotionalArc: "awe → orientation → agency",
        uniqueHook: vi
          ? `${topic} không chờ bạn sẵn sàng — bắt đầu với 1 thói quen 2 phút.`
          : `${topic} won't wait — start with a 2-minute habit.`,
      },
      nature: {
        title: vi ? `Quan sát ${topic}` : `Observe ${topic}`,
        logline: vi
          ? `Mở bằng không gian thiên nhiên → insight sinh học/thói quen → CTA nhẹ.`
          : `Open on natural space → biological/habit insight → soft CTA.`,
        visualThesis: "wide nature plate → detail insert → calm medium → soft end card",
        emotionalArc: "calm → wonder → resolve",
        uniqueHook: vi
          ? `Thiên nhiên đã giải ${topic} trước bạn — hãy bắt chước nhịp của nó.`
          : `Nature solved ${topic} first — copy its rhythm.`,
      },
      product: {
        title: vi ? `Demo ${topic} trong 20 giây` : `Demo ${topic} in 20s`,
        logline: vi
          ? `Hero sản phẩm → 1 lợi ích → 1 cách dùng → CTA rõ.`
          : `Hero product → one benefit → one use → clear CTA.`,
        visualThesis: "hero still → orbit/dolly detail → use-case medium → CTA",
        emotionalArc: "interest → proof → desire-to-try",
        uniqueHook: vi
          ? `Nếu chỉ nhớ 1 điều về ${topic}: dùng nó cho việc X.`
          : `If you remember one thing about ${topic}: use it for X.`,
      },
      general: {
        title: vi ? `Câu chuyện ngắn: ${topic}` : `Short story: ${topic}`,
        logline: vi
          ? `Hook cụ thể → ngữ cảnh → mẹo → CTA.`
          : `Concrete hook → context → tip → CTA.`,
        visualThesis: "hook CU → context wide → tip medium → CTA",
        emotionalArc: "hook → build → payoff",
        uniqueHook: topic.slice(0, 80),
      },
    };

    const base = byGenre[brief.genre] || byGenre.general;
    return {
      ...base,
      genre: brief.genre,
      confidence: 0.72,
      source: "deterministic",
    };
  }
}
