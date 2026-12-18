/**
 * M8.11 — Nguồn hình từng scene (procedural / licensed_stock / generated)
 * cho provenance + caption credit.
 *
 * Contract scene.visual.asset (phần 1) do sidecar Openverse
 * (video/tools/asset_fetch) hoặc renderer ghi vào DesignPlan. Module này chỉ
 * ĐỌC phòng thủ (unknown) để tóm tắt cho quality_and_provenance.json,
 * post_ready.txt và dashboard — không sửa designPlan.ts/qaReport.ts/renderer,
 * không thêm runtime dependency, không gọi mạng.
 *
 * Trung thực: scene chưa có asset được báo là procedural kèm lý do
 * "chưa có asset" thay vì im lặng; stock thiếu attribution/license bị đánh
 * dấu creditMissing để Abigail duyệt trước đăng, không tự bịa credit.
 */

export type VisualAssetSource = "procedural" | "licensed_stock" | "generated";

export interface SceneVisualAssetSummary {
  sceneIndex: number;
  source: VisualAssetSource;
  /** Đường dẫn file cache cục bộ (stock/generated), null nếu procedural. */
  path: string | null;
  url: string | null;
  license: string | null;
  licenseUrl: string | null;
  attribution: string | null;
  sourceUrl: string | null;
  title: string | null;
  creator: string | null;
  mechanismElements: string[];
  /** Lý do giữ procedural (sidecar ghi), null khi đã có stock/generated. */
  reason: string | null;
  /** Stock mà thiếu attribution/license — phải bổ sung trước khi đăng. */
  creditMissing: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    : [];
}

/** Tóm tắt nguồn hình từng scene từ DesignPlan (chấp nhận unknown/null). */
export function summarizeVisualAssets(designPlan: unknown): SceneVisualAssetSummary[] {
  const plan = asRecord(designPlan);
  const scenes = Array.isArray(plan?.scenes) ? plan.scenes : [];
  return scenes.map((rawScene, position) => {
    const scene = asRecord(rawScene) ?? {};
    const visual = asRecord(scene.visual) ?? {};
    const asset = asRecord(visual.asset);
    const mechanism = asRecord(visual.mechanism);
    const rawSource = asString(asset?.source);
    const source: VisualAssetSource =
      rawSource === "licensed_stock" || rawSource === "generated"
        ? rawSource
        : "procedural";
    const attribution = asString(asset?.attribution);
    const license = asString(asset?.license);
    return {
      sceneIndex:
        typeof scene.sceneIndex === "number" ? scene.sceneIndex : position,
      source,
      path: asString(asset?.path),
      url: asString(asset?.url),
      license,
      licenseUrl: asString(asset?.licenseUrl),
      attribution,
      sourceUrl: asString(asset?.sourceUrl),
      title: asString(asset?.title),
      creator: asString(asset?.creator),
      mechanismElements: asStringArray(asset?.mechanismElements).length
        ? asStringArray(asset?.mechanismElements)
        : asStringArray(mechanism?.elements),
      reason:
        source === "procedural"
          ? asString(asset?.reason) ??
            (asset ? "giữ procedural" : "chưa có asset — hình procedural của renderer")
          : null,
      creditMissing:
        source === "licensed_stock" && (!attribution || !license),
    };
  });
}

/**
 * Dòng credit stock để dán vào caption khi đăng (khử trùng lặp theo
 * attribution). Chỉ stock có attribution thật mới có dòng credit — thiếu thì
 * không bịa, provenance/dashboard đã đánh dấu creditMissing.
 */
export function visualAssetCreditLines(
  summaries: SceneVisualAssetSummary[]
): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const summary of summaries) {
    if (summary.source !== "licensed_stock" || !summary.attribution) continue;
    if (seen.has(summary.attribution)) continue;
    seen.add(summary.attribution);
    lines.push(summary.attribution);
  }
  return lines;
}
