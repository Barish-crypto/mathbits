/**
 * M6.2 Phase P — Comprehensive Universal Workflow Engine Test Suite.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { ApiRouter, type ApiResponse } from "../api/routes.js";
import { M6ArtifactRegistry } from "../m6/artifactRegistry.js";
import { M6JobControlPlane } from "../m6/jobControlPlane.js";
import { requireAuth } from "../security/authMiddleware.js";
import { signJwt } from "../security/jwt.js";
import {
  createM62WorkflowRuntime,
  evaluateConditionExpression,
  listM62WorkflowTemplates,
  REUSABLE_SUBWORKFLOWS,
  sanitizeExecutionForApi,
  UniversalWorkflowEngine,
  validateConditionExpression,
  validateWorkflowDefinition,
  WorkflowExecutionError,
  type WorkflowDefinition,
  type WorkflowNode,
} from "./index.js";

function makeTmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanupTmpDir(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
  } catch {
    // Ignore transient Windows Defender lock on temp dir cleanup
  }
}

function makeSimpleNode(id: string, overrides: Partial<WorkflowNode> = {}): WorkflowNode {
  return {
    id,
    name: `Node ${id}`,
    type: "TASK",
    description: `Test node ${id}`,
    input_contract: { contract_type: "Any", required_fields: [] },
    output_contract: { contract_type: "Any", required_fields: ["ok"] },
    dependencies: [],
    execution_mode: "LOCAL",
    timeout_ms: 5_000,
    retry_policy: {
      max_attempts: 1,
      initial_delay_ms: 10,
      maximum_delay_ms: 100,
      backoff_strategy: "FIXED",
      retryable_error_categories: ["TRANSIENT"],
    },
    resource_requirements: { cpu_units: 1, ram_mb: 32 },
    failure_policy: "FAIL_FAST",
    validation_policy: { required_output_fields: ["ok"] },
    ...overrides,
  };
}

function makeDef(id: string, nodes: WorkflowNode[], overrides: Partial<WorkflowDefinition> = {}): WorkflowDefinition {
  const now = new Date().toISOString();
  return {
    id,
    name: `Workflow ${id}`,
    description: "Test workflow",
    version: "1.0.0",
    nodes,
    edges: [],
    input_schema: { contract_type: "Input", required_fields: [] },
    output_schema: { contract_type: "Output", required_fields: [] },
    execution_policy: {
      max_concurrency: 2,
      allow_parallel: true,
      fallback_to_sequential: true,
      max_subworkflow_depth: 3,
      fail_fast_on_scientific_error: true,
    },
    resource_requirements: { cpu_units: 2, ram_mb: 128 },
    timeout_policy: { workflow_timeout_ms: 60_000, default_node_timeout_ms: 5_000 },
    retry_policy: {
      max_attempts: 1,
      initial_delay_ms: 10,
      maximum_delay_ms: 100,
      backoff_strategy: "FIXED",
      retryable_error_categories: ["TRANSIENT"],
    },
    validation_rules: [],
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

describe("M6.2 — Universal Workflow Engine", () => {
  describe("Phase B, C & K — Templates, Schema & DAG Validation", () => {
    it("validates all 8 versioned workflow templates and 3 subworkflows with deterministic waves", () => {
      const templates = listM62WorkflowTemplates();
      assert.equal(templates.length, 8);
      const subMap = new Map(REUSABLE_SUBWORKFLOWS.map((s) => [`${s.id}@${s.version}`, s]));

      for (const tpl of templates) {
        const res = validateWorkflowDefinition(tpl.definition, (id, ver) => subMap.get(`${id}@${ver}`));
        assert.equal(res.valid, true, `Template ${tpl.template_id} invalid: ${JSON.stringify(res.diagnostics)}`);
        assert.ok(res.topological_order.length === tpl.definition.nodes.length);
        // Verify parallel branch wave exists (research_collection ∥ domain_analysis)
        assert.ok(
          res.parallel_waves.some((w) => w.includes("research_collection") && w.includes("domain_analysis")),
          `Template ${tpl.template_id} missing parallel wave`
        );
      }

      const general = templates.find((t) => t.template_id === "wf-tpl-general-research-v1");
      assert.equal(general?.capability_status, "PARTIAL");
    });

    it("rejects cycles, self-dependencies, contract mismatches, forbidden auto-retry, and invalid condition ASTs", () => {
      // Cycle A -> B -> A
      const cyclic = makeDef("wf-cycle", [
        makeSimpleNode("A", { dependencies: ["B"] }),
        makeSimpleNode("B", { dependencies: ["A"] }),
      ]);
      const rCycle = validateWorkflowDefinition(cyclic);
      assert.equal(rCycle.valid, false);
      assert.ok(rCycle.diagnostics.some((d) => d.error_code === "DAG_CYCLE_DETECTED"));

      // Self dependency
      const selfDep = makeDef("wf-self", [makeSimpleNode("A", { dependencies: ["A"] })]);
      const rSelf = validateWorkflowDefinition(selfDep);
      assert.equal(rSelf.valid, false);
      assert.ok(rSelf.diagnostics.some((d) => d.error_code === "SELF_DEPENDENCY"));

      // Incompatible input/output contract
      const badContract = makeDef("wf-contract", [
        makeSimpleNode("A", { output_contract: { contract_type: "X", required_fields: ["alpha"] } }),
        makeSimpleNode("B", {
          dependencies: ["A"],
          input_contract: { contract_type: "Y", required_fields: ["missing_beta"] },
        }),
      ]);
      const rContract = validateWorkflowDefinition(badContract);
      assert.equal(rContract.valid, false);
      assert.ok(rContract.diagnostics.some((d) => d.error_code === "INCOMPATIBLE_DEPENDENCY_CONTRACT"));

      // Forbidden automatic retry on SCIENTIFIC error
      const badRetry = makeDef("wf-bad-retry", [
        makeSimpleNode("A", {
          retry_policy: {
            max_attempts: 3,
            initial_delay_ms: 10,
            maximum_delay_ms: 100,
            backoff_strategy: "FIXED",
            retryable_error_categories: ["SCIENTIFIC"],
          },
        }),
      ]);
      const rRetry = validateWorkflowDefinition(badRetry);
      assert.equal(rRetry.valid, false);
      assert.ok(rRetry.diagnostics.some((d) => d.error_code === "FORBIDDEN_AUTO_RETRY_CATEGORY"));

      // Prototype-traversal condition rejected
      const badCondErrs = validateConditionExpression({ op: "EQUALS", path: "__proto__.polluted", value: true });
      assert.ok(badCondErrs.length > 0);
    });
  });

  describe("Phase E & F — Safe Conditions, Bounded Parallelism & Sequential Fallback", () => {
    it("evaluates all typed condition operators safely without JS eval", () => {
      const ctx = { score: 85, domain: "physics", valid: true, tags: "ok" };
      assert.equal(evaluateConditionExpression({ op: "EQUALS", path: "domain", value: "physics" }, ctx), true);
      assert.equal(evaluateConditionExpression({ op: "NOT_EQUALS", path: "domain", value: "chemistry" }, ctx), true);
      assert.equal(evaluateConditionExpression({ op: "GREATER_THAN", path: "score", value: 80 }, ctx), true);
      assert.equal(evaluateConditionExpression({ op: "LESS_THAN", path: "score", value: 50 }, ctx), false);
      assert.equal(evaluateConditionExpression({ op: "IN", path: "domain", values: ["mathematics", "physics"] }, ctx), true);
      assert.equal(evaluateConditionExpression({ op: "EXISTS", path: "tags" }, ctx), true);
      assert.equal(
        evaluateConditionExpression(
          {
            op: "AND",
            conditions: [
              { op: "EQUALS", path: "valid", value: true },
              { op: "NOT", condition: { op: "EQUALS", path: "domain", value: "biology" } },
            ],
          },
          ctx
        ),
        true
      );
      assert.equal(
        evaluateConditionExpression(
          {
            op: "OR",
            conditions: [
              { op: "LESS_THAN", path: "score", value: 10 },
              { op: "EQUALS", path: "valid", value: true },
            ],
          },
          ctx
        ),
        true
      );
    });

    it("enforces max_concurrency cap across parallel branches, avoids duplicates, and supports conditional skip", async () => {
      const tmp = makeTmpDir("m62-par-");
      try {
        const engine = new UniversalWorkflowEngine({ m6RootDir: tmp });
        let inFlight = 0;
        let maxObservedConcurrency = 0;
        const callCounts: Record<string, number> = {};

        const def = makeDef(
          "wf-parallel-bounded",
          [
            makeSimpleNode("root"),
            makeSimpleNode("p1", { dependencies: ["root"] }),
            makeSimpleNode("p2", { dependencies: ["root"] }),
            makeSimpleNode("p3", { dependencies: ["root"] }),
            makeSimpleNode("p4", { dependencies: ["root"] }),
            makeSimpleNode("skip_me", {
              dependencies: ["p1"],
              condition: { op: "EQUALS", path: "run_optional", value: true },
            }),
            makeSimpleNode("join", { type: "JOIN", dependencies: ["p1", "p2", "p3", "p4", "skip_me"] }),
          ],
          {
            execution_policy: {
              max_concurrency: 2,
              allow_parallel: true,
              fallback_to_sequential: true,
              max_subworkflow_depth: 3,
              fail_fast_on_scientific_error: true,
            },
          }
        );

        for (const id of ["root", "p1", "p2", "p3", "p4", "skip_me"]) {
          engine.registerHandler(id, async () => {
            callCounts[id] = (callCounts[id] ?? 0) + 1;
            inFlight++;
            maxObservedConcurrency = Math.max(maxObservedConcurrency, inFlight);
            await new Promise((r) => setTimeout(r, 25));
            inFlight--;
            return { output: { ok: true, id } };
          });
        }

        const exec = await engine.startWorkflow({
          definition: def,
          jobId: "job-par-1",
          inputs: { run_optional: false },
        });

        assert.equal(exec.status, "COMPLETED");
        assert.equal(exec.effective_execution_mode, "PARALLEL_BOUNDED");
        assert.equal(maxObservedConcurrency, 2); // Strictly bounded at 2, never 4!
        assert.equal(exec.node_states.skip_me!.status, "SKIPPED");
        for (const id of ["root", "p1", "p2", "p3", "p4"]) {
          assert.equal(callCounts[id], 1); // Zero duplicate executions
        }
        assert.equal(callCounts.skip_me ?? 0, 0);
      } finally {
        cleanupTmpDir(tmp);
      }
    });
  });

  describe("Phase G & H — Retry Policies, Failure Policies & Subworkflows", () => {
    it("retries TRANSIENT failures within bounds, refuses SCIENTIFIC auto-retry, and honors failure policies", async () => {
      const tmp = makeTmpDir("m62-retry-");
      try {
        const engine = new UniversalWorkflowEngine({ m6RootDir: tmp });
        let flakyAttempts = 0;

        const def = makeDef("wf-retry-ok", [
          makeSimpleNode("flaky", {
            retry_policy: {
              max_attempts: 3,
              initial_delay_ms: 10,
              maximum_delay_ms: 50,
              backoff_strategy: "EXPONENTIAL",
              retryable_error_categories: ["TRANSIENT"],
            },
          }),
          makeSimpleNode("opt_fail", {
            dependencies: ["flaky"],
            optional: true,
            failure_policy: "SKIP_OPTIONAL_NODE",
          }),
          makeSimpleNode("final_node", { dependencies: ["opt_fail"] }),
        ]);

        engine.registerHandler("flaky", async () => {
          flakyAttempts++;
          if (flakyAttempts < 2) {
            throw new WorkflowExecutionError("Transient network reset", "TRANSIENT");
          }
          return { output: { ok: true } };
        });
        engine.registerHandler("opt_fail", async () => {
          throw new WorkflowExecutionError("Optional preview unavailable", "PERMANENT");
        });
        engine.registerHandler("final_node", async () => ({ output: { ok: true } }));

        const exec = await engine.startWorkflow({ definition: def, jobId: "job-retry-1", inputs: {} });
        assert.equal(exec.status, "COMPLETED");
        assert.equal(exec.node_states.flaky!.attempts.length, 2);
        assert.equal(exec.node_states.flaky!.attempts[0]!.retry_decision, "SCHEDULED_RETRY");
        assert.equal(exec.node_states.opt_fail!.status, "SKIPPED");

        // Scientific failure MUST NOT auto-retry and MUST mark workflow BLOCKED
        let sciAttempts = 0;
        const sciDef = makeDef("wf-sci-block", [
          makeSimpleNode("sci_check", {
            retry_policy: {
              max_attempts: 3,
              initial_delay_ms: 10,
              maximum_delay_ms: 50,
              backoff_strategy: "FIXED",
              retryable_error_categories: ["TRANSIENT"],
            },
          }),
        ]);
        engine.registerHandler("sci_check", async () => {
          sciAttempts++;
          throw new WorkflowExecutionError("Contradictory physical law detected", "SCIENTIFIC");
        });
        const sciExec = await engine.startWorkflow({ definition: sciDef, jobId: "job-sci-1", inputs: {} });
        assert.equal(sciAttempts, 1); // Zero auto-retries!
        assert.equal(sciExec.status, "BLOCKED");
        assert.equal(sciExec.node_states.sci_check!.status, "BLOCKED");
      } finally {
        cleanupTmpDir(tmp);
      }
    });

    it("executes nested subworkflows with input/output mapping and enforces depth/recursion guards", async () => {
      const tmp = makeTmpDir("m62-sub-");
      try {
        const engine = new UniversalWorkflowEngine({ m6RootDir: tmp });
        const child = makeDef("sub-child", [
          makeSimpleNode("double_it", {
            input_contract: { contract_type: "Num", required_fields: ["x"] },
            output_contract: { contract_type: "Num", required_fields: ["y"] },
            validation_policy: { required_output_fields: ["y"] },
          }),
        ], {
          input_schema: { contract_type: "Num", required_fields: ["x"] },
          output_schema: { contract_type: "Num", required_fields: ["y"] },
        });
        engine.registerDefinition(child);
        engine.registerHandler("double_it", async (ctx) => ({ output: { y: Number(ctx.inputs.x) * 2 } }));

        const parent = makeDef("wf-parent", [
          makeSimpleNode("call_child", {
            type: "SUBWORKFLOW",
            input_contract: { contract_type: "Num", required_fields: ["base"] },
            output_contract: { contract_type: "Num", required_fields: ["doubled"] },
            validation_policy: { required_output_fields: ["doubled"] },
            subworkflow: {
              subworkflow_id: "sub-child",
              subworkflow_version: "1.0.0",
              input_mapping: { x: "base" },
              output_mapping: { doubled: "y" },
            },
          }),
        ], {
          input_schema: { contract_type: "Num", required_fields: ["base"] },
        });

        const exec = await engine.startWorkflow({ definition: parent, jobId: "job-sub-1", inputs: { base: 21 } });
        assert.equal(exec.status, "COMPLETED");
        assert.equal(exec.context_outputs.call_child!.doubled, 42);
        assert.ok(exec.node_states.call_child!.child_execution_id);

        // Depth limit guard
        await assert.rejects(
          () => engine.startWorkflow({ definition: child, jobId: "job-depth", inputs: { x: 1 }, depth: 5 }),
          /exceeds max_subworkflow_depth/
        );
      } finally {
        cleanupTmpDir(tmp);
      }
    });
  });

  describe("Phase I & J — Checkpoints, Artifact-Verified Resume & Race-Safe Cancellation", () => {
    it("persists checkpoints, skips validated nodes on resume, re-runs on artifact corruption, and blocks version mismatch", async () => {
      const tmp = makeTmpDir("m62-resume-");
      try {
        const artifacts = new M6ArtifactRegistry(tmp);
        const cp = new M6JobControlPlane(tmp);
        const { job } = cp.createJob({ topic: "Resume Test" });
        const engine = new UniversalWorkflowEngine({ m6RootDir: tmp, controlPlane: cp, artifacts });

        const counts = { s1: 0, s2: 0 };
        const def = makeDef("wf-resumable", [
          makeSimpleNode("s1"),
          makeSimpleNode("s2", { dependencies: ["s1"] }),
        ]);

        engine.registerHandler("s1", async (ctx) => {
          counts.s1++;
          const art = artifacts.registerContent({
            logicalKey: `s1_out_${counts.s1}`,
            type: "research_document",
            jobId: ctx.jobId,
            ownerId: ctx.ownerId,
            producer: "test",
            content: { step: 1, run: counts.s1 },
            provenance: "test",
          });
          return { output: { ok: true, run: counts.s1 }, artifactIds: [art.artifactId] };
        });
        engine.registerHandler("s2", async () => {
          counts.s2++;
          return { output: { ok: true } };
        });

        // Stop cleanly right after s1 -> PAUSED
        const paused = await engine.startWorkflow({
          definition: def,
          jobId: job.jobId,
          inputs: {},
          stopAfterNodeId: "s1",
        });
        assert.equal(paused.status, "PAUSED");
        assert.equal(counts.s1, 1);
        assert.equal(counts.s2, 0);

        // Normal resume skips already-validated s1 and executes only s2!
        const resumed = await engine.resumeExecution({ executionId: paused.execution_id });
        assert.equal(resumed.status, "COMPLETED");
        assert.equal(counts.s1, 1); // NOT rerun!
        assert.equal(counts.s2, 1);

        // Test artifact corruption triggers clean re-execution of s1 on resume
        const paused2 = await engine.startWorkflow({
          definition: def,
          jobId: job.jobId,
          inputs: {},
          stopAfterNodeId: "s1",
        });
        const artId = paused2.node_states.s1!.output_artifact_ids[0]!;
        const artMeta = artifacts.getById(artId)!;
        fs.writeFileSync(artMeta.filePath, "CORRUPTED_BYTES", "utf8"); // tamper blob!

        const resumedCorrupt = await engine.resumeExecution({ executionId: paused2.execution_id });
        assert.equal(resumedCorrupt.status, "COMPLETED");
        assert.equal(counts.s1, 3); // s1 re-executed cleanly instead of reusing corrupted artifact!

        // Test incompatible workflow version marks execution BLOCKED
        const paused3 = await engine.startWorkflow({
          definition: def,
          jobId: job.jobId,
          inputs: {},
          stopAfterNodeId: "s1",
        });
        const v2Def = { ...def, version: "2.0.0" };
        const blocked = await engine.resumeExecution({ executionId: paused3.execution_id, definition: v2Def });
        assert.equal(blocked.status, "BLOCKED");
      } finally {
        cleanupTmpDir(tmp);
      }
    });

    it("guards against late worker results so a CANCELLED workflow never becomes COMPLETED", async () => {
      const tmp = makeTmpDir("m62-cancel-");
      try {
        const engine = new UniversalWorkflowEngine({ m6RootDir: tmp });
        let releaseSlowWorker!: () => void;
        let workerStarted!: () => void;
        const startedPromise = new Promise<void>((r) => { workerStarted = r; });

        const def = makeDef("wf-cancel-race", [
          makeSimpleNode("slow_node", { timeout_ms: 10_000 }),
          makeSimpleNode("after_slow", { dependencies: ["slow_node"] }),
        ]);

        engine.registerHandler("slow_node", async () => {
          workerStarted();
          await new Promise<void>((r) => { releaseSlowWorker = r; });
          return { output: { ok: true, late: true } };
        });
        engine.registerHandler("after_slow", async () => ({ output: { ok: true } }));

        const runPromise = engine.startWorkflow({ definition: def, jobId: "job-cancel-1", inputs: {} });
        await startedPromise;

        // Find execution ID persisted on disk while slow_node is running
        const execId = engine.store.listExecutions({ jobId: "job-cancel-1" })[0]!.execution_id;

        // Cancel workflow while slow_node is in-flight, then resolve the late worker!
        const cancelPromise = engine.cancelExecution(execId, "Operator abort test");
        releaseSlowWorker();

        const [cancelledExec, runResult] = await Promise.all([cancelPromise, runPromise]);
        assert.equal(cancelledExec.status, "CANCELLED");
        assert.equal(runResult.status, "CANCELLED");
        assert.notEqual(engine.store.getExecution(execId)!.status, "COMPLETED");
        assert.equal(engine.store.getExecution(execId)!.node_states.after_slow!.status, "CANCELLED");
      } finally {
        cleanupTmpDir(tmp);
      }
    });
  });

  describe("Phase M & M6.1 Integration — Live Template Plan-Only Run & API Authorization", () => {
    it("runs a real M6.2 template through M6.1 Job Control Plane (plan-only) and enforces /api/m6/workflows/* RBAC", async () => {
      const tmp = makeTmpDir("m62-int-");
      try {
        const rt = createM62WorkflowRuntime({ m6RootDir: tmp });
        const { job } = rt.controlPlane.createJob({ topic: "Mathematics — Fourier series", ownerId: "owner-1" }, "m6.2.0");
        const tpl = listM62WorkflowTemplates().find((t) => t.template_id === "wf-tpl-mathematics-v1")!;

        const exec = await rt.engine.startWorkflow({
          definition: tpl.definition,
          jobId: job.jobId,
          ownerId: "owner-1",
          inputs: { topic: job.topic, runMediaRender: false, enableRefinement: false },
        });

        assert.equal(exec.status, "COMPLETED");
        assert.equal(exec.node_states.scientific_gate!.status, "SUCCEEDED");
        assert.equal(exec.node_states.research_collection!.status, "SUCCEEDED");
        assert.equal(exec.node_states.domain_analysis!.status, "SUCCEEDED");
        assert.equal(rt.controlPlane.getJob(job.jobId)!.status, "COMPLETED");
        assert.ok(rt.controlPlane.getJob(job.jobId)!.checkpoints.length >= 6);

        // Sanitizer never leaks Windows drive paths
        const sanitized = sanitizeExecutionForApi(exec);
        assert.equal(/[A-Za-z]:\\/.test(JSON.stringify(sanitized)), false);
      } finally {
        cleanupTmpDir(tmp);
      }

      // API authorization & security test
      const prevSecret = process.env.JWT_SECRET;
      const prevAuth = process.env.AUTH_REQUIRED;
      process.env.JWT_SECRET = "m62-test-secret-key-minimum-32-chars-long";
      process.env.AUTH_REQUIRED = "true";
      try {
        const makeRes = () => {
          let statusCode = 200;
          let payload: unknown;
          const res: ApiResponse = {
            status(c: number) { statusCode = c; return res; },
            json(d: unknown) { payload = d; },
          };
          return { res, get statusCode() { return statusCode; }, get payload() { return payload; } };
        };
        const router = new ApiRouter();

        // 1. Unauthenticated blocked 401
        const rUnauth = makeRes();
        let nextOk = false;
        requireAuth({ headers: {} }, rUnauth.res, () => { nextOk = true; });
        assert.equal(rUnauth.statusCode, 401);
        assert.equal(nextOk, false);

        // 2. Owner lists 8 templates (200)
        const ownerToken = signJwt({ sub: "owner-1", email: "o@local", role: "owner" }, process.env.JWT_SECRET);
        const authReq: { headers: { authorization?: string }; user?: { id: string; email: string; role: "owner" | "admin" | "viewer" } } = {
          headers: { authorization: `Bearer ${ownerToken}` },
        };
        requireAuth(authReq, makeRes().res, () => { nextOk = true; });
        assert.equal(nextOk, true);

        const rTpl = makeRes();
        await router.handle({ method: "GET", path: "/api/m6/workflows/templates", user: authReq.user }, rTpl.res);
        assert.equal(rTpl.statusCode, 200);
        assert.equal((rTpl.payload as { templates: unknown[] }).templates.length, 8);

        // 3. Viewer blocked from starting execution (403)
        const rViewer = makeRes();
        await router.handle(
          {
            method: "POST",
            path: "/api/m6/workflows/executions",
            user: { id: "v-1", email: "v@local", role: "viewer" },
            body: { topic: "Fourier series" },
          },
          rViewer.res
        );
        assert.equal(rViewer.statusCode, 403);

        // 4. Path traversal executionId rejected with 400
        const rTrav = makeRes();
        await router.handle(
          { method: "GET", path: "/api/m6/workflows/executions/..%2F..%2Fsecret", user: authReq.user },
          rTrav.res
        );
        assert.equal(rTrav.statusCode, 400);
      } finally {
        if (prevSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = prevSecret;
        if (prevAuth === undefined) delete process.env.AUTH_REQUIRED;
        else process.env.AUTH_REQUIRED = prevAuth;
      }
    });
  });
});
