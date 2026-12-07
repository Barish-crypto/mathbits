import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { closeDb } from "../db/index.js";
import { runResearchJob } from "../research/workflow.js";
import {
  buildTeacherGraphContext,
  detectDuplicateNodes,
  explainPath,
  extractSubgraph,
  getNeighbors,
  getNode,
  graphStats,
  listRelationTypes,
  proposeRelationship,
  resolveConcept,
  reviewProposedEdge,
  seedGradientDescentSubgraph,
  shortestPath,
  upsertEdge,
  upsertNode,
  validateGraph,
  attachResearchEvidenceToMatchingEdges,
} from "./index.js";

const TEST_DB = path.join(os.tmpdir(), `kg-m303-${process.pid}.db`);
let previousDb: string | undefined;

before(() => {
  previousDb = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = TEST_DB;
  closeDb();
  try {
    fs.unlinkSync(TEST_DB);
  } catch {
    /* fresh */
  }
  seedGradientDescentSubgraph();
});

after(() => {
  closeDb(TEST_DB);
  try {
    fs.unlinkSync(TEST_DB);
  } catch {
    /* ignore */
  }
  if (previousDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = previousDb;
});

describe("M30.3 knowledge graph", () => {
  it("seeds gradient descent subgraph with honest statuses", () => {
    const gd = getNode("kg-gradient-descent");
    assert.ok(gd);
    assert.equal(gd!.nodeType, "MATHEMATICAL_MODEL");
    const stats = graphStats();
    assert.ok(stats.nodes >= 14);
    assert.ok(stats.edges >= 15);
    assert.equal(stats.verified, 0);
  });

  it("has extensible relationship registry", () => {
    assert.ok(listRelationTypes().some((t) => t.type === "PREREQUISITE_OF" && t.acyclic));
    assert.ok(listRelationTypes().some((t) => t.type === "CORRELATES_WITH" && !t.allowsCausalInterpretation));
  });

  it("resolves concepts by canonical name and alias", () => {
    const r = resolveConcept("Gradient Descent");
    assert.ok(r.candidates.some((c) => c.node.id === "kg-gradient-descent"));
    const alias = resolveConcept("GD");
    assert.ok(alias.candidates.some((c) => c.node.id === "kg-gradient-descent"));
  });

  it("lists neighbors and explains paths without claiming causation", () => {
    const nbs = getNeighbors("kg-gradient-descent");
    assert.ok(nbs.length >= 3);
    const path = shortestPath("kg-derivatives", "kg-gradient-descent");
    assert.ok(path);
    assert.equal(path!.notDirectCausation, true);
    const text = explainPath(path!);
    assert.match(text, /PREREQUISITE_OF|REQUIRES/);
    assert.match(text, /warning:/i);
  });

  it("rejects VERIFIED without privilege and evidence", () => {
    assert.throws(() =>
      upsertEdge({
        id: "edge-bad-verified",
        sourceNodeId: "kg-gradients",
        targetNodeId: "kg-learning-rate",
        relationshipType: "ASSOCIATED_WITH",
        description: "should fail",
        conditions: [],
        assumptions: [],
        evidenceRefs: [],
        sourceReferences: [],
        verificationStatus: "VERIFIED",
        lifecycle: "ACTIVE",
        provenance: { origin: "manual" },
        allowVerifiedWrite: false,
      })
    );
  });

  it("keeps proposals UNVERIFIED until review; approve does not auto-verify", () => {
    const proposed = proposeRelationship({
      sourceNodeId: "kg-gradient-descent",
      targetNodeId: "kg-convexity",
      relationshipType: "COMPARED_WITH",
      description: "Proposed comparison only",
    });
    assert.equal(proposed.lifecycle, "PROPOSED");
    assert.equal(proposed.verificationStatus, "UNVERIFIED");
    const active = reviewProposedEdge(proposed.id, "approve");
    assert.equal(active.lifecycle, "ACTIVE");
    assert.notEqual(active.verificationStatus, "VERIFIED");
  });

  it("detects acyclic violations for hierarchy types", () => {
    assert.throws(() =>
      upsertEdge({
        id: "edge-cycle-test",
        sourceNodeId: "kg-optimization",
        targetNodeId: "kg-gradient-descent",
        relationshipType: "BELONGS_TO",
        description: "would cycle with existing BELONGS_TO",
        conditions: [],
        assumptions: [],
        evidenceRefs: [
          {
            evidenceId: "ev-x",
            edgeId: "edge-cycle-test",
            note: "x",
            verificationStatus: "UNVERIFIED",
          },
        ],
        sourceReferences: [],
        verificationStatus: "UNVERIFIED",
        lifecycle: "ACTIVE",
        provenance: { origin: "manual" },
      })
    );
  });

  it("validateGraph runs without fabricated issues on seed", () => {
    const issues = validateGraph();
    assert.ok(!issues.some((i) => i.code === "proposed_marked_verified"));
    assert.ok(!issues.some((i) => i.code === "broken_provenance"));
  });

  it("duplicate detector flags exact canonical collisions as review-needed", () => {
    upsertNode({
      id: "kg-dup-gd-test",
      nodeType: "CONCEPT",
      canonicalName: "Gradient Descent",
      aliases: [],
      description: "Intentional duplicate for test",
      language: "en",
      domainIds: ["mathematics"],
      definitions: [],
      attributes: {},
      tags: [],
      status: "active",
      provenance: { origin: "manual" },
      sourceReferences: [],
    });
    const dups = detectDuplicateNodes();
    assert.ok(dups.some((d) => d.reason === "exact_canonical"));
  });

  it("subgraph extraction is bounded", () => {
    const sub = extractSubgraph("kg-gradient-descent", 1);
    assert.ok(sub.center);
    assert.ok(sub.nodes.length >= 3);
    assert.ok(sub.nodes.length <= 60);
  });

  it("teacher context preserves uncertainty notes", () => {
    const ctx = buildTeacherGraphContext("kg-gradient-descent");
    assert.ok(ctx);
    assert.match(ctx!.conceptMapMarkdown, /Gradient Descent/);
    assert.ok(ctx!.uncertaintyNotes.some((n) => /ANALOGOUS_TO/i.test(n)));
  });

  it("bridges M30.2 research evidence without verifying edges", async () => {
    const job = await runResearchJob({
      query: "Gradient Descent hoạt động như thế nào?",
      preferLocalOnly: true,
      persist: false,
    });
    const before = graphStats().verified;
    const result = attachResearchEvidenceToMatchingEdges(job, {
      focusNodeId: "kg-gradient-descent",
    });
    assert.ok(result.updatedEdgeIds.length >= 1);
    assert.equal(graphStats().verified, before);
  });
});
