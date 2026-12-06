/**
 * Persist default brand picks for Create / Settings (JSON under data/).
 */
import fs from "node:fs";
import path from "node:path";
import type { BrandHookStyle } from "./types.js";
import { getBrandPack } from "./registry.js";

export interface BrandPreference {
  brandId: string;
  nicheId: string | null;
  hookStyle: BrandHookStyle | null;
  scriptTemplateId: string | null;
  updatedAt: string;
}

const DEFAULT_PREF: BrandPreference = {
  brandId: "xam-nhung-co-tam",
  nicheId: "tien-tui",
  hookStyle: "xam_mo",
  scriptTemplateId: "xam-lat-tip",
  updatedAt: new Date(0).toISOString(),
};

function settingsPath(dbPath?: string): string {
  // Keep next to DB when DATABASE_PATH is set; else server/data/
  if (dbPath) {
    return path.join(path.dirname(path.resolve(dbPath)), "brand_settings.json");
  }
  const fromEnv = process.env.DATABASE_PATH;
  if (fromEnv) {
    return path.join(path.dirname(path.resolve(fromEnv)), "brand_settings.json");
  }
  return path.resolve(process.cwd(), "data", "brand_settings.json");
}

export function readBrandPreference(dbPath?: string): BrandPreference {
  const file = settingsPath(dbPath);
  try {
    if (!fs.existsSync(file)) return { ...DEFAULT_PREF };
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<BrandPreference>;
    const brandId = String(raw.brandId || DEFAULT_PREF.brandId);
    const pack = getBrandPack(brandId);
    if (!pack) return { ...DEFAULT_PREF };
    const nicheId =
      raw.nicheId && pack.niches.some((n) => n.id === raw.nicheId) ? raw.nicheId : pack.niches[0]?.id || null;
    const hookStyle =
      raw.hookStyle && pack.hooks.some((h) => h.style === raw.hookStyle)
        ? (raw.hookStyle as BrandHookStyle)
        : pack.hooks[0]?.style || null;
    const scriptTemplateId =
      raw.scriptTemplateId && pack.scriptTemplates.some((t) => t.id === raw.scriptTemplateId)
        ? raw.scriptTemplateId
        : pack.scriptTemplates[0]?.id || null;
    return {
      brandId: pack.id,
      nicheId,
      hookStyle,
      scriptTemplateId,
      updatedAt: String(raw.updatedAt || new Date().toISOString()),
    };
  } catch {
    return { ...DEFAULT_PREF };
  }
}

export function writeBrandPreference(
  input: {
    brandId?: string;
    nicheId?: string | null;
    hookStyle?: string | null;
    scriptTemplateId?: string | null;
  },
  dbPath?: string
): BrandPreference {
  const brandId = String(input.brandId || DEFAULT_PREF.brandId);
  const pack = getBrandPack(brandId);
  if (!pack) {
    throw new Error(`Unknown brandId: ${brandId}`);
  }
  const nicheId =
    input.nicheId && pack.niches.some((n) => n.id === input.nicheId)
      ? input.nicheId
      : input.nicheId === null
        ? null
        : pack.niches[0]?.id || null;
  const hookStyle =
    input.hookStyle && pack.hooks.some((h) => h.style === input.hookStyle)
      ? (input.hookStyle as BrandHookStyle)
      : input.hookStyle === null
        ? null
        : pack.hooks[0]?.style || null;
  const scriptTemplateId =
    input.scriptTemplateId && pack.scriptTemplates.some((t) => t.id === input.scriptTemplateId)
      ? input.scriptTemplateId
      : input.scriptTemplateId === null
        ? null
        : pack.scriptTemplates[0]?.id || null;

  const pref: BrandPreference = {
    brandId: pack.id,
    nicheId,
    hookStyle,
    scriptTemplateId,
    updatedAt: new Date().toISOString(),
  };
  const file = settingsPath(dbPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(pref, null, 2), "utf8");
  return pref;
}
