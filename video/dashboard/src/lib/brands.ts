/** Client types + helpers for channel brand packs. */

export type BrandHookStyle = "xam_mo" | "doi_lap" | "tu_thu" | "cau_hoi" | "list_nhanh";

export type BrandSummary = {
  id: string;
  displayName: string;
  language: string;
  tagline: string;
  visualStyleHint: string;
  nicheCount: number;
  hookCount: number;
  scriptTemplateCount: number;
};

export type BrandNiche = {
  id: string;
  labelVi: string;
  audience: string;
  sampleTopics: string[];
};

export type BrandHook = {
  style: BrandHookStyle | string;
  templateVi: string;
  example: string;
};

export type BrandScriptTemplate = {
  id: string;
  nameVi: string;
  beats: string[];
  skeletonVi: string;
  preferStyle: string;
};

export type ChannelBrand = {
  id: string;
  displayName: string;
  language: string;
  tagline: string;
  tone: {
    voice: string[];
    do: string[];
    dont: string[];
    energy: string;
  };
  visualStyleHint: string;
  niches: BrandNiche[];
  hooks: BrandHook[];
  scriptTemplates: BrandScriptTemplate[];
  ctaBank: string[];
  hashtagMix: string[];
};

export type BrandPreference = {
  brandId: string;
  nicheId: string | null;
  hookStyle: string | null;
  scriptTemplateId: string | null;
  updatedAt: string;
};

export type BrandPick = {
  brandId: string;
  nicheId: string;
  hookStyle: string;
  scriptTemplateId: string;
};

export async function fetchBrandSummaries(): Promise<BrandSummary[]> {
  const res = await fetch("/api/brands");
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return (data.brands || []) as BrandSummary[];
}

export async function fetchBrand(id: string): Promise<ChannelBrand> {
  const res = await fetch(`/api/brands/${encodeURIComponent(id)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data.brand as ChannelBrand;
}

export async function fetchBrandPreference(): Promise<{
  preference: BrandPreference;
  brand: ChannelBrand | null;
}> {
  const res = await fetch("/api/settings/brand");
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data as { preference: BrandPreference; brand: ChannelBrand | null };
}

export async function saveBrandPreference(pick: Partial<BrandPick>): Promise<{
  preference: BrandPreference;
  brand: ChannelBrand | null;
}> {
  const res = await fetch("/api/settings/brand", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pick),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data as { preference: BrandPreference; brand: ChannelBrand | null };
}

export function defaultPickFromBrand(brand: ChannelBrand, pref?: BrandPreference | null): BrandPick {
  return {
    brandId: brand.id,
    nicheId: pref?.nicheId || brand.niches[0]?.id || "",
    hookStyle: pref?.hookStyle || brand.hooks[0]?.style || "",
    scriptTemplateId: pref?.scriptTemplateId || brand.scriptTemplates[0]?.id || "",
  };
}
