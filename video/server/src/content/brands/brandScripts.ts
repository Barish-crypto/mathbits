/**
 * Apply channel brand pack templates onto multi-script variants (VI).
 */
import type { ScriptStyle, ScriptVariant } from "../types.js";
import { nicheSpokenFacts } from "../nicheFacts.js";
import { shortTopicLabel } from "../researchSanitize.js";
import { parseBrandHintTokens } from "./registry.js";
import { XAM_NHUNG_CO_TAM, isXamBrandHint, renderXamHook } from "./xamNhungCoTam.js";
import type { BrandHookStyle } from "./types.js";

function wc(s: string): number {
  return (s || "").trim().split(/\s+/).filter(Boolean).length;
}

function joinScript(hook: string, body: string, cta: string): string {
  return [hook, body, cta].map((x) => x.trim()).filter(Boolean).join(" ");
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

  const label = shortTopicLabel(opts.topic, 8);
  const bank = nicheSpokenFacts(opts.topic, opts.language);
  const tipA = (opts.claims && opts.claims[0]) || bank[0] || `${label}: thử một bước nhỏ trong 2 phút.`;
  const tipB =
    (opts.claims && opts.claims[1]) ||
    bank[1] ||
    `Ghi lại kết quả sau vài lần thử ngắn thay vì nhồi hết lý thuyết.`;
  const cta = XAM_NHUNG_CO_TAM.ctaBank[0]!;
  const preferredIdx = hookStyleIndex(preferredHook);

  const specs: Array<{ style: ScriptStyle; label: string; hookIdx: number; body: string }> = [
    {
      style: "curiosity",
      label: "A · Xàm mở",
      hookIdx: 0,
      body: `Thật ra không cần kế hoạch 10 bước. Chỉ cần: ${tipA} Ví dụ nhỏ: ${tipB}`,
    },
    {
      style: "storytelling",
      label: "B · Tự thú",
      hookIdx: 2,
      body: `Mình đổi cách: ${tipA} Sau vài lần thử ngắn, ${tipB}`,
    },
    {
      style: "educational",
      label: "C · Hai ý",
      hookIdx: 4,
      body: `Một (hơi xàm nhưng thật): ${tipA} Hai (có tâm): ${tipB}`,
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
    const hook = renderXamHook(label, s.hookIdx);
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
