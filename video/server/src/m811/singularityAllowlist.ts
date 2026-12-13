/**
 * M8.11 — Singularity loop file allowlist (single-writer guard).
 *
 * The loop may only write a small, explicit surface: self-improvement rails,
 * M8.11 source/tests, test files, README/docs. Everything else (trade, runtime
 * state, package/lock, .env, generated data, other agents) is denied and the
 * loop must revert/stop rather than commit it.
 *
 * Paths are repo-relative; `video/...` and absolute paths under the video root
 * are normalized. Deny-by-default.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const VIDEO_ROOT = process.env.SINGULARITY_VIDEO_ROOT
  ? path.resolve(process.env.SINGULARITY_VIDEO_ROOT)
  : path.resolve(process.cwd(), "..");

const RAILS = "server/src/agents/selfImproveRails.ts";

export function normalizeRepoPath(file: string): string | null {
  if (typeof file !== "string") return null;
  let p = file.trim().replace(/\\/g, "/");
  if (!p) return null;

  if (/^[A-Za-z]:/.test(p)) {
    const abs = path.resolve(p);
    const rel = path.relative(VIDEO_ROOT, abs);
    if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
    p = rel.split(path.sep).join("/");
  } else if (p.startsWith("video/")) {
    p = p.slice("video/".length);
  }

  p = path.posix.normalize(p);
  if (p.startsWith("/") || p.startsWith("../") || p === "..") return null;
  return p;
}

export function isAllowedFile(file: string): boolean {
  const p = normalizeRepoPath(file);
  if (!p) return false;
  if (p === RAILS) return true;
  if (p.startsWith("server/src/agents/") && p.endsWith(".ts")) return true;
  if (p.startsWith("server/src/m811/")) return true;
  if (p.startsWith("server/src/m89/")) return true;
  if (p.startsWith("server/src/") && /\.(test|spec)\.ts$/.test(p)) return true;
  if (p === "README.md" || p.startsWith("docs/")) return true;
  return false;
}

export interface AllowlistEvaluation {
  ok: boolean;
  allowed: string[];
  denied: string[];
}

export function evaluateFiles(files: string[]): AllowlistEvaluation {
  const allowed: string[] = [];
  const denied: string[] = [];
  const seen = new Set<string>();
  for (const raw of files) {
    const p = normalizeRepoPath(raw);
    if (!p || seen.has(p)) continue;
    seen.add(p);
    if (isAllowedFile(p)) allowed.push(p);
    else denied.push(p);
  }
  return { ok: denied.length === 0, allowed, denied };
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

/** Loop gate: reads latest_plan.json + latest_apply.json and exits 1 on denial. */
function main(): void {
  const singularityDir = path.resolve(
    process.env.SINGULARITY_DIR ?? path.join(VIDEO_ROOT, ".evolution/singularity"),
  );
  const plan = readJson<{ proposedFiles?: string[] }>(path.join(singularityDir, "latest_plan.json"), {});
  const apply = readJson<{ filesChanged?: string[] }>(path.join(singularityDir, "latest_apply.json"), {});
  const files = [...(plan.proposedFiles ?? []), ...(apply.filesChanged ?? [])];
  const result = evaluateFiles(files);
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}