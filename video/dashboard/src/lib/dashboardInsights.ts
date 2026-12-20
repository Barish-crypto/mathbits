/**
 * Pure helpers for the M8.11 dashboard upgrade (lane 17).
 * No React, no fetch: chart-ready transforms, diacritic-insensitive
 * catalog search, and adaptive polling backoff. Kept isolated so the
 * monolith component can adopt them incrementally.
 */

export interface QaPoint {
  label: string;
  score: number;
  max: number;
  /** 0..1 fraction for bar/sparkline rendering. */
  fraction: number;
  tone: "ok" | "warn" | "danger";
}

export function qaDimensionPoints(
  dimensions: ReadonlyArray<{ label: string; score: number; maxScore: number }>,
): QaPoint[] {
  return dimensions.map((d) => {
    const max = d.maxScore > 0 ? d.maxScore : 1;
    const fraction = Math.min(1, Math.max(0, d.score / max));
    return {
      label: d.label,
      score: d.score,
      max: d.maxScore,
      fraction,
      tone: fraction >= 0.8 ? "ok" : fraction >= 0.6 ? "warn" : "danger",
    };
  });
}

export interface CreditsPoint {
  used: number;
  total: number;
  remaining: number;
  fractionUsed: number;
  tone: "ok" | "warn" | "danger";
}

export function creditsPoint(used: number, total: number): CreditsPoint {
  const safeTotal = Math.max(0, total);
  const safeUsed = Math.min(Math.max(0, used), safeTotal || Math.max(0, used));
  const fractionUsed = safeTotal > 0 ? safeUsed / safeTotal : 0;
  return {
    used: safeUsed,
    total: safeTotal,
    remaining: Math.max(0, safeTotal - safeUsed),
    fractionUsed,
    tone: fractionUsed >= 1 ? "danger" : fractionUsed >= 0.8 ? "warn" : "ok",
  };
}

/** Strip Vietnamese diacritics so "bang noi" matches "băng nổi". */
export function foldVi(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export interface CatalogTopic {
  id: string;
  title: string;
  subject?: string;
  format?: string;
  tags?: readonly string[];
}

export function filterCatalog<T extends CatalogTopic>(
  topics: readonly T[],
  query: string,
  subject?: string,
): T[] {
  const q = foldVi(query);
  const subj = subject ? foldVi(subject) : "";
  return topics.filter((t) => {
    if (subj && foldVi(t.subject ?? "") !== subj) return false;
    if (!q) return true;
    const haystack = foldVi([t.title, t.subject ?? "", t.format ?? "", ...(t.tags ?? [])].join(" "));
    return q.split(/\s+/).every((word) => haystack.includes(word));
  });
}

/**
 * Adaptive poll delay for job progress: fast while stages change,
 * backing off when nothing moved, capped so the UI never feels dead.
 * Replaces fixed 2s polling until SSE lands server-side.
 */
export function nextPollDelayMs(args: {
  unchangedPolls: number;
  stageChanged: boolean;
  baseMs?: number;
  maxMs?: number;
}): number {
  const base = args.baseMs ?? 1500;
  const max = args.maxMs ?? 10000;
  if (args.stageChanged) return base;
  const grown = base * 2 ** Math.min(Math.max(0, args.unchangedPolls), 4);
  return Math.min(max, grown);
}

export const DASHBOARD_SHORTCUTS = [
  { key: "c", action: "CREATE job mới" },
  { key: "/", action: "Tìm chủ đề trong catalog" },
  { key: "?", action: "Hiện phím tắt" },
  { key: "t", action: "Đổi giao diện sáng/tối" },
] as const;

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}
