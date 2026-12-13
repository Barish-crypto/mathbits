/**
 * M8.11 — Runtime-only cleanup.
 *
 * Deletes only generated Singularity runtime state (metrics/waves/plans/checkpoint/
 * latest apply/plan and post_tick_backup). It never deletes source, docs, reports,
 * artifacts, .env, tokens, or user files. Dry-run by default; --apply to delete.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RUNTIME_FILES = [
  ".evolution/singularity/metrics.jsonl",
  ".evolution/singularity/waves.jsonl",
  ".evolution/singularity/plans.jsonl",
  ".evolution/singularity/checkpoint.json",
  ".evolution/singularity/latest_apply.json",
  ".evolution/singularity/latest_plan.json",
];

const RUNTIME_DIRS = [".evolution/singularity/post_tick_backup"];

export interface RuntimeCleanResult {
  root: string;
  deletable: string[];
  applied: string[];
  kept: string[];
}

function toAbsolute(root: string, rel: string): string {
  return path.resolve(root, rel);
}

export function listRuntimeClean(root: string): RuntimeCleanResult {
  const deletable: string[] = [];
  for (const rel of RUNTIME_FILES) {
    if (fs.existsSync(toAbsolute(root, rel))) deletable.push(rel);
  }
  for (const rel of RUNTIME_DIRS) {
    if (fs.existsSync(toAbsolute(root, rel))) deletable.push(rel + "/");
  }
  return { root, deletable, applied: [], kept: [] };
}

export function cleanRuntime(root: string, apply: boolean): RuntimeCleanResult {
  const result = listRuntimeClean(root);
  if (!apply) return result;
  for (const item of result.deletable) {
    const abs = toAbsolute(root, item.replace(/\/$/, ""));
    try {
      if (fs.existsSync(abs)) {
        if (fs.statSync(abs).isDirectory()) fs.rmSync(abs, { recursive: true, force: true });
        else fs.unlinkSync(abs);
        result.applied.push(item);
      }
    } catch {
      // keep going; report in kept
      result.kept.push(item);
    }
  }
  return result;
}

function main(): void {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const positional = args.filter((a) => !a.startsWith("--"));
  const root = path.resolve(positional[0] ?? path.resolve(process.cwd(), ".."));
  const result = cleanRuntime(root, apply);
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}