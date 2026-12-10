import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";

import {
  M87ExperienceComposerEngine,
  M87_TEMPLATE_REGISTRY,
  validateM87Experience,
} from "./index.js";
import { handleM69V1Request, type M69ApiResponse } from "../m69/router.js";

async function invokeM69(
  db: DatabaseSync,
  method: string,
  reqPath: string,
  body?: Record<string, unknown>
): Promise<{ status: number; json: Record<string, unknown> }> {
  let status = 200;
  let payload: Record<string, unknown> = {};
  const res: M69ApiResponse = {
    status(s: number) {
      status = s;
      return this;
    },
    json(j: unknown) {
      payload = (j ?? {}) as Record<string, unknown>;
    },
  };
  const handled = await handleM69V1Request(
    db,
    { method, path: reqPath, user: { id: "m87-tester", email: "m87@local", role: "admin" as const }, body },
    res
  );
  assert.ok(handled, `Expected M6.9 router to handle ${method} ${reqPath}`);
  return { status, json: payload };
}

describe("M8.7 — Multi-Modal Experience Composer", () => {
  describe("1. Semantic Composition & Template Selection", () => {
    it("Bitcoin topic produces a Proof of Work experience with zero neural-network leakage", async () => {
      const composer = new M87ExperienceComposerEngine();
      const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

      assert.equal(exp.validation.valid, true);
      assert.equal(exp.domain, "cryptography");
      assert.equal(exp.templateId, "algorithm_explanation");
      assert.ok(exp.scenes.length >= 5);
      assert.ok(exp.scenes.every((s) => s.modelBinding?.modelId === "sim_bitcoin_pow"));

      const combinedText = JSON.stringify(exp.scenes).toLowerCase();
      assert.ok(!combinedText.includes("neural network"), "Bitcoin experience must NEVER leak neural-network content");
      assert.ok(!combinedText.includes("backpropagation"), "Bitcoin experience must NEVER leak backpropagation");
      assert.equal(exp.validation.masteryHonestyNotice, "PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY");
    });

    it("Genetic Algorithm topic uses 3-scene genalg_* curated blueprint aligned with Vietnamese localization", async () => {
      const composer = new M87ExperienceComposerEngine();
      const ga = await composer.composeFromTopic({ topic: "Genetic Algorithm" });

      assert.equal(ga.validation.valid, true);
      assert.equal(ga.domain, "algorithms");
      assert.equal(ga.scenes.length, 3);
      for (const key of ["genalg_population", "genalg_crossover_mutation", "genalg_convergence"]) {
        assert.ok(ga.scenes.some((s) => s.sceneId.includes(key)), `Missing curated scene key ${key} in sceneId`);
      }
      assert.ok(ga.scenes.every((s) => s.modelBinding?.modelId === "sim_genetic_algorithm"));
    });

    it("Wave-30 topics (Dijkstra, Fourier, Ideal Gas, Pendulum) use curated 3-scene blueprints aligned with videoLocalization keys", async () => {
      const composer = new M87ExperienceComposerEngine();
      const cases = [
        {
          topic: "Dijkstra Shortest Path",
          expectedDomain: "algorithms",
          expectedTemplate: "algorithm_explanation",
          expectedModelId: "sim_network_routing",
          expectedKeys: ["dijkstra_graph_init", "dijkstra_greedy_relax", "dijkstra_optimal_limit"],
        },
        {
          topic: "Fourier Transform",
          expectedDomain: "mathematics",
          expectedTemplate: "mathematics_lesson",
          expectedModelId: "sim_mathematical_dynamics",
          expectedKeys: ["fourier_signal_mix", "fourier_spectrum_split", "fourier_fft_world"],
        },
        {
          topic: "Ideal Gas Law",
          expectedDomain: "physics",
          expectedTemplate: "physics_experiment",
          expectedModelId: "phys_ideal_gas",
          expectedKeys: ["idealgas_pv_nrt", "idealgas_boyle_charles", "idealgas_real_limits"],
        },
        {
          topic: "Simple Pendulum",
          expectedDomain: "physics",
          expectedTemplate: "physics_experiment",
          expectedModelId: "phys_pendulum",
          expectedKeys: ["pendulum_period_formula", "pendulum_energy_swap", "pendulum_small_angle"],
        },
      ] as const;

      for (const tc of cases) {
        const exp = await composer.composeFromTopic({ topic: tc.topic });
        assert.equal(exp.validation.valid, true, `Expected valid experience for "${tc.topic}"`);
        assert.equal(exp.domain, tc.expectedDomain);
        assert.equal(exp.templateId, tc.expectedTemplate);
        assert.equal(exp.scenes.length, 3, `Expected 3 curated scenes for "${tc.topic}"`);
        for (const key of tc.expectedKeys) {
          assert.ok(
            exp.scenes.some((s) => s.sceneId.includes(key)),
            `Missing curated scene key ${key} in sceneId for "${tc.topic}"`
          );
        }
        assert.ok(
          exp.scenes.every((s) => s.modelBinding?.modelId === tc.expectedModelId),
          `Expected all scenes for "${tc.topic}" to bind to ${tc.expectedModelId}`
        );
      }
    });

    it("Wave-37 topics (Bayes Theorem, Black Hole Event Horizon, DNA Replication, PageRank Algorithm) use curated 3-scene blueprints aligned with videoLocalization keys", async () => {
      const composer = new M87ExperienceComposerEngine();
      const cases = [
        {
          topic: "Bayes Theorem",
          expectedDomain: "mathematics",
          expectedTemplate: "mathematics_lesson",
          expectedModelId: "sim_probability_sampling",
          expectedKeys: ["bayes_prior_trap", "bayes_formula_update", "bayes_real_world"],
        },
        {
          topic: "Black Hole Event Horizon",
          expectedDomain: "astronomy",
          expectedTemplate: "spatial_3d_exploration",
          expectedModelId: "space_planetary_orbit",
          expectedKeys: ["bh_schwarzschild_radius", "bh_time_dilation", "bh_spaghettification"],
        },
        {
          topic: "DNA Replication",
          expectedDomain: "biology",
          expectedTemplate: "biology_lesson",
          expectedModelId: "bio_dna_replication",
          expectedKeys: ["dna_helix_pairing", "dna_strand_separation", "dna_interactive_translation"],
        },
        {
          topic: "PageRank Algorithm",
          expectedDomain: "algorithms",
          expectedTemplate: "algorithm_explanation",
          expectedModelId: "sim_network_routing",
          expectedKeys: ["pr_link_votes", "pr_damping_surfer", "pr_power_iteration"],
        },
      ] as const;

      for (const tc of cases) {
        const exp = await composer.composeFromTopic({ topic: tc.topic });
        assert.equal(exp.validation.valid, true, `Expected valid experience for "${tc.topic}"`);
        assert.equal(exp.domain, tc.expectedDomain);
        assert.equal(exp.templateId, tc.expectedTemplate);
        assert.equal(exp.scenes.length, 3, `Expected 3 curated scenes for "${tc.topic}"`);
        for (const key of tc.expectedKeys) {
          assert.ok(
            exp.scenes.some((s) => s.sceneId.includes(key)),
            `Missing curated scene key ${key} in sceneId for "${tc.topic}"`
          );
        }
        assert.ok(
          exp.scenes.every((s) => s.modelBinding?.modelId === tc.expectedModelId),
          `Expected all scenes for "${tc.topic}" to bind to ${tc.expectedModelId}`
        );
      }
    });

    it("Wave-50 topics (Fibonacci and Golden Ratio, CRISPR Gene Editing, Quantum Entanglement) use curated 3-scene blueprints aligned with videoLocalization keys", async () => {
      const composer = new M87ExperienceComposerEngine();
      const cases = [
        {
          topic: "Fibonacci and Golden Ratio",
          expectedDomain: "mathematics",
          expectedTemplate: "mathematics_lesson",
          expectedModelId: "sim_mathematical_dynamics",
          expectedKeys: ["fib_sequence_growth", "fib_golden_ratio_phi", "fib_nature_spiral"],
        },
        {
          topic: "CRISPR Gene Editing",
          expectedDomain: "biology",
          expectedTemplate: "biology_lesson",
          expectedModelId: "bio_dna_replication",
          expectedKeys: ["crispr_guide_rna", "crispr_cas9_cut", "crispr_dna_repair"],
        },
        {
          topic: "Quantum Entanglement",
          expectedDomain: "physics",
          expectedTemplate: "physics_experiment",
          expectedModelId: "phys_pendulum",
          expectedKeys: ["qe_spooky_pair", "qe_bell_inequality", "qe_no_ftl_limit"],
        },
      ] as const;

      for (const tc of cases) {
        const exp = await composer.composeFromTopic({ topic: tc.topic });
        assert.equal(exp.validation.valid, true, `Expected valid experience for "${tc.topic}"`);
        assert.equal(exp.domain, tc.expectedDomain);
        assert.equal(exp.templateId, tc.expectedTemplate);
        assert.equal(exp.scenes.length, 3, `Expected 3 curated scenes for "${tc.topic}"`);
        for (const key of tc.expectedKeys) {
          assert.ok(
            exp.scenes.some((s) => s.sceneId.includes(key)),
            `Missing curated scene key ${key} in sceneId for "${tc.topic}"`
          );
        }
        assert.ok(
          exp.scenes.every((s) => s.modelBinding?.modelId === tc.expectedModelId),
          `Expected all scenes for "${tc.topic}" to bind to ${tc.expectedModelId}`
        );
      }
    });

    it("Wave-55 topics (Game Theory Prisoner Dilemma, Double Slit Experiment, Neural Attention Transformer) use curated 3-scene blueprints aligned with videoLocalization keys", async () => {
      const composer = new M87ExperienceComposerEngine();
      const cases = [
        {
          topic: "Game Theory Prisoner Dilemma",
          expectedDomain: "mathematics",
          expectedTemplate: "mathematics_lesson",
          expectedModelId: "sim_mathematical_dynamics",
          expectedKeys: ["gt_payoff_matrix", "gt_nash_equilibrium", "gt_tit_for_tat"],
        },
        {
          topic: "Double Slit Experiment",
          expectedDomain: "physics",
          expectedTemplate: "physics_experiment",
          expectedModelId: "phys_pendulum",
          expectedKeys: ["ds_wave_fringes", "ds_single_electron", "ds_observer_collapse"],
        },
        {
          topic: "Neural Attention Transformer",
          expectedDomain: "ai",
          expectedTemplate: "computer_science_lesson",
          expectedModelId: "sim_neural_network_ff",
          expectedKeys: ["tf_qkv_tokens", "tf_scaled_attention", "tf_multihead_llm"],
        },
      ] as const;

      for (const tc of cases) {
        const exp = await composer.composeFromTopic({ topic: tc.topic });
        assert.equal(exp.validation.valid, true, `Expected valid experience for "${tc.topic}"`);
        assert.equal(exp.domain, tc.expectedDomain);
        assert.equal(exp.templateId, tc.expectedTemplate);
        assert.equal(exp.scenes.length, 3, `Expected 3 curated scenes for "${tc.topic}"`);
        for (const key of tc.expectedKeys) {
          assert.ok(
            exp.scenes.some((s) => s.sceneId.includes(key)),
            `Missing curated scene key ${key} in sceneId for "${tc.topic}"`
          );
        }
        assert.ok(
          exp.scenes.every((s) => s.modelBinding?.modelId === tc.expectedModelId),
          `Expected all scenes for "${tc.topic}" to bind to ${tc.expectedModelId}`
        );
      }
    });

    it("Wave-59 topics (RSA Public Key Encryption, Chaos Theory Butterfly Effect) use curated 3-scene blueprints aligned with videoLocalization keys", async () => {
      const composer = new M87ExperienceComposerEngine();
      const cases = [
        {
          topic: "RSA Public Key Encryption",
          expectedDomain: "cryptography",
          expectedTemplate: "algorithm_explanation",
          expectedModelId: "sim_bitcoin_pow",
          expectedKeys: ["rsa_trapdoor_primes", "rsa_public_private_keys", "rsa_modular_https"],
        },
        {
          topic: "Chaos Theory Butterfly Effect",
          expectedDomain: "physics",
          expectedTemplate: "physics_experiment",
          expectedModelId: "phys_pendulum",
          expectedKeys: ["chaos_butterfly_sensitivity", "chaos_lorenz_attractor", "chaos_lyapunov_horizon"],
        },
      ] as const;

      for (const tc of cases) {
        const exp = await composer.composeFromTopic({ topic: tc.topic });
        assert.equal(exp.validation.valid, true, `Expected valid experience for "${tc.topic}"`);
        assert.equal(exp.domain, tc.expectedDomain);
        assert.equal(exp.templateId, tc.expectedTemplate);
        assert.equal(exp.scenes.length, 3, `Expected 3 curated scenes for "${tc.topic}"`);
        for (const key of tc.expectedKeys) {
          assert.ok(
            exp.scenes.some((s) => s.sceneId.includes(key)),
            `Missing curated scene key ${key} in sceneId for "${tc.topic}"`
          );
        }
        assert.ok(
          exp.scenes.every((s) => s.modelBinding?.modelId === tc.expectedModelId),
          `Expected all scenes for "${tc.topic}" to bind to ${tc.expectedModelId}`
        );
      }
    });

    it("Neural Network and DNA Replication topics bind strictly to their own domain models", async () => {
      const composer = new M87ExperienceComposerEngine();
      const nn = await composer.composeFromTopic({ topic: "Neural Network Forward Propagation" });
      assert.equal(nn.validation.valid, true);
      assert.equal(nn.domain, "ai");
      assert.ok(nn.scenes.every((s) => s.modelBinding?.modelId === "sim_neural_network_ff"));

      const dna = await composer.composeFromTopic({ topic: "DNA Replication" });
      assert.equal(dna.validation.valid, true);
      assert.equal(dna.domain, "biology");
      assert.equal(dna.templateId, "biology_lesson");
      assert.ok(dna.scenes.every((s) => s.modelBinding?.modelId === "bio_dna_replication"));

      assert.equal(Object.keys(M87_TEMPLATE_REGISTRY).length, 8);
    });
  });

  describe("2. Scene Composition, Integrity, Traceability & Re-Validation on Edit", () => {
    it("enforces unique scene IDs, valid model/objective refs, traceability & re-validates on edit/reorder", async () => {
      const composer = new M87ExperienceComposerEngine();
      const exp = await composer.composeFromTopic({ topic: "Physics Projectile Motion" });

      const ids = exp.scenes.map((s) => s.sceneId);
      assert.equal(new Set(ids).size, ids.length, "All sceneIds must be unique");
      assert.ok(exp.validation.traceability.length >= exp.scenes.length);
      assert.equal(exp.validation.conceptCoverageRatio, 1);

      // Reorder scenes and edit narration -> preserves stable sceneIds & re-runs validation
      const reversed = [...ids].reverse();
      const edited = composer.editExperience(exp.experienceId, {
        reorderSceneIds: reversed,
        updateScene: {
          sceneId: reversed[0]!,
          durationSec: 10,
          narrationText: "Updated physics narration explaining gravity and parabolic velocity components clearly.",
        },
      });
      assert.deepEqual(edited.scenes.map((s) => s.sceneId), reversed);
      assert.equal(edited.scenes[0]!.durationSec, 10);
      assert.equal(edited.validation.valid, true);

      // Validator catches duplicate scene IDs & semantic contamination if injected
      const poisoned = structuredClone(edited);
      poisoned.topic = "Bitcoin Proof of Work";
      poisoned.scenes[0]!.title = "Neural network backpropagation layer";
      poisoned.scenes[1]!.sceneId = poisoned.scenes[0]!.sceneId;
      const report = validateM87Experience(poisoned);
      assert.equal(report.valid, false);
      assert.ok(report.issues.some((i) => i.code === "DUPLICATE_SCENE_ID"));
      assert.ok(report.issues.some((i) => i.code === "SEMANTIC_CONTAMINATION_BITCOIN_NN"));
    });
  });

  describe("3. Unified Timeline Engine & User-Controlled Scene Policy", () => {
    it("supports play, pause, resume, speed, seek, navigation & blocks auto-advance on user_controlled scenes", async () => {
      const composer = new M87ExperienceComposerEngine();
      const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

      // Play, pause, resume, speed
      let cur = composer.controlTimeline(exp.experienceId, { action: "play" });
      assert.equal(cur.timeline.playbackState, "PLAYING");
      cur = composer.controlTimeline(exp.experienceId, { action: "pause" });
      assert.equal(cur.timeline.playbackState, "PAUSED");
      cur = composer.controlTimeline(exp.experienceId, { action: "resume" });
      assert.equal(cur.timeline.playbackState, "PLAYING");
      cur = composer.controlTimeline(exp.experienceId, { action: "set_speed", playbackSpeed: 2 });
      assert.equal(cur.timeline.playbackSpeed, 2);

      // Navigate to user_controlled scene #2 (btc_nonce_input) and tick past its duration -> MUST pause in WAITING_FOR_USER!
      const userSceneIdx = cur.scenes.findIndex((s) => s.executionPolicy === "user_controlled");
      assert.ok(userSceneIdx >= 0);
      cur = composer.controlTimeline(exp.experienceId, { action: "goto_scene", sceneIndex: userSceneIdx });
      cur = composer.controlTimeline(exp.experienceId, { action: "play" });
      cur = composer.controlTimeline(exp.experienceId, { action: "tick", deltaSec: 20 });
      assert.equal(cur.timeline.playbackState, "WAITING_FOR_USER");
      assert.equal(cur.timeline.waitingForUserInteraction, true);
      assert.equal(cur.timeline.currentSceneIndex, userSceneIdx, "User-controlled scene MUST NOT auto-advance!");

      // Manual next_scene advances cleanly; stop resets to scene 0
      cur = composer.controlTimeline(exp.experienceId, { action: "next_scene" });
      assert.equal(cur.timeline.currentSceneIndex, userSceneIdx + 1);
      cur = composer.controlTimeline(exp.experienceId, { action: "stop" });
      assert.equal(cur.timeline.playbackState, "STOPPED");
      assert.equal(cur.timeline.currentSceneIndex, 0);
    });
  });

  describe("4. Audio Fallback, Subtitle Sync & Independent Failure Isolation", () => {
    it("enforces non-overlapping, duration-bounded subtitles and continues gracefully on audio or model failures", async () => {
      const composer = new M87ExperienceComposerEngine();

      // Audio failure fallback: experience stays valid, records warning, never fabricates audio file paths
      const audioFailExp = await composer.composeFromTopic({
        topic: "A* Pathfinding",
        simulateAudioFailure: true,
      });
      assert.equal(audioFailExp.validation.valid, true);
      assert.ok(audioFailExp.failures.some((f) => f.subsystem === "audio_narration"));
      assert.equal(audioFailExp.validation.subtitleChecks.overlappingCues, 0);
      assert.equal(audioFailExp.validation.subtitleChecks.overflowingCues, 0);
      assert.equal(audioFailExp.validation.subtitleChecks.missingFinalNarrationScenes.length, 0);
      assert.ok(audioFailExp.scenes.every((s) => s.narrationSegments.every((n) => n.audioFilePath === null)));

      // Audio track mute & volume control
      const muted = composer.interactWithExperience(audioFailExp.experienceId, {
        audioTrackId: "track-narration",
        muted: true,
        volume: 0.5,
      });
      const narTrack = muted.audioTracks.find((t) => t.trackId === "track-narration")!;
      assert.equal(narTrack.muted, true);
      assert.equal(narTrack.volume, 0.5);

      // Model failure isolation: records model_binding failure while preserving narration, subtitles & timeline
      const modelFailExp = await composer.composeFromTopic({
        topic: "Physics Projectile Motion",
        simulateModelFailure: true,
      });
      assert.ok(modelFailExp.failures.some((f) => f.subsystem === "model_binding"));
      assert.ok(modelFailExp.scenes.every((s) => s.subtitleCues.length > 0));
    });
  });

  describe("5. Real Multi-Modal Interactivity Across Bitcoin, Neural Net, A* & Physics", () => {
    it("updates real underlying models and synchronized visualizations through composer interactions", async () => {
      const composer = new M87ExperienceComposerEngine();

      // Bitcoin: nonce change -> real SHA-256 digest changes
      const btc = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });
      const hashBefore = btc.controllerSessions[btc.activeControllerSessionId!]!.outputs.doubleSha256;
      const btcAfter = composer.interactWithExperience(btc.experienceId, { parameters: { nonce: 123 } });
      const hashAfter = btcAfter.controllerSessions[btcAfter.activeControllerSessionId!]!.outputs.doubleSha256;
      assert.notEqual(hashBefore, hashAfter);

      // Neural Network: weight change -> real yHat changes
      const nn = await composer.composeFromTopic({ topic: "Neural Network Forward Propagation" });
      const yBefore = nn.controllerSessions[nn.activeControllerSessionId!]!.outputs.yHat;
      const nnAfter = composer.interactWithExperience(nn.experienceId, { parameters: { w11: 1.9, b1: 0.9 } });
      const yAfter = nnAfter.controllerSessions[nnAfter.activeControllerSessionId!]!.outputs.yHat;
      assert.notEqual(yBefore, yAfter);

      // A*: obstacle change -> real pathfinding changes
      const astar = await composer.composeFromTopic({ topic: "A* Pathfinding" });
      const outBefore = JSON.stringify(astar.controllerSessions[astar.activeControllerSessionId!]!.outputs);
      const astarAfter = composer.interactWithExperience(astar.experienceId, {
        parameters: { obstacles: "1:0,1:1,1:2,1:3,1:4,3:1,3:2,3:3,3:4" },
        controlAction: "step_forward",
      });
      const outAfter = JSON.stringify(astarAfter.controllerSessions[astarAfter.activeControllerSessionId!]!.outputs);
      assert.notEqual(outBefore, outAfter);

      // Physics: gravity change -> real RK4 range changes
      const phys = await composer.composeFromTopic({ topic: "Physics Projectile Motion" });
      const rangeBefore = Number(phys.controllerSessions[phys.activeControllerSessionId!]!.outputs.range);
      const physAfter = composer.interactWithExperience(phys.experienceId, { parameters: { g: 1.62 } });
      const rangeAfter = Number(physAfter.controllerSessions[physAfter.activeControllerSessionId!]!.outputs.range);
      assert.ok(rangeAfter > rangeBefore * 5);
    });
  });

  describe("6. One-Click Create & Live M6.9 API v1 /api/v1/composer/* Integration", () => {
    it("serves full one-click composition, timeline, interaction, edit & disposal via M6.9 router", async () => {
      const db = new DatabaseSync(":memory:");

      const tplRes = await invokeM69(db, "GET", "/api/v1/composer/templates");
      assert.equal(tplRes.status, 200);
      assert.equal((tplRes.json.data as { total: number }).total, 8);

      const createRes = await invokeM69(db, "POST", "/api/v1/composer/create", {
        topic: "Bitcoin Proof of Work",
        audienceLevel: "intermediate",
      });
      assert.equal(createRes.status, 201);
      const created = createRes.json.data as { experienceId: string; activeControllerSessionId: string; controllerSessions: Record<string, { outputs: { doubleSha256: string } }> };
      assert.ok(created.experienceId);

      const tlRes = await invokeM69(db, "POST", `/api/v1/composer/experiences/${created.experienceId}/timeline`, { action: "play" });
      assert.equal(tlRes.status, 200);

      const intRes = await invokeM69(db, "POST", `/api/v1/composer/experiences/${created.experienceId}/interact`, {
        parameters: { nonce: 88 },
      });
      assert.equal(intRes.status, 200);
      const updated = intRes.json.data as typeof created;
      assert.notEqual(
        created.controllerSessions[created.activeControllerSessionId]!.outputs.doubleSha256,
        updated.controllerSessions[updated.activeControllerSessionId]!.outputs.doubleSha256
      );

      const delRes = await invokeM69(db, "DELETE", `/api/v1/composer/experiences/${created.experienceId}`);
      assert.equal(delRes.status, 200);
      db.close();
    });
  });
});
