/**
 * Analysis result cache — keyed by content hash + analyzer + rubric + options.
 */
import fs from "node:fs";
import path from "node:path";
import { ANALYZER_VERSION, RUBRIC_VERSION, cacheKey, fileContentHash } from "./calibration.js";
import type { AnalysisJobRecord } from "./types.js";

function cacheDir(): string {
  return path.resolve(process.cwd(), "outputs", "analysis", "cache");
}

export interface CacheLookup {
  key: string;
  hit: boolean;
  path?: string;
  record?: AnalysisJobRecord;
}

export function buildAnalysisCacheKey(opts: {
  videoPath?: string;
  workDir?: string;
  mode: string;
  force?: boolean;
}): { key: string; contentHash: string } {
  let contentHash = "no-video";
  if (opts.videoPath && fs.existsSync(opts.videoPath)) {
    contentHash = fileContentHash(opts.videoPath);
  } else if (opts.workDir) {
    const mp4 = path.join(opts.workDir, "final.mp4");
    const script = path.join(opts.workDir, "content_report.json");
    const h1 = fs.existsSync(mp4) ? fileContentHash(mp4) : "";
    const h2 = fs.existsSync(script) ? fileContentHash(script) : "";
    contentHash = `${h1}|${h2}` || fileContentHash(opts.workDir);
  }
  const key = cacheKey({
    contentHash,
    analyzerType: "analysis-orchestrator",
    analyzerVersion: ANALYZER_VERSION,
    rubricVersion: RUBRIC_VERSION,
    options: { mode: opts.mode },
  });
  return { key, contentHash };
}

export function readCache(key: string): CacheLookup {
  const p = path.join(cacheDir(), `${key}.json`);
  if (!fs.existsSync(p)) return { key, hit: false };
  try {
    const record = JSON.parse(fs.readFileSync(p, "utf8")) as AnalysisJobRecord;
    // Reject cache if analyzer/rubric version mismatch
    if (record.engineVersion !== ANALYZER_VERSION || record.promptVersion !== RUBRIC_VERSION) {
      return { key, hit: false, path: p };
    }
    return { key, hit: true, path: p, record };
  } catch {
    return { key, hit: false, path: p };
  }
}

export function writeCache(key: string, record: AnalysisJobRecord): void {
  fs.mkdirSync(cacheDir(), { recursive: true });
  const p = path.join(cacheDir(), `${key}.json`);
  fs.writeFileSync(p, JSON.stringify(record, null, 2), "utf8");
}
