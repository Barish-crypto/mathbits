/**
 * Version / git tip stamp for /health — helps FE detect stale backend processes.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface BuildStamp {
  version: string;
  /** SHA của code process này đang chạy, đóng dấu lúc start (không đọc lại git sau checkout). */
  codeVersion: string | null;
  codeBranch: string | null;
  commit: string | null;
  commitShort: string | null;
  branch: string | null;
  dirty: boolean | null;
  node: string;
  startedAt: string;
}

const STARTED_AT = new Date().toISOString();

let cached: BuildStamp | null = null;
let capturedAtLoad: BuildStamp | null = null;

function readPackageVersion(): string {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const pkgPath = path.resolve(here, "../../package.json");
    const raw = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { version?: string };
    return raw.version || "0.0.0";
  } catch {
    return process.env.npm_package_version || "0.0.0";
  }
}

function git(args: string[], cwd: string): string | null {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
      timeout: 2500,
    }).trim();
  } catch {
    return null;
  }
}

function resolveRepoRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  // server/src/security → server → video → Project (git root)
  const videoRoot = path.resolve(here, "../../..");
  const projectRoot = path.resolve(videoRoot, "..");
  if (fs.existsSync(path.join(projectRoot, ".git"))) return projectRoot;
  if (fs.existsSync(path.join(videoRoot, ".git"))) return videoRoot;
  return projectRoot;
}

function captureBuildStamp(): BuildStamp {
  const envCommit =
    process.env.GIT_SHA ||
    process.env.GIT_COMMIT ||
    process.env.BUILD_SHA ||
    process.env.COMMIT_SHA ||
    process.env.SOURCE_VERSION ||
    "";
  const envBranch = process.env.GIT_BRANCH || process.env.BRANCH_NAME || "";

  const root = resolveRepoRoot();
  const commit = (envCommit.trim() || git(["rev-parse", "HEAD"], root) || "").trim() || null;
  const branch =
    (envBranch.trim() || git(["rev-parse", "--abbrev-ref", "HEAD"], root) || "").trim() || null;
  let dirty: boolean | null = null;
  if (!envCommit) {
    const porcelain = git(["status", "--porcelain"], root);
    if (porcelain != null) dirty = porcelain.length > 0;
  }

  return {
    version: readPackageVersion(),
    codeVersion: commit,
    codeBranch: branch,
    commit,
    commitShort: commit ? commit.slice(0, 7) : null,
    branch,
    dirty,
    node: process.version,
    startedAt: STARTED_AT,
  };
}

// Đóng dấu ngay khi module load (= process start). Checkout branch sau đó
// KHÔNG đổi stamp: process cũ giữ cổng sẽ báo SHA cũ, preflight bắt lệch.
capturedAtLoad = captureBuildStamp();
cached = capturedAtLoad;

export function getBuildStamp(_force = false): BuildStamp {
  return capturedAtLoad ?? captureBuildStamp();
}

/** Test helper — clear cache between cases. */
export function resetBuildStampCache(): void {
  capturedAtLoad = captureBuildStamp();
  cached = capturedAtLoad;
}
