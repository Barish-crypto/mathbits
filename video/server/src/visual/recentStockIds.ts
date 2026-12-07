/**
 * Cross-job recent stock photo exclusion — reduces identical clip reuse across
 * consecutive free produces (VP-90). Persists a small ring buffer under data/.
 */
import fs from "node:fs";
import path from "node:path";

const DEFAULT_MAX = 48;

export function recentStockIdsPath(dataDir?: string): string {
  const base =
    dataDir ||
    process.env.REEL_DATA_DIR ||
    path.resolve(process.cwd(), "data");
  return path.join(base, "recent_stock_ids.json");
}

export function loadRecentStockIds(opts?: {
  dataDir?: string;
  max?: number;
}): Set<string> {
  const file = recentStockIdsPath(opts?.dataDir);
  const max =
    typeof opts?.max === "number" && Number.isFinite(opts.max) && opts.max > 0
      ? Math.floor(opts.max)
      : DEFAULT_MAX;
  try {
    if (!fs.existsSync(file)) return new Set();
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as { ids?: unknown };
    const ids = Array.isArray(raw.ids)
      ? raw.ids.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    return new Set(ids.slice(-max));
  } catch {
    return new Set();
  }
}

export function rememberStockIds(
  ids: Iterable<string>,
  opts?: { dataDir?: string; max?: number }
): string[] {
  const max =
    typeof opts?.max === "number" && Number.isFinite(opts.max) && opts.max > 0
      ? Math.floor(opts.max)
      : DEFAULT_MAX;
  const file = recentStockIdsPath(opts?.dataDir);
  const prev = [...loadRecentStockIds({ dataDir: opts?.dataDir, max })];
  const next: string[] = [...prev];
  for (const id of ids) {
    const s = String(id || "").trim();
    if (!s) continue;
    const idx = next.indexOf(s);
    if (idx >= 0) next.splice(idx, 1);
    next.push(s);
  }
  const trimmed = next.slice(-max);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ ids: trimmed, updatedAt: new Date().toISOString() }, null, 2), "utf8");
  } catch {
    // best-effort — missing write must not fail the job
  }
  return trimmed;
}
