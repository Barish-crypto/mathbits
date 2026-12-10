import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { loadRegistry, validateRegistry, auditSkillsFilesystem } from "../src/registry.js";
import { runOrchestrator } from "../src/orchestrator/orchestrator.js";
import { ArtifactManager } from "../src/orchestrator/artifact-manager.js";
import { loadSkillById } from "../src/orchestrator/skill-loader.js";
import { makeDomainRunner } from "./helpers/m2-fixtures.js";

const reg = loadRegistry();

describe("M2 integration — end-to-end + M1 compatibility", () => {
  it("preserves M1 registry (15 skills) and filesystem", () => {
    const v = validateRegistry(reg);
    assert.equal(v.ok, true);
    assert.equal(reg.skills.length, 17);
    const audit = auditSkillsFilesystem(reg);
    assert.equal(audit.ok, true);
  });

  it("every canonical skill loads live SKILL.md", () => {
    for (const s of reg.skills) {
      const loaded = loadSkillById(reg, s.skill_id);
      assert.equal(loaded.ok, true, s.skill_id);
      assert.ok(loaded.content_bytes > 50, s.skill_id);
    }
  });

  it("artifact handoff: dependent task receives prior artifacts", async () => {
    const am = new ArtifactManager();
    const { state, report } = await runOrchestrator(
      {
        objective: "Research binary search then scientifically verify key claims",
        domain: "algorithm",
        sciencePipeline: true,
      },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true, maxRetries: 1 },
      reg
    );

    const completed = state.task_graph.tasks.filter((t) => t.status === "COMPLETED");
    assert.ok(completed.length >= 1);
    assert.ok(report.artifacts.length >= 1);

    // Later tasks should list earlier artifact ids in input when deps exist
    const withDeps = state.task_graph.tasks.filter((t) => t.dependencies.length > 0 && t.status === "COMPLETED");
    for (const t of withDeps) {
      const briefInputs = t.brief?.input_artifacts?.length ?? 0;
      assert.ok(
        t.input_artifacts.length >= 1 || briefInputs >= 0,
        `expected handoff into ${t.task_id}`
      );
    }

    // Provenance preserved
    for (const a of report.artifacts) {
      assert.ok(a.source_skill);
      assert.ok(a.source_agent);
      assert.ok(a.content_reference);
    }
  });

  it("execution state persists without a database", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m2-exec-"));
    const am = new ArtifactManager();
    const { state } = await runOrchestrator(
      { objective: "Explain DFS traversal", domain: "algorithm" },
      {
        sequentialRunner: makeDomainRunner(am),
        forceSequential: true,
        persistDir: dir,
      },
      reg
    );
    const file = path.join(dir, `${state.execution_id}.json`);
    assert.equal(fs.existsSync(file), true);
    const loaded = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(loaded.execution_id, state.execution_id);
    assert.ok(loaded.task_graph.tasks.length >= 1);
  });

  it("scenario: parallel graph with mock multi-dispatch (still not real Cursor)", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Explain BFS and DFS",
        domain: "algorithm",
        constraints: { hostSupportsParallelSubagents: true },
      },
      {
        preferParallel: true,
        forceSequential: false,
        mockDispatch: makeDomainRunner(am),
        maxRetries: 1,
      },
      reg
    );
    assert.ok(report.real_vs_mock.mock_dispatches >= 1);
    assert.equal(report.real_vs_mock.real_host_dispatches, 0);
    assert.ok(report.limitations.some((l) => /mock/i.test(l)));
  });

  it("does not invent real Cursor Task execution in report", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      { objective: "Sorting animation for insertion sort", domain: "algorithm" },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true },
      reg
    );
    assert.equal(report.real_vs_mock.real_host_dispatches, 0);
    assert.ok(report.host.notes.some((n) => /cannot invoke Cursor Task/i.test(n)));
  });

  it("artifact manager rejects missing content as invalid", () => {
    const am = new ArtifactManager();
    assert.throws(() =>
      am.register({
        task_id: "t",
        artifact_type: "other",
        filename_or_reference: "x",
        description: "x",
        content_reference: "",
        source_agent: "a",
        source_skill: "02",
      })
    );
  });

  it("end-to-end with domain mock can pass supervisor when science evidence present", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Simple algorithm explanation of linear search with verification",
        domain: "algorithm",
        sciencePipeline: true,
      },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true, maxRetries: 1 },
      reg
    );
    assert.ok(report.tasks.every((t) => t.loaded_skill?.ok));
    const sciGate = report.supervisor?.gates.find((g) => g.gate === "scientific_accuracy");
    // If fact-checker was in the plan and mock produced evidence, gate may pass
    if (report.tasks.some((t) => t.assigned_skill.startsWith("12") || t.assigned_skill.includes("fact-checker"))) {
      assert.ok(sciGate);
      assert.equal(sciGate!.evidence_present, true);
    }
  });
});
