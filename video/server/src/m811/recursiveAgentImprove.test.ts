import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  applyBoundedPatch,
  runRecursiveAgentImproveWave,
  runRecursiveAgentImproveWaveAsync,
} from "./recursiveAgentImprove.js";
import { RECURSION_BRANCHES, saveBranchState } from "./recursionBranches.js";

const VIDEO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const RAILS = path.join(VIDEO_ROOT, "server/src/agents/selfImproveRails.ts");

describe("Recursive agent improve (Singularity + Hermes/Ollama)", () => {
  it("sync rails path labels NON_MODEL and lists filesChanged", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rec-"));
    const before = fs.readFileSync(RAILS, "utf8");
    const genBefore = Number(before.match(/RECURSIVE_INTELLIGENCE_GENERATION = (\d+)/)?.[1] || "1");

    const first = runRecursiveAgentImproveWave({
      singularityDir: dir,
      videoRoot: VIDEO_ROOT,
      agentsPerWave: 4,
    });
    assert.ok(first.status === "RAILS_FALLBACK" || first.status === "IMPROVED");
    assert.equal(first.intelligenceMode, "rails_fallback");
    assert.match(first.summary, /NON_MODEL/);
    assert.ok(first.generation > genBefore);
    assert.ok(first.filesChanged.includes("server/src/agents/selfImproveRails.ts"));
    assert.ok(fs.existsSync(path.join(dir, "agent_recursion.json")));
  });

  it("async MODEL_UNAVAILABLE is honest when chat fails and rails fallback off", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rec-mu-"));
    const r = await runRecursiveAgentImproveWaveAsync({
      singularityDir: dir,
      videoRoot: VIDEO_ROOT,
      agentsPerWave: 2,
      allowRailsFallback: false,
      modelChat: async () => ({
        ok: false as const,
        status: "OLLAMA_UNAVAILABLE" as const,
        detail: "Ollama not reachable",
        resolve: {
          status: "OLLAMA_UNAVAILABLE" as const,
          model: null,
          modelsAvailable: [],
          preferred: "qwen2.5-coder:7b",
          fallback: "qwen2.5-coder:7b",
          ollamaBaseUrl: "http://127.0.0.1:11434",
          hermesBin: null,
          pullHint: "ollama pull qwen2.5-coder:7b",
          detail: "Ollama not reachable",
        },
      }),
    });
    assert.equal(r.status, "MODEL_UNAVAILABLE");
    assert.equal(r.modelAssist.status, "OLLAMA_UNAVAILABLE");
    assert.deepEqual(r.filesChanged, []);
    assert.equal(r.intelligenceMode, "none");
  });

  it("async applies mocked model patch and labels intelligenceMode=model", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rec-md-"));
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "sing-vid-"));
    const agentRel = "server/src/agents/manager.ts";
    const agentDir = path.join(tmpRoot, "server/src/agents");
    const m811Dir = path.join(tmpRoot, "server/src/m811");
    fs.mkdirSync(agentDir, { recursive: true });
    fs.mkdirSync(m811Dir, { recursive: true });
    fs.copyFileSync(RAILS, path.join(agentDir, "selfImproveRails.ts"));
    const agentSrc = `export function isValidTopologicalPlan(x: string[]): boolean {\n  return x.length > 0;\n}\n`;
    fs.writeFileSync(path.join(tmpRoot, agentRel), agentSrc, "utf8");
    // stub other agents empty so prompt build does not throw
    for (const f of [
      "trendHunter.ts",
      "research.ts",
      "scriptwriter.ts",
      "storyboard.ts",
      "visualGenerator.ts",
      "qaInspector.ts",
      "videoGenerator.ts",
      "growthOptimizer.ts",
    ]) {
      fs.writeFileSync(path.join(agentDir, f), "export {};\n", "utf8");
    }

    // Park branch on agent_suite_spine so ManagerAgent is in the allowlist
    const spineIdx = RECURSION_BRANCHES.findIndex((b) => b.id === "agent_suite_spine");
    saveBranchState(
      {
        branchCursor: Math.max(0, spineIdx),
        consecutiveNoops: 0,
        wavesOnBranch: 0,
        recentBranches: [],
        advances: 0,
        updatedAt: new Date().toISOString(),
        honestLabel: "test",
      },
      dir
    );
    const find = "return x.length > 0;";
    const replace = "return Array.isArray(x) && x.length > 0;";
    const r = await runRecursiveAgentImproveWaveAsync({
      singularityDir: dir,
      videoRoot: tmpRoot,
      agentsPerWave: 1,
      modelChat: async () => ({
        ok: true as const,
        result: {
          content: JSON.stringify({
            patches: [{ file: agentRel, find, replace, rationale: "array guard" }],
            railHints: ["Prefer topological CREATE plan"],
          }),
          model: "qwen2.5-coder:7b",
          provider: "hermes-ollama" as const,
          path: "ollama_adapter" as const,
        },
      }),
    });
    assert.equal(r.status, "IMPROVED");
    assert.equal(r.intelligenceMode, "model");
    assert.equal(r.modelAssist.patchesApplied, 1);
    assert.ok(r.filesChanged.includes(agentRel));
    assert.match(fs.readFileSync(path.join(tmpRoot, agentRel), "utf8"), /Array\.isArray/);
  });

  it("applyBoundedPatch rejects trade paths and non-unique finds", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sing-patch-"));
    const rel = "server/src/agents/manager.ts";
    fs.mkdirSync(path.join(tmp, "server/src/agents"), { recursive: true });
    fs.writeFileSync(path.join(tmp, rel), "const a = 1;\nconst a = 1;\n", "utf8");
    const bad = applyBoundedPatch(
      tmp,
      { file: "../trade/foo.ts", find: "x", replace: "y" },
      ["ManagerAgent"]
    );
    assert.equal(bad.ok, false);
    const nonUnique = applyBoundedPatch(
      tmp,
      { file: rel, find: "const a = 1;", replace: "const a = 2;" },
      ["ManagerAgent"]
    );
    assert.equal(nonUnique.ok, false);
  });
});
