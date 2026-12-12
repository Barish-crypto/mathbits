import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { runRecursiveAgentImproveWave } from "./recursiveAgentImprove.js";

const VIDEO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const RAILS = path.join(VIDEO_ROOT, "server/src/agents/selfImproveRails.ts");

describe("Recursive agent improve (Singularity baseline)", () => {
  it("promotes rails, bumps generation, and lists filesChanged for review", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rec-"));
    const before = fs.readFileSync(RAILS, "utf8");
    const genBefore = Number(before.match(/RECURSIVE_INTELLIGENCE_GENERATION = (\d+)/)?.[1] || "1");

    const first = runRecursiveAgentImproveWave({
      singularityDir: dir,
      videoRoot: VIDEO_ROOT,
      agentsPerWave: 4,
    });
    assert.equal(first.status, "IMPROVED");
    assert.ok(first.generation > genBefore);
    assert.ok(first.agentsTouched.length >= 1);
    assert.ok(first.promotedRails.length >= 1);
    assert.ok(first.filesChanged.includes("server/src/agents/selfImproveRails.ts"));
    assert.ok(fs.existsSync(path.join(dir, "agent_recursion.json")));

    const after = fs.readFileSync(RAILS, "utf8");
    assert.match(after, new RegExp(`RECURSIVE_INTELLIGENCE_GENERATION = ${first.generation}`));
    assert.ok(first.promotedRails.some((r) => after.includes(r.split(": ").slice(1).join(": ")) || after.includes("[rail:")));

    const second = runRecursiveAgentImproveWave({
      singularityDir: dir,
      videoRoot: VIDEO_ROOT,
      agentsPerWave: 4,
    });
    assert.equal(second.status, "IMPROVED");
    assert.ok(second.generation > first.generation);
    assert.ok(second.state.cursor !== first.state.cursor || second.generation > first.generation);
  });
});
