/**
 * M8.11 — Model routing for Singularity ticks.
 *
 * Rails/tests/README/docs stay on the fast local 7b. Interface/source files
 * (agents, M8.11 non-test source, M89 renderers) use the optional 27b quality
 * model when routing is enabled, with the 7b as the documented fallback.
 * No paid Grok/xAI and no cap increase.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface ModelRoutingPolicy {
  fastModel: string;
  qualityModel: string;
  enabled: boolean;
}

export const DEFAULT_MODEL_ROUTING: ModelRoutingPolicy = {
  fastModel: "qwen2.5-coder:7b",
  qualityModel: "qwen3.8:27b",
  enabled: true,
};

export interface ModelRoutingResult {
  model: string;
  tier: "fast" | "quality";
  reason: string;
}

function isRailsOrDoc(file: string): boolean {
  if (file.endsWith(".test.ts") || file.endsWith(".spec.ts")) return true;
  if (file.endsWith(".md")) return true;
  if (file === "server/src/agents/selfImproveRails.ts") return true;
  return false;
}

function isSource(file: string): boolean {
  if (isRailsOrDoc(file)) return false;
  if (file.startsWith("server/src/agents/") && file.endsWith(".ts")) return true;
  if (file.startsWith("server/src/m811/") && !isRailsOrDoc(file)) return true;
  if (file.startsWith("server/src/m89/")) return true;
  return false;
}

export function selectModelForFiles(
  files: string[],
  policy: ModelRoutingPolicy = DEFAULT_MODEL_ROUTING,
): ModelRoutingResult {
  const unique = [...new Set(files.filter((f) => typeof f === "string" && f.trim()))];
  if (!policy.enabled) {
    return { model: policy.fastModel, tier: "fast", reason: "routing disabled" };
  }
  if (unique.length === 0) {
    return { model: policy.fastModel, tier: "fast", reason: "no files proposed" };
  }
  const hasSource = unique.some(isSource);
  if (!hasSource) {
    return {
      model: policy.fastModel,
      tier: "fast",
      reason: `rails/tests/docs only (${unique.length} file(s))`,
    };
  }
  return {
    model: policy.qualityModel,
    tier: "quality",
    reason: `source/interface files proposed (${unique.length} file(s))`,
  };
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function main(): void {
  const singularityDir = path.resolve(
    process.env.SINGULARITY_DIR ?? path.join(process.cwd(), "..", ".evolution/singularity"),
  );
  const plan = readJson<{ proposedFiles?: string[] }>(path.join(singularityDir, "latest_plan.json"), {});
  const result = selectModelForFiles(plan.proposedFiles ?? []);
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}