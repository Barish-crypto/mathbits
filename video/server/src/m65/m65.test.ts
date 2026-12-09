/**
 * M6.5 — Universal Knowledge Traceability Engine Comprehensive Test Suite (Phase N).
 *
 * Covers all positive requirements AND all 7 mandatory negative test cases:
 * - Missing source
 * - Unsupported claim
 * - Contradictory evidence
 * - Invalid relation
 * - Broken artifact reference
 * - Invalid video time range
 * - Stale scene dependency
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { ApiRouter } from "../api/routes.js";
import { closeDb } from "../db/index.js";
import { UniversalArtifactRegistry } from "../m64/index.js";
import {
  analyzeSceneTraces,
  analyzeScriptSegments,
  detectKnowledgeContradictions,
  evaluateScientificGate,
  M65_ENTITY_TYPES,
  M65_RELATION_TYPES,
  UniversalKnowledgeTraceabilityEngine,
  validateDomainVisualization,
  validateTemporalTraceability,
} from "./index.js";

function makeTempM65(prefix: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(dir, "m65.db");
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  const artReg = new UniversalArtifactRegistry({
    db,
    storageRootDir: path.join(dir, "cas"),
    allowedProjectRootDir: path.join(dir, "outputs"),
  });
  const engine = new UniversalKnowledgeTraceabilityEngine({ db, artifactRegistry: artReg });
  return { dir, dbPath, db, artReg, engine };
}

describe("M6.5 Universal Knowledge Traceability Engine", () => {
  it("enforces 18 entity types, 15 relation types, provenance, and rejects invalid relations / missing sources / unverified claims", () => {
    assert.equal(M65_ENTITY_TYPES.length, 18);
    assert.equal(M65_RELATION_TYPES.length, 15);

    const { engine, db, dir } = makeTempM65("m65-graph-");
    try {
      const eTopic = engine.createEntity({
        entity_type: "TOPIC",
        canonical_name: "Fourier Series",
        description: "Decomposition of periodic functions into orthogonal harmonics",
        domain: "mathematics",
        provenance: "m42:mathematics:fourier_series",
        verification_status: "VERIFIED",
      });
      const eFormula = engine.createEntity({
        entity_type: "MATHEMATICAL_FORMULA",
        canonical_name: "Fourier Expansion",
        description: "f(x) = a0/2 + sum(an cos(nx) + bn sin(nx))",
        domain: "mathematics",
        provenance: "m42:mathematics:fourier_series",
        verification_status: "VERIFIED",
        metadata: { formula: "f(x) = a0/2 + sum(an cos(nx) + bn sin(nx))" },
      });

      // Negative: invalid relation type rejected
      assert.throws(
        () =>
          engine.createRelation({
            source_entity_id: eTopic.id,
            target_entity_id: eFormula.id,
            relation_type: "INVENTED_REL" as any,
            provenance: "test",
          }),
        /Invalid M6\.5 relation_type/
      );

      // Negative: VERIFIED CAUSES relation with zero evidence rejected
      assert.throws(
        () =>
          engine.createRelation({
            source_entity_id: eTopic.id,
            target_entity_id: eFormula.id,
            relation_type: "CAUSES",
            verification_status: "VERIFIED",
            evidence_references: [],
            provenance: "test",
          }),
        /zero evidence references/
      );

      // Negative: missing source rejected when registering evidence or claim
      assert.throws(
        () =>
          engine.registerEvidence({
            source_id: "src-missing-404",
            source_location: "p.1",
            finding: "Something",
            evidence_type: "textbook_reference",
          }),
        /missing source_id/
      );

      // Register real consulted textbook source
      const src = engine.registerSource({
        title: "Fourier Analysis — Verified Local Mathematical Model",
        author_or_org: null, // unknown -> null, never invented
        publication_date: null,
        location_ref: "local://domains/plugins/mathematics.ts#fourier_series",
        source_type: "EDUCATIONAL_RESOURCE",
        reliability_assessment: "HIGH",
        consulted: true,
      });

      // Source existence alone does NOT verify a claim without verified evidence!
      assert.throws(
        () =>
          engine.registerClaim({
            claim_text: "Square wave uses odd harmonics only.",
            canonical_concept: "Fourier Series",
            claim_type: "fact",
            domain: "mathematics",
            source_references: [src.id],
            evidence_references: [],
            verification_status: "VERIFIED",
          }),
        /source existence alone does not verify/i
      );

      const ev = engine.registerEvidence({
        source_id: src.id,
        source_location: "buildModel/buildTimeline",
        finding: "Verified odd-harmonic partial sum converges to square wave except Gibbs overshoot at jump discontinuities",
        evidence_type: "mathematical_derivation",
        verification_status: "VERIFIED",
      });

      const claim = engine.registerClaim({
        claim_text: "A periodic square wave decomposes into odd sine harmonics (1, 3, 5, ...).",
        canonical_concept: "Fourier Series",
        claim_type: "derivation",
        domain: "mathematics",
        source_references: [src.id],
        evidence_references: [ev.id],
        verification_status: "VERIFIED",
        limitations: ["Gibbs phenomenon ~9% overshoot persists at jump discontinuities for finite N."],
      });

      const rel = engine.createRelation({
        source_entity_id: eTopic.id,
        target_entity_id: eFormula.id,
        relation_type: "CONTAINS",
        evidence_references: [ev.id],
        verification_status: "VERIFIED",
        provenance: "test",
      });

      assert.equal(claim.verification_status, "VERIFIED");
      assert.equal(rel.relation_type, "CONTAINS");
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("supports many-to-many claim-to-video mappings, rejects broken artifact refs, and validates script/scene/visual/temporal rules", () => {
    const { engine, artReg, db, dir } = makeTempM65("m65-m2m-");
    try {
      const src = engine.registerSource({
        title: "Faraday-Lenz Local Simulation Model",
        location_ref: "local://domains/plugins/physics.ts#electromagnetic_induction",
        source_type: "EDUCATIONAL_RESOURCE",
        reliability_assessment: "HIGH",
        consulted: true,
      });
      const ev = engine.registerEvidence({
        source_id: src.id,
        source_location: "faraday_law",
        finding: "emf = -N * dPhi/dt; negative sign reflects Lenz opposition to flux change",
        evidence_type: "computational_simulation",
        verification_status: "VERIFIED",
      });
      const c1 = engine.registerClaim({
        claim_text: "Faraday's law states induced EMF equals -N dΦ/dt.",
        canonical_concept: "Faraday Law",
        claim_type: "formula",
        domain: "physics",
        source_references: [src.id],
        evidence_references: [ev.id],
        verification_status: "VERIFIED",
        limitations: ["Idealized uniform coil resistance."],
      });
      const c2 = engine.registerClaim({
        claim_text: "Lenz's law sets induced current direction to oppose the change in magnetic flux.",
        canonical_concept: "Lenz Law",
        claim_type: "mechanism",
        domain: "physics",
        source_references: [src.id],
        evidence_references: [ev.id],
        verification_status: "VERIFIED",
      });

      const mp4Art = artReg.registerArtifact({
        type: "FINAL_VIDEO",
        name: "induction_test.mp4",
        job_id: "m65-job-phys",
        owner_id: "owner-1",
        producer: "test",
        content: Buffer.from("synthetic-placeholder-video-bytes"),
        probe_media: false,
      });

      // Negative: broken artifact reference rejected
      assert.throws(
        () =>
          engine.addTraceMapping({
            source_entity_id: c1.id,
            source_stage: "SCIENTIFIC_CLAIM",
            target_entity_id: "scene-1",
            target_stage: "SCENE",
            mapping_type: "EXPLAINED_IN",
            job_id: "m65-job-phys",
            owner_id: "owner-1",
            artifact_id: "uart-broken-999",
          }),
        /Broken artifact_id reference/
      );

      // Many-to-many: 1 claim in 2 scenes, AND 1 scene explaining 2 claims
      engine.addTraceMapping({
        source_entity_id: c1.id,
        source_stage: "SCIENTIFIC_CLAIM",
        target_entity_id: "scene-1",
        target_stage: "SCENE",
        mapping_type: "VISUALIZED_IN",
        supporting_evidence_ids: [ev.id],
        job_id: "m65-job-phys",
        owner_id: "owner-1",
        artifact_id: mp4Art.id,
        scene_id: "scene-1",
        time_start_sec: 0,
        time_end_sec: 15,
      });
      engine.addTraceMapping({
        source_entity_id: c2.id,
        source_stage: "SCIENTIFIC_CLAIM",
        target_entity_id: "scene-1",
        target_stage: "SCENE",
        mapping_type: "VISUALIZED_IN",
        supporting_evidence_ids: [ev.id],
        job_id: "m65-job-phys",
        owner_id: "owner-1",
        artifact_id: mp4Art.id,
        scene_id: "scene-1",
        time_start_sec: 8,
        time_end_sec: 15,
      });
      engine.addTraceMapping({
        source_entity_id: c1.id,
        source_stage: "SCIENTIFIC_CLAIM",
        target_entity_id: "scene-2",
        target_stage: "SCENE",
        mapping_type: "REINFORCED_IN",
        supporting_evidence_ids: [ev.id],
        job_id: "m65-job-phys",
        owner_id: "owner-1",
        artifact_id: mp4Art.id,
        scene_id: "scene-2",
        time_start_sec: 15,
        time_end_sec: 30,
      });

      assert.equal(engine.listTraceMappings({ source_entity_id: c1.id }).length, 2);
      assert.equal(engine.listTraceMappings({ scene_id: "scene-1" }).length, 2);

      // M4.2 real visual validation for physics induction
      const visVal = validateDomainVisualization({
        jobId: "m65-job-phys",
        sceneId: "scene-1",
        domainId: "physics",
        topic: "Electromagnetic induction Faraday Lenz law",
        durationSec: 52,
      });
      assert.equal(visVal.domain_id, "physics");
      assert.equal(visVal.states_match_model, true);
      assert.equal(visVal.geometry_consistent, true);
      assert.ok(visVal.assumptions.length > 0);

      // Negative script cases: unsupported equation + analogy presented as FACT
      const claimsMap = new Map([
        [c1.id, c1],
        [c2.id, c2],
      ]);
      const evMap = new Map([[ev.id, ev]]);
      const scriptIssues = analyzeScriptSegments(
        [
          {
            segment_id: "seg-bad-eq",
            job_id: "m65-job-phys",
            owner_id: "owner-1",
            order_index: 0,
            spoken_text: "Remember that E = mc^2 equals 100 Hz here.",
            content_class: "FACT",
            start_sec: 0,
            end_sec: 5,
            concept_ids: [],
            claim_ids: [],
            evidence_ids: [],
            explanation_strategy: "direct",
            verification_status: "UNVERIFIED",
            required_visual_support: "none",
            uncertainty_markers: [],
            limitations_disclosed: false,
          },
          {
            segment_id: "seg-analogy",
            job_id: "m65-job-phys",
            owner_id: "owner-1",
            order_index: 1,
            spoken_text: "Magnetic flux is like a river flowing through a net.",
            content_class: "FACT",
            start_sec: 5,
            end_sec: 10,
            concept_ids: [],
            claim_ids: [c1.id],
            evidence_ids: [ev.id],
            explanation_strategy: "analogy",
            verification_status: "VERIFIED",
            required_visual_support: "flow",
            uncertainty_markers: [],
            limitations_disclosed: true,
          },
        ],
        claimsMap,
        evMap
      );
      assert.ok(scriptIssues.some((i) => i.code === "UNSUPPORTED_EQUATION"));
      assert.ok(scriptIssues.some((i) => i.code === "UNSUPPORTED_NUMERICAL_STATEMENT"));
      assert.ok(scriptIssues.some((i) => i.code === "ANALOGY_PRESENTED_AS_FACT"));

      // Negative scene cases: misleading undisclosed scale + inverted causal direction
      const sceneIssues = analyzeSceneTraces(
        [
          {
            scene_id: "sc-bad",
            job_id: "m65-job-phys",
            owner_id: "owner-1",
            storyboard_panel_id: "panel-1",
            scene_purpose: "Show magnet",
            concept_ids: ["faraday"],
            claim_ids: [c1.id],
            evidence_ids: [ev.id],
            script_segment_ids: ["seg-1"],
            visual_elements: [{ element_id: "v1", kind: "vector", label: "B" }],
            animation_events: [{ event_id: "a1", action: "move", start_sec: 0, end_sec: 5 }],
            scene_assumptions: [],
            scene_limitations: [],
            scale_is_illustrative: true,
            illustrative_disclosure_present: false,
            causal_direction_verified: false,
            validation_status: "UNVERIFIED",
          },
        ],
        claimsMap,
        evMap
      );
      assert.ok(sceneIssues.some((i) => i.code === "INCORRECT_CAUSAL_DIRECTION"));
      assert.ok(sceneIssues.some((i) => i.code === "MISLEADING_SCALE_UNDISCLOSED"));
      assert.ok(sceneIssues.some((i) => i.code === "MISSING_MODEL_ASSUMPTIONS"));

      // Negative temporal case: exceeds MP4 duration & wrong subtitle scene attribution
      const temporalIssues = validateTemporalTraceability([
        {
          interval_id: "iv-bad",
          job_id: "m65-job-phys",
          video_artifact_id: mp4Art.id,
          actual_video_duration_sec: 30,
          scene_id: "scene-1",
          scene_start_sec: 0,
          scene_end_sec: 35, // exceeds 30s!
          script_segment_id: "seg-1",
          script_start_sec: 0,
          script_end_sec: 10,
          subtitle_cue_start_sec: 1,
          subtitle_cue_end_sec: 5,
          subtitle_scene_id: "scene-99", // wrong scene!
          animation_event_start_sec: 12,
          animation_event_end_sec: 18, // desynced from script [0,10]
          claim_ids: [c1.id],
          claim_start_sec: 12,
          claim_end_sec: 18, // outside explanation window [0,10]!
        },
      ]);
      assert.ok(temporalIssues.some((i) => i.code === "EXCEEDS_ACTUAL_VIDEO_DURATION"));
      assert.ok(temporalIssues.some((i) => i.code === "SUBTITLE_WRONG_SCENE_ATTRIBUTION"));
      assert.ok(temporalIssues.some((i) => i.code === "CLAIM_OUTSIDE_EXPLANATION_WINDOW"));
      assert.ok(temporalIssues.some((i) => i.code === "VISUAL_NARRATION_DESYNC"));
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("detects contradictions, blocks scientific gate, versions claims with M6.4 stale impact & reconstructs historical snapshots", async () => {
    const { engine, artReg, db, dbPath, dir } = makeTempM65("m65-impact-");
    try {
      const src = engine.registerSource({
        title: "Chloroplast Photosynthesis Model",
        location_ref: "local://domains/plugins/biology.ts#photosynthesis",
        source_type: "TEXTBOOK",
        reliability_assessment: "HIGH",
        consulted: true,
      });
      const ev = engine.registerEvidence({
        source_id: src.id,
        source_location: "balanced_equation",
        finding: "6 CO2 + 6 H2O + light -> C6H12O6 + 6 O2",
        evidence_type: "textbook_reference",
        verification_status: "VERIFIED",
      });
      const claim = engine.registerClaim({
        claim_text: "Light-dependent reactions split water in the thylakoid membrane to release O2.",
        canonical_concept: "Photosynthesis",
        claim_type: "mechanism",
        domain: "biology",
        source_references: [src.id],
        evidence_references: [ev.id],
        verification_status: "VERIFIED",
      });

      // Register M6.4 script -> MP4 dependency chain
      const scriptArt = artReg.registerArtifact({
        type: "SCRIPT",
        name: "photo_script.txt",
        job_id: "m65-job-bio",
        owner_id: "owner-1",
        producer: "scriptwriter",
        content: "Light reactions in thylakoid release oxygen.",
      });
      const mp4Art = artReg.registerArtifact({
        type: "FINAL_VIDEO",
        name: "photo_v1.mp4",
        job_id: "m65-job-bio",
        owner_id: "owner-1",
        producer: "ffmpeg",
        dependency_artifact_ids: [scriptArt.id],
        content: Buffer.from("mp4-v1-bytes"),
        probe_media: false,
      });

      engine.addTraceMapping({
        source_entity_id: claim.id,
        source_stage: "SCIENTIFIC_CLAIM",
        target_entity_id: "seg-bio-1",
        target_stage: "SCRIPT_SEGMENT",
        mapping_type: "EXPLAINED_BY",
        job_id: "m65-job-bio",
        owner_id: "owner-1",
        artifact_id: scriptArt.id,
      });
      engine.addTraceMapping({
        source_entity_id: "seg-bio-1",
        source_stage: "SCRIPT_SEGMENT",
        target_entity_id: "scene-bio-1",
        target_stage: "SCENE",
        mapping_type: "VISUALIZED_IN",
        job_id: "m65-job-bio",
        owner_id: "owner-1",
        scene_id: "scene-bio-1",
      });

      // Capture historical snapshot at v1
      const snapV1 = engine.captureVideoKnowledgeSnapshot({
        jobId: "m65-job-bio",
        videoArtifactId: mp4Art.id,
        videoSha256: mp4Art.content_hash,
        topic: "Photosynthesis",
        domain: "biology",
      });
      assert.equal(snapV1.claim_versions[claim.id], 1);

      // Update claim to v2 -> verify impact traces through script, scene, AND transitive M6.4 MP4 artifact!
      const { claim: v2, impact } = engine.updateClaimVersion(
        claim.id,
        {
          claim_text: "Light-dependent reactions oxidize H2O at Photosystem II in the thylakoid membrane to release O2, ATP, and NADPH.",
          limitations: ["Simplified C3 photosynthesis overview; omits C4/CAM pathways."],
        },
        { reason: "Added Photosystem II and ATP/NADPH specificity", actor: "fact-checker" }
      );
      assert.equal(v2.version, 2);
      assert.equal(impact.auto_modified_artifacts, false);
      assert.ok(impact.dependent_script_segments.includes("seg-bio-1"));
      assert.ok(impact.dependent_scenes.includes("scene-bio-1"));
      assert.ok(impact.stale_artifact_ids.includes(scriptArt.id));
      assert.ok(impact.stale_artifact_ids.includes(mp4Art.id));
      assert.ok(impact.affected_video_versions.includes(mp4Art.id));

      // Verify immutable version history preserved v1 & v2
      const hist = engine.getVersionHistory("CLAIM", claim.id);
      assert.deepEqual(
        hist.map((h) => h.new_version),
        [1, 2]
      );

      // Historical video reconstruction restores v1 claim state accurately
      const reconstructed = engine.reconstructVideoKnowledgeState("m65-job-bio");
      assert.ok(reconstructed);
      assert.equal(reconstructed.claim_versions[claim.id], 1);

      // Negative: Contradictory evidence + critical contradicted claim MUST block scientific gate
      const contraClaim = engine.registerClaim({
        claim_text: "Plants release CO2 as the primary product of light-dependent water splitting.",
        canonical_concept: "Photosynthesis",
        claim_type: "fact",
        domain: "biology",
        critical: true,
        source_references: [src.id],
        evidence_references: [ev.id],
        verification_status: "CONTRADICTED",
        contradictory_claim_ids: [claim.id],
      });
      const contradictions = detectKnowledgeContradictions({
        entities: engine.listEntities(),
        relations: engine.listRelations(),
        claims: [v2, contraClaim],
        evidence: [ev],
      });
      assert.ok(contradictions.some((f) => f.category === "CONFLICTING_CLAIMS"));

      const gate = evaluateScientificGate({
        claims: [v2, contraClaim],
        scriptIssues: [],
        sceneIssues: [],
        visualValidations: [],
        temporalIssues: [],
        contradictions,
      });
      assert.equal(gate.gate_decision, "BLOCKED");
      assert.equal(gate.verdict, "CONTRADICTED");
      assert.equal(gate.human_review_status, "NOT_VERIFIED");

      // API authorization check: viewer cannot POST /api/m6/traceability/claims (403)
      const router = new ApiRouter(dbPath);
      let statusCode = 200;
      await router.handle(
        {
          method: "POST",
          path: "/api/m6/traceability/claims",
          body: { claim_text: "x", canonical_concept: "y", domain: "biology" },
          user: { id: "v1", email: "v@x.com", role: "viewer" },
        },
        {
          status(c: number) {
            statusCode = c;
            return this;
          },
          json() {},
        }
      );
      assert.equal(statusCode, 403);
    } finally {
      closeDb(dbPath);
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
