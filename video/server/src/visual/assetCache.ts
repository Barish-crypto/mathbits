/**
 * Disk cache for free stock/AI/SVG assets + attribution sidecars.
 * Never scrapes; stores only files fetched via official APIs or generated locally.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { AssetAttribution, VisualAssetKind } from "./types.js";

export interface CacheEntry {
  cacheKey: string;
  localPath: string;
  kind: VisualAssetKind;
  provider: string;
  attribution?: AssetAttribution;
  createdAt: string;
  bytes: number;
}

function defaultCacheRoot(): string {
  return path.resolve(
    process.env.VISUAL_ASSET_CACHE_DIR ||
      path.join(process.cwd(), "data", "visual_asset_cache")
  );
}

export class AssetCache {
  readonly root: string;

  constructor(root?: string) {
    this.root = root || defaultCacheRoot();
    fs.mkdirSync(this.root, { recursive: true });
    fs.mkdirSync(path.join(this.root, "files"), { recursive: true });
    fs.mkdirSync(path.join(this.root, "meta"), { recursive: true });
  }

  keyFor(provider: string, queryOrId: string, ext = "jpg"): string {
    const h = crypto.createHash("sha256").update(`${provider}|${queryOrId}`).digest("hex").slice(0, 24);
    return `${provider}_${h}.${ext}`;
  }

  metaPath(cacheKey: string): string {
    return path.join(this.root, "meta", `${cacheKey}.json`);
  }

  filePath(cacheKey: string): string {
    return path.join(this.root, "files", cacheKey);
  }

  get(cacheKey: string): CacheEntry | null {
    const metaFile = this.metaPath(cacheKey);
    const file = this.filePath(cacheKey);
    if (!fs.existsSync(metaFile) || !fs.existsSync(file)) return null;
    try {
      const meta = JSON.parse(fs.readFileSync(metaFile, "utf8")) as CacheEntry;
      const st = fs.statSync(file);
      if (st.size < 200) return null;
      return { ...meta, localPath: file, bytes: st.size };
    } catch {
      return null;
    }
  }

  put(
    cacheKey: string,
    sourcePath: string,
    kind: VisualAssetKind,
    provider: string,
    attribution?: AssetAttribution
  ): CacheEntry {
    const dest = this.filePath(cacheKey);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (path.resolve(sourcePath) !== path.resolve(dest)) {
      fs.copyFileSync(sourcePath, dest);
    }
    const st = fs.statSync(dest);
    const entry: CacheEntry = {
      cacheKey,
      localPath: dest,
      kind,
      provider,
      attribution,
      createdAt: new Date().toISOString(),
      bytes: st.size,
    };
    fs.writeFileSync(this.metaPath(cacheKey), JSON.stringify(entry, null, 2), "utf8");
    return entry;
  }

  list(limit = 50): CacheEntry[] {
    const lim =
      typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 50;
    const metaDir = path.join(this.root, "meta");
    if (!fs.existsSync(metaDir)) return [];
    const files = fs.readdirSync(metaDir).filter((f) => f.endsWith(".json")).slice(0, lim);
    const out: CacheEntry[] = [];
    for (const f of files) {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(metaDir, f), "utf8")) as CacheEntry;
        const file = this.filePath(raw.cacheKey);
        if (fs.existsSync(file)) {
          out.push({ ...raw, localPath: file, bytes: fs.statSync(file).size });
        }
      } catch {
        /* skip corrupt */
      }
    }
    return out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  stats(): { entries: number; bytes: number; byProvider: Record<string, number> } {
    const entries = this.list(500);
    const byProvider: Record<string, number> = {};
    let bytes = 0;
    for (const e of entries) {
      if (typeof e.bytes === "number" && Number.isFinite(e.bytes) && e.bytes > 0) {
        bytes += e.bytes;
      }
      byProvider[e.provider] = (byProvider[e.provider] || 0) + 1;
    }
    return { entries: entries.length, bytes, byProvider };
  }
}

export const assetCache = new AssetCache();
