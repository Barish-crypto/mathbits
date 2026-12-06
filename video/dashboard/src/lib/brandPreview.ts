/** Pure brand preview lines for Create/Settings multi-brand select. */

export type BrandPreviewInput = {
  id: string;
  displayName: string;
  tagline?: string;
  visualStyleHint?: string;
  language?: string;
  niches?: unknown[];
  hooks?: unknown[];
  scriptTemplates?: unknown[];
  nicheCount?: number;
  hookCount?: number;
  scriptTemplateCount?: number;
};

export type BrandPreviewView = {
  title: string;
  tagline: string;
  visual: string;
  language: string;
  counts: string;
};

function countOrLen(
  explicit: number | undefined,
  list: unknown[] | undefined
): number {
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit >= 0) {
    return Math.floor(explicit);
  }
  return Array.isArray(list) ? list.length : 0;
}

export function brandPreview(b: BrandPreviewInput | null | undefined): BrandPreviewView | null {
  if (!b?.id) return null;
  const niches = countOrLen(b.nicheCount, b.niches);
  const hooks = countOrLen(b.hookCount, b.hooks);
  const templates = countOrLen(b.scriptTemplateCount, b.scriptTemplates);
  return {
    title: b.displayName || b.id,
    tagline: (b.tagline || "").trim() || "—",
    visual: (b.visualStyleHint || "").trim() || "—",
    language: (b.language || "—").trim(),
    counts: `${niches} niches · ${hooks} hooks · ${templates} templates`,
  };
}
