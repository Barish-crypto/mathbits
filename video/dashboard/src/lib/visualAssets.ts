/**
 * Nguồn hình từng scene (procedural / licensed_stock / generated) cho
 * dashboard M8.11 — đọc scene.visual.asset từ DesignPlan trong status payload
 * (server trả nguyên job). Credit stock hiện rõ để Abigail duyệt trước đăng;
 * stock thiếu attribution/license bị đánh dấu, không tự bịa credit.
 */

export type VisualAssetSource = "procedural" | "licensed_stock" | "generated";

export interface SceneVisualAssetLike {
  source?: string | null;
  path?: string | null;
  url?: string | null;
  license?: string | null;
  licenseUrl?: string | null;
  attribution?: string | null;
  sourceUrl?: string | null;
  title?: string | null;
  creator?: string | null;
  mechanismElements?: string[] | null;
  reason?: string | null;
}

export interface VisualAssetRow {
  sceneIndex: number;
  source: VisualAssetSource;
  /** Nhãn ngắn: "Stock có license" / "Procedural" / "Generated". */
  sourceLabel: string;
  license: string | null;
  attribution: string | null;
  sourceUrl: string | null;
  title: string | null;
  creator: string | null;
  reason: string | null;
  creditMissing: boolean;
}

const SOURCE_LABELS: Record<VisualAssetSource, string> = {
  procedural: "Procedural",
  licensed_stock: "Stock có license",
  generated: "Generated",
};

function clean(value: string | null | undefined): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function visualAssetRows(
  scenes:
    | Array<{
        sceneIndex: number;
        visual?: { asset?: SceneVisualAssetLike | null } | null;
      }>
    | null
    | undefined
): VisualAssetRow[] {
  if (!Array.isArray(scenes)) return [];
  return scenes.map((scene) => {
    const asset = scene.visual?.asset ?? null;
    const raw = clean(asset?.source);
    const source: VisualAssetSource =
      raw === "licensed_stock" || raw === "generated" ? raw : "procedural";
    const attribution = clean(asset?.attribution);
    const license = clean(asset?.license);
    return {
      sceneIndex: scene.sceneIndex,
      source,
      sourceLabel: SOURCE_LABELS[source],
      license,
      attribution,
      sourceUrl: clean(asset?.sourceUrl),
      title: clean(asset?.title),
      creator: clean(asset?.creator),
      reason:
        source === "procedural"
          ? clean(asset?.reason) ??
            (asset ? "giữ procedural" : "chưa có asset — hình procedural của renderer")
          : null,
      creditMissing: source === "licensed_stock" && (!attribution || !license),
    };
  });
}

/** Có scene stock nào cần duyệt credit trước đăng không. */
export function hasLicensedStock(rows: VisualAssetRow[]): boolean {
  return rows.some((row) => row.source === "licensed_stock");
}
