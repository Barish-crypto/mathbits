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

export function brandPreview(b: BrandPreviewInput | null | undefined): BrandPreviewView | null {
  if (!b?.id) return null;
  const niches = b.nicheCount ?? b.niches?.length ?? 0;
  const hooks = b.hookCount ?? b.hooks?.length ?? 0;
  const templates = b.scriptTemplateCount ?? b.scriptTemplates?.length ?? 0;
  return {
    title: b.displayName || b.id,
    tagline: (b.tagline || "").trim() || "—",
    visual: (b.visualStyleHint || "").trim() || "—",
    language: (b.language || "—").trim(),
    counts: `${niches} niches · ${hooks} hooks · ${templates} templates`,
  };
}
