/** Channel brand pack — tone, niches, hooks, VI script templates. */

export type BrandHookStyle = "xam_mo" | "doi_lap" | "tu_thu" | "cau_hoi" | "list_nhanh";

export interface BrandNiche {
  id: string;
  labelVi: string;
  audience: string;
  sampleTopics: string[];
}

export interface BrandHookTemplate {
  style: BrandHookStyle;
  /** `{topic}` / `{label}` placeholders */
  templateVi: string;
  example: string;
}

export interface BrandScriptTemplate {
  id: string;
  nameVi: string;
  /** Beat roles for ~60s faceless */
  beats: Array<"hook_xam" | "doi_lap" | "tip_that" | "vi_du" | "cta_am">;
  /** Full spoken skeleton with placeholders */
  skeletonVi: string;
  preferStyle: "curiosity" | "storytelling" | "educational";
}

export interface ChannelBrandPack {
  id: string;
  displayName: string;
  language: "vi";
  tagline: string;
  tone: {
    voice: string[];
    do: string[];
    dont: string[];
    energy: string;
  };
  visualStyleHint: string;
  niches: BrandNiche[];
  hooks: BrandHookTemplate[];
  scriptTemplates: BrandScriptTemplate[];
  ctaBank: string[];
  hashtagMix: string[];
}
