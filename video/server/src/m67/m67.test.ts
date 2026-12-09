import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { ApiRouter } from "../api/routes.js";
import { getSharedM64Registry } from "../m64/index.js";
import { getSharedM65Engine } from "../m65/index.js";
import { getSharedM66Engine } from "../m66/index.js";
import {
  UniversalTemplateEngine,
  buildDefaultTemplateLibrary,
  composeWorkflowFromComponents,
  listSceneComponents,
  validateProductionTemplate,
} from "./index.js";

function makeIsolatedM67() {
  const db = new DatabaseSync(":memory:");
  const artifactRegistry = getSharedM64Registry({ db });
  const traceabilityEngine = getSharedM65Engine({ db });
  const multiJobEngine = getSharedM66Engine({ db });
  const engine = new UniversalTemplateEngine({
    db,
    artifactRegistry,
    traceabilityEngine,
    multiJobEngine,
    seedLibrary: true,
  });
  return { db, artifactRegistry, traceabilityEngine, multiJobEngine, engine };
}

function layer(report: ReturnType<typeof validateProductionTemplate>, name: string) {
  return report.layers.find((l) => l.layer === name);
}

describe("M6.7 — Universal Production Template & Workflow Intelligence Engine", () => {
  it("seeds all 68 domain-aware templates across 9 disciplines with honest capability matrix", () => {
    const { engine } = makeIsolatedM67();
    const all = engine.listTemplates();
    assert.equal(all.length, 68, "Should seed exactly 68 templates across 9 domains");

    const coverage = engine.getDomainCoverageMatrix();
    assert.equal(coverage.length, 9, "Should cover all 9 requested disciplines");

    const byCat = Object.fromEntries(coverage.map((c) => [c.category, c]));
    assert.equal(byCat.MATHEMATICS?.total, 9);
    assert.equal(byCat.PHYSICS?.total, 9);
    assert.equal(byCat.CHEMISTRY?.total, 8);
    assert.equal(byCat.BIOLOGY?.total, 8);
    assert.equal(byCat.ASTRONOMY?.total, 7);
    assert.equal(byCat.COMPUTER_SCIENCE?.total, 9);
    assert.equal(byCat.ENGINEERING?.total, 6);
    assert.equal(byCat.EARTH_SCIENCE_GEOGRAPHY?.total, 6);
    assert.equal(byCat.ECONOMICS?.total, 6);

    // Unsupported domains MUST NOT be misrepresented as implemented
    for (const unsupCat of ["ENGINEERING", "EARTH_SCIENCE_GEOGRAPHY", "ECONOMICS"] as const) {
      assert.equal(byCat[unsupCat]?.implemented, 0);
      assert.equal(byCat[unsupCat]?.unsupported, byCat[unsupCat]?.total);
    }

    // Supported domains have real IMPLEMENTED templates
    assert.ok((byCat.MATHEMATICS?.implemented ?? 0) >= 2);
    assert.ok((byCat.PHYSICS?.implemented ?? 0) >= 2);
    assert.ok((byCat.BIOLOGY?.implemented ?? 0) >= 2);
    assert.ok((byCat.COMPUTER_SCIENCE?.implemented ?? 0) >= 2);
  });

  it("validates 6 layers and rejects invalid schemas, unsupported-as-implemented claims, and GPU-on-CPU templates", () => {
    const library = buildDefaultTemplateLibrary();
    const fourier = library.find((t) => t.template_id === "tpl-math-fourier-signal")!;
    assert.ok(fourier);
    const valid = validateProductionTemplate(fourier);
    assert.equal(valid.ok, true);
    assert.equal(layer(valid, "STRUCTURAL")?.ok, true);
    assert.equal(layer(valid, "WORKFLOW")?.ok, true);
    assert.equal(layer(valid, "DOMAIN")?.ok, true);
    assert.equal(layer(valid, "KNOWLEDGE")?.ok, true);
    assert.equal(layer(valid, "RESOURCE")?.ok, true);
    assert.equal(layer(valid, "QUALITY")?.ok, true);

    // 1. Reject unsupported domain pretending to be IMPLEMENTED
    const fakeEcon = library.find((t) => t.template_id === "tpl-econ-supply-demand")!;
    const badDomain = validateProductionTemplate({
      ...fakeEcon,
      capability_status: "IMPLEMENTED",
    });
    assert.equal(badDomain.ok, false);
    assert.equal(layer(badDomain, "DOMAIN")?.ok, false);

    // 2. Reject template requiring GPU VRAM on CPU-only host
    const badResource = validateProductionTemplate({
      ...fourier,
      resource_profile: { ...fourier.resource_profile, vram_mb: 4096 },
    });
    assert.equal(badResource.ok, false);
    assert.equal(layer(badResource, "RESOURCE")?.ok, false);

    // 3. Reject template with disabled claim provenance & broken semver
    const badKnowledge = validateProductionTemplate({
      ...fourier,
      version: "not-semver",
      knowledge_policy: { ...fourier.knowledge_policy, require_claim_provenance: false },
    });
    assert.equal(badKnowledge.ok, false);
    assert.equal(layer(badKnowledge, "STRUCTURAL")?.ok, false);
    assert.equal(layer(badKnowledge, "KNOWLEDGE")?.ok, false);
  });

  it("enforces immutable versioning, M6.4 artifact snapshot registration, comparison, and rollback", () => {
    const { engine, artifactRegistry } = makeIsolatedM67();
    const v1 = engine.getTemplate("tpl-math-fourier-signal", "1.0.0");
    assert.ok(v1);
    assert.equal(v1.state, "ACTIVE");

    // Mutating active version in-place must throw
    assert.throws(() => engine.attemptMutateActiveVersion("tpl-math-fourier-signal", "1.0.0"), /M67_IMMUTABLE_ACTIVE_VERSION/);

    // Update creates a new immutable version 1.1.0 with an additional component
    const v11 = engine.createNewVersion(
      "tpl-math-fourier-signal",
      "1.1.0",
      {
        description: "Fourier series template with explicit misconception correction and limitations.",
        component_ids: [...v1.component_ids, "real_world_application"],
      },
      { reason: "Add real-world signal processing example", actor: "qa_tester", activate: true }
    );
    assert.equal(v11.version, "1.1.0");
    assert.equal(v11.state, "ACTIVE");

    // Historical v1.0.0 is still intact and retrievable unchanged
    const v1After = engine.getTemplate("tpl-math-fourier-signal", "1.0.0");
    assert.equal(v1After?.description, v1.description);
    assert.equal(v1After?.component_ids.length, v1.component_ids.length);

    // Compare 1.0.0 vs 1.1.0
    const diff = engine.compareVersions("tpl-math-fourier-signal", "1.0.0", "1.1.0");
    assert.ok(diff.added_components.includes("real_world_application"));
    assert.ok(diff.changed_fields.includes("description"));

    // Rollback creates a new version 1.1.1 preserving full history
    const rolled = engine.rollbackToVersion("tpl-math-fourier-signal", "1.0.0", "1.1.1", {
      actor: "qa_tester",
      reason: "Rollback regression test",
    });
    assert.equal(rolled.version, "1.1.1");
    assert.equal(rolled.description, v1.description);
    assert.equal(engine.getVersionHistory("tpl-math-fourier-signal").length, 3);

    // M6.4 artifact registry recorded template snapshot
    const search = artifactRegistry.searchArtifacts("tpl-math-fourier-signal");
    assert.ok(search.artifacts.length >= 1, "Template version should be registered in M6.4 Artifact Registry");
  });

  it("composes typed 14-component workflows and rejects missing component dependencies", () => {
    const components = listSceneComponents();
    assert.equal(components.length, 14, "Must expose all 14 scene components");

    // Valid composition compiles to a valid M6.2 WorkflowDefinition DAG
    const composed = composeWorkflowFromComponents({
      templateId: "test_composed_tpl",
      version: "1.0.0",
      name: "Test Composed",
      componentIds: [
        "opening_hook",
        "context_introduction",
        "concept_explanation",
        "visual_demonstration",
        "limitations",
        "summary",
        "closing",
      ],
    });
    assert.equal(composed.ok, true);
    if (composed.ok) {
      assert.ok(composed.workflow.nodes.length >= 7);
      assert.ok(composed.totalEstimatedDurationSec > 0);
    }

    // Invalid composition: simulation depends on visual_demonstration which is missing
    const broken = composeWorkflowFromComponents({
      templateId: "test_broken_tpl",
      version: "1.0.0",
      name: "Broken",
      componentIds: ["opening_hook", "simulation"],
    });
    assert.equal(broken.ok, false);
    if (!broken.ok) {
      assert.ok(broken.errors.some((e) => e.includes("requires missing dependency")));
    }
  });

  it("runs 10-step adaptive template selection across Math, Physics, Biology, CS, and UNSUPPORTED Economics", () => {
    const { engine } = makeIsolatedM67();

    const mathSel = engine.selectTemplate({ topic: "Fourier series harmonic decomposition" });
    assert.equal(mathSel.selected?.template_id, "tpl-math-fourier-signal");
    assert.equal(mathSel.match_tier, "EXACT_MATCH");
    assert.ok(mathSel.alternatives.length >= 1);

    const physSel = engine.selectTemplate({ topic: "Electromagnetic induction Faraday law Lenz law" });
    assert.equal(physSel.selected?.template_id, "tpl-phys-electromagnetism");
    assert.equal(physSel.match_tier, "EXACT_MATCH");

    const bioSel = engine.selectTemplate({ topic: "Photosynthesis chloroplast light reactions Calvin cycle" });
    assert.equal(bioSel.selected?.template_id, "tpl-bio-photosynthesis");
    assert.equal(bioSel.match_tier, "EXACT_MATCH");

    const csSel = engine.selectTemplate({ topic: "Neural network backpropagation chain rule gradients" });
    assert.equal(csSel.selected?.template_id, "tpl-cs-neural-networks");
    assert.equal(csSel.match_tier, "EXACT_MATCH");

    // Unsupported domain MUST return UNSUPPORTED and executable=false
    const econPlan = engine.buildAdaptiveProductionPlan({
      topic: "Supply and demand equilibrium elasticity",
      domain_hint: "economics",
    });
    assert.equal(econPlan.capability_status, "UNSUPPORTED");
    assert.equal(econPlan.executable, false);
    assert.ok(econPlan.missing_capabilities.length > 0);
  });

  it("integrates template execution with M6.6 multi-job engine, preserves historical template version, tracks MEASURED/UNKNOWN performance, and generates bounded recommendations", async () => {
    const { engine } = makeIsolatedM67();

    // Execute with v1.0.0
    const run1 = await engine.executeTemplateProduction(
      {
        topic: "Fourier series square wave synthesis",
        complexity: "advanced",
        desired_duration_sec: 55,
      },
      async ({ plan, template, jobId }) => {
        assert.equal(template.template_id, "tpl-math-fourier-signal");
        assert.equal(template.version, "1.0.0");
        assert.equal(plan.executable, true);
        return {
          status: "COMPLETED",
          workflow_execution_id: `wf-${jobId}`,
          artifact_ids: [`art-${jobId}`],
          scientific_qc_verdict: "PASS",
          technical_qc_verdict: "PASS",
          render_duration_ms: 4200,
          measured_cpu_ms: 850,
          measured_peak_ram_mb: 310,
        };
      }
    );
    assert.equal(run1.execution.status, "COMPLETED");
    assert.equal(run1.execution.template_version, "1.0.0");

    // Now publish v1.1.0 — historical execution MUST still reference v1.0.0!
    engine.createNewVersion(
      "tpl-math-fourier-signal",
      "1.1.0",
      { description: "Updated v1.1.0" },
      { reason: "Upgrade test", actor: "qa", activate: true }
    );
    const history = engine.listTemplateExecutions({ template_id: "tpl-math-fourier-signal" });
    assert.equal(history.length, 1);
    assert.equal(history[0]?.template_version, "1.0.0", "Historical job must retain exact original template version");

    // Performance intelligence separates MEASURED / ESTIMATED / UNKNOWN
    const perf = engine.getTemplatePerformance("tpl-math-fourier-signal", "1.0.0");
    assert.equal(perf.measured.total_executions, 1);
    assert.equal(perf.measured.workflow_success_rate, 1);
    assert.equal(perf.measured.paid_api_cost_usd, 0);
    assert.equal(perf.unknown.audience_engagement_rate, "UNKNOWN", "Must never fabricate audience engagement metrics");

    // Blocked execution for unsupported template
    const blockedRun = await engine.executeTemplateProduction(
      { topic: "Macroeconomic inflation Phillips curve", domain_hint: "economics" },
      async () => {
        throw new Error("Should not execute producer for UNSUPPORTED template");
      }
    );
    assert.equal(blockedRun.execution.status, "BLOCKED");

    // Bounded recommendations never auto-modify ACTIVE templates
    const recs = engine.generateRecommendations("tpl-math-fourier-signal");
    assert.ok(recs.length >= 1);
    for (const r of recs) {
      assert.equal(r.auto_applied, false);
      assert.equal(r.status, "PENDING_REVIEW");
      assert.ok(r.evidence.length > 0);
      assert.ok(r.validation_requirement.length > 0);
    }
  });

  it("enforces viewer 403 RBAC on M6.7 template version/recommendation mutation APIs", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m67-api-test-"));
    const dbPath = path.join(tmpDir, "m67_api.sqlite");
    const router = new ApiRouter(dbPath);
    try {
      const invoke = async (method: string, url: string, role: "viewer" | "admin", body?: Record<string, unknown>) => {
        let status = 200;
        let payload: any = null;
        const req: any = {
          method,
          url,
          path: url.split("?")[0],
          query: {},
          body: body ?? {},
          headers: {},
          user: { id: `u-${role}`, email: `${role}@x.com`, role },
        };
        const res: any = {
          status(code: number) {
            status = code;
            return this;
          },
          json(data: unknown) {
            payload = data;
            return this;
          },
          send(data: unknown) {
            payload = data;
            return this;
          },
          setHeader() {},
        };
        await router.handle(req, res);
        return { status, payload };
      };

      const overview = await invoke("GET", "/api/m6/templates/v2/overview", "viewer");
      assert.equal(overview.status, 200);
      assert.equal(overview.payload.totalTemplates, 68);

      const plan = await invoke("POST", "/api/m6/templates/v2/plan", "viewer", {
        topic: "Photosynthesis chloroplast light reactions",
      });
      assert.equal(plan.status, 200);
      assert.equal(plan.payload.plan.selected_template_id, "tpl-bio-photosynthesis");

      const viewerMutate = await invoke("POST", "/api/m6/templates/v2/tpl-math-fourier-signal/version", "viewer", {
        new_version: "1.2.0",
        reason: "Unauthorized viewer attempt",
      });
      assert.equal(viewerMutate.status, 403);

      const viewerRec = await invoke("POST", "/api/m6/templates/v2/tpl-math-fourier-signal/recommendations", "viewer");
      assert.equal(viewerRec.status, 403);

      const adminRec = await invoke("POST", "/api/m6/templates/v2/tpl-math-fourier-signal/recommendations", "admin");
      assert.equal(adminRec.status, 201);
      assert.ok(Array.isArray(adminRec.payload.recommendations));
    } finally {
      try {
        (router as any).db?.close?.();
      } catch {}
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
