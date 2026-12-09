/**
 * Apply channel brand pack templates onto multi-script variants (VI).
 */
import type { ScriptStyle, ScriptVariant } from "../types.js";
import { nicheSpokenFacts, orderFactsForTopic } from "../nicheFacts.js";
import { sentenceWasSpoken } from "../priorProductions.js";
import { hookTopicNoun } from "../researchSanitize.js";
import { parseBrandHintTokens } from "./registry.js";
import { XAM_NHUNG_CO_TAM, isXamBrandHint, renderXamHook } from "./xamNhungCoTam.js";
import type { BrandHookStyle } from "./types.js";

function wc(s: string): number {
  return (s || "").trim().split(/\s+/).filter(Boolean).length;
}

function joinScript(hook: string, body: string, cta: string): string {
  return [hook, body, cta].map((x) => x.trim()).filter(Boolean).join(" ");
}

function spokenCta(topic: string): string {
  if (/cafe|cà phê/i.test(topic)) return "Save lại trước khi gọi ly cafe tiếp theo.";
  if (/mua|sắm|chi tiêu|\bví\b/i.test(topic)) return "Save lại trước khi bấm mua.";
  if (/ngủ|thức khuya/i.test(topic)) return "Save lại trước khi thức khuya hôm nay.";
  if (/họp|inbox|zoom/i.test(topic)) return "Save lại trước cuộc họp sau.";
  if (
    /sort|search|big\s*o|hash|stack|queue|bfs|dfs|recursion|thuật toán|sắp xếp|độ phức tạp|algorithm/i.test(
      topic
    )
  ) {
    return "Follow MathBits để lấy clip thuật toán ngắn tiếp.";
  }
  return "Follow để nghe tip ngắn lần sau.";
}

function hookStyleIndex(style?: BrandHookStyle | null): number {
  if (!style) return 0;
  const idx = XAM_NHUNG_CO_TAM.hooks.findIndex((h) => h.style === style);
  return idx >= 0 ? idx : 0;
}

export function resolveBrandId(opts: {
  brandId?: string;
  styleHint?: string;
  category?: string;
}): string | null {
  if (opts.brandId === "xam-nhung-co-tam") return "xam-nhung-co-tam";
  const fromHint = parseBrandHintTokens(opts.styleHint).brandId;
  if (fromHint === "xam-nhung-co-tam") return "xam-nhung-co-tam";
  if (isXamBrandHint(opts.styleHint) || isXamBrandHint(opts.category)) {
    return "xam-nhung-co-tam";
  }
  return null;
}

/** Brand-flavored three scripts; falls back to empty when brand unknown. */
export function buildBrandAwareScripts(opts: {
  topic: string;
  language: string;
  brandId?: string;
  styleHint?: string;
  hookStyle?: BrandHookStyle | string;
  scriptTemplateId?: string;
  researchSummary?: string;
  claims?: string[];
  /** Voiceovers already produced — do not speak those sentences again. */
  priorScripts?: string[];
}): ScriptVariant[] {
  const brandId = resolveBrandId(opts);
  if (brandId !== "xam-nhung-co-tam") return [];
  if (!opts.language.toLowerCase().startsWith("vi")) return [];

  const tokens = parseBrandHintTokens(opts.styleHint);
  const preferredHook = (opts.hookStyle || tokens.hookStyle) as BrandHookStyle | null;
  const preferredTemplateId = opts.scriptTemplateId || tokens.scriptTemplateId || undefined;
  const preferredTpl = preferredTemplateId
    ? XAM_NHUNG_CO_TAM.scriptTemplates.find((t) => t.id === preferredTemplateId)
    : undefined;

  const priorScripts = (opts.priorScripts || []).map((s) => s.trim()).filter(Boolean);
  const hookShift = priorScripts.length % XAM_NHUNG_CO_TAM.hooks.length;
  const label = hookTopicNoun(
    opts.topic.replace(/^(tại sao|vì sao|làm sao|cách|how to|why)\s+/i, "").trim() || opts.topic,
    4
  );
  const bank = nicheSpokenFacts(opts.topic, opts.language).filter(
    (fact) => !sentenceWasSpoken(fact, priorScripts)
  );
  const rankedClaims = orderFactsForTopic(
    (opts.claims || []).map((c) => c.trim()).filter(Boolean),
    opts.topic
  ).filter((claim) => !sentenceWasSpoken(claim, priorScripts));
  const topicTokens = new Set(
    opts.topic
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length >= 3)
  );
  const onTopic = (s: string) => {
    const words = s.toLowerCase().split(/[^\p{L}\p{N}]+/u);
    return words.some((w) => w.length >= 3 && topicTokens.has(w));
  };
  const graphTopic = /\bbfs\b|\bdfs\b|đồ thị|do thi|\bgraph\b|traversal|duyệt/i.test(opts.topic);
  // Off-topic research claims must not bury the fact that actually names the subject.
  const tipA =
    (rankedClaims[0] && onTopic(rankedClaims[0]) ? rankedClaims[0] : "") ||
    bank[0] ||
    (graphTopic
      ? `${label}: BFS dùng hàng đợi FIFO (theo lớp); DFS dùng ngăn xếp LIFO (đi sâu) — cùng O(V+E).`
      : `${label}: nhớ 1 ý — độ phức tạp hoặc một bước chạy trên mảng nhỏ.`);
  const tipB =
    rankedClaims.find((c) => c !== tipA && onTopic(c)) ||
    bank.find((f) => f !== tipA && onTopic(f)) ||
    (graphTopic
      ? "Cùng đồ thị A–E: BFS thăm A B C D E; DFS thăm A B D E C."
      : "");
  const cta = spokenCta(opts.topic);
  const preferredIdx = hookStyleIndex(preferredHook);

  const specs: Array<{ style: ScriptStyle; label: string; hookIdx: number; body: string }> = [
    {
      style: "curiosity",
      label: "A · Xàm mở",
      hookIdx: 0,
      body: tipB ? `${tipA} ${tipB}` : tipA,
    },
    {
      style: "storytelling",
      label: "B · Tự thú",
      hookIdx: 2,
      body: tipB ? `${tipA} ${tipB}` : tipA,
    },
    {
      style: "educational",
      label: "C · Hai ý",
      hookIdx: 4,
      body: tipB ? `Một: ${tipA} Hai: ${tipB}` : tipA,
    },
  ];

  // Lock preferred hook onto the preferred template style (or first variant).
  const preferStyle = preferredTpl?.preferStyle || specs[0]!.style;
  for (const s of specs) {
    if (s.style === preferStyle) s.hookIdx = preferredIdx;
  }

  // If user locked a script template, put its preferStyle first in the list order
  // (selectStrongestScript can still re-rank; contentEngine also gets preferStyle).
  if (preferredTpl?.preferStyle) {
    specs.sort((a, b) => (a.style === preferredTpl.preferStyle ? -1 : b.style === preferredTpl.preferStyle ? 1 : 0));
  }

  return specs.map((s) => {
    const hook = renderXamHook(label, s.hookIdx + hookShift);
    const fullText = joinScript(hook, s.body, cta);
    return {
      style: s.style,
      label: s.label,
      hook,
      body: s.body,
      cta,
      fullText,
      wordCount: wc(fullText),
    };
  });
}
