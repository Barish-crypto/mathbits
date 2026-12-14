/**
 * M7.8 — Universal Adaptive Audio Intelligence Engine Test Suite.
 * Covers unit, contract, pronunciation, voice selection, mixing, sync, API v1,
 * and all Section 21 adversarial/regression scenarios.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { getFFmpegCommand } from "../utils/platform.js";
import { handleM69V1Request } from "../m69/router.js";
import { M69_V1_ROUTE_CATALOG } from "../m69/openapi.js";
import {
  AdaptiveAudioEngine,
  buildMixingProfile,
  buildPronunciationPlan,
  evaluateAudioQuality,
  evaluateSynchronization,
  measureAudioFileReal,
  probeAudioCapabilities,
  selectVoiceForRequest,
  synthesizeNarrationReal,
} from "./index.js";

const execFileAsync = promisify(execFile);

describe("M7.8 Universal Adaptive Audio Intelligence Engine", () => {
  it("probes actual host TTS providers without fabricating unsupported engines", async () => {
    const caps = await probeAudioCapabilities({ forceRefresh: true });
    // Voices exist only when a real provider is present (Edge TTS module or
    // Windows SAPI). On a bare Linux CI host the honest report is zero
    // voices with UNSUPPORTED/NOT_CONFIGURED statuses — never fabricated.
    if (caps.edgeTts.status === "AVAILABLE" || caps.sapiTts.status === "AVAILABLE") {
      assert.ok(caps.voices.length > 0, "Expected at least one real installed voice on host");
    } else {
      assert.equal(caps.voices.length, 0);
      assert.deepEqual(caps.supportedLanguages, []);
      if (process.platform !== "win32") {
        assert.equal(caps.sapiTts.status, "UNSUPPORTED");
        assert.match(caps.sapiTts.error || "", /win32/);
      }
    }
    assert.ok(
      caps.unsupportedProviders.some((p) => p.provider === "lip_sync" && p.status === "UNSUPPORTED")
    );
    assert.ok(
      caps.unsupportedProviders.some((p) => p.provider === "whisper_asr" && p.status === "UNSUPPORTED")
    );
  });

  it("handles scientific terminology, formulas, Greek letters, units, and flags ambiguity", () => {
    const text =
      "Fourier and Euler derived sin(x) and cos(x) series; Schrödinger studied ψ and Eigenvalue; " +
      "Photosynthesis converts CO₂ and H₂O into C₆H₁₂O₆ and O₂ using ATP and NADPH in Mitochondria; " +
      "Electromagnetic induction follows dΦ/dt in Wb; NaCl is salt; Merge Sort runs in O(n log n); " +
      "Backpropagation computes ∂L/∂w; x^2 >= 0; lead can mean Pb or verb.";
    const p = buildPronunciationPlan(text, "en");
    const terms = new Set(p.appliedEntries.map((e) => e.originalTerm));
    assert.ok(terms.has("Fourier"));
    assert.ok(terms.has("Euler"));
    assert.ok(terms.has("Schrödinger"));
    assert.ok(terms.has("Eigenvalue"));
    assert.ok(terms.has("Photosynthesis"));
    assert.ok(terms.has("Mitochondria"));
    assert.ok(terms.has("Electromagnetic induction"));
    assert.ok(terms.has("NaCl"));
    assert.ok(terms.has("H₂O"));
    assert.ok(terms.has("O(n log n)"));
    assert.ok(p.transformedPreviewText.includes("sodium chloride"));
    assert.ok(p.transformedPreviewText.includes("H two O"));
    assert.ok(p.transformedPreviewText.includes("sine of"));
    assert.ok(p.transformedPreviewText.includes("squared"));
    assert.ok(p.transformedPreviewText.includes("greater than or equal to"));
    // Ambiguous heteronym 'lead' + raw math operator trigger human review
    assert.equal(p.reviewRequired, true);
    assert.ok(p.ambiguousEntries.some((a) => a.originalTerm === "lead"));
    assert.equal(p.factualMeaningPreserved, true);
  });

  it("enforces scientific restraint, deliberate NO_MUSIC, and honest sonification disclosures", async () => {
    const engine = new AdaptiveAudioEngine();
    const fourier = await engine.createPlan({
      topic: "Fourier Series",
      language: "en",
      controls: {
        narrationStyle: "dramatic_documentary", // must be downgraded for serious math!
        musicStyle: "no_music",
      },
    });
    assert.equal(fourier.narrationStyle, "scientific_documentary");
    assert.equal(fourier.voicePersona.scientificRestraintEnforced, true);
    assert.equal(fourier.musicDirection.deliberateNoMusic, true);
    assert.equal(fourier.musicDirection.enabled, false);
    assert.ok(fourier.soundDesignDirection.sonificationCount >= 1);
    assert.equal(fourier.soundDesignDirection.literalRecordingCount, 0);

    const spacetime = await engine.createPlan({
      topic: "Spacetime Curvature",
      language: "en",
    });
    assert.equal(spacetime.soundDesignDirection.literalRecordingCount, 0);
    assert.ok(
      spacetime.soundDesignDirection.cues.every((c) => c.nature !== "literal_recording")
    );
  });

  // ── Section 21 Adversarial & Regression Tests ──────────────────────────

  it("Adversarial: missing provider, invalid voice ID, and unsupported language (no silent switch)", async () => {
    const caps = await probeAudioCapabilities();
    const missing = selectVoiceForRequest(caps, {
      language: "en",
      preferredProvider: "missing_provider",
    });
    assert.equal(missing.capabilityStatus, "BLOCKED");
    assert.equal(missing.selectedProvider, "none");

    const invalidVoice = selectVoiceForRequest(caps, {
      language: "en",
      voiceId: "non-existent-voice-999",
    });
    assert.equal(invalidVoice.capabilityStatus, "BLOCKED");
    assert.match(invalidVoice.error || "", /INVALID_VOICE_ID/);

    const unsupportedLang = selectVoiceForRequest(caps, {
      language: "sw", // Swahili not installed
    });
    assert.equal(unsupportedLang.capabilityStatus, "UNSUPPORTED");
    assert.equal(unsupportedLang.selectedVoice, null);
    assert.match(unsupportedLang.error || "", /UNSUPPORTED_LANGUAGE/);
  });

  it("Adversarial: provider timeout & cancellation during synthesis", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m78-adv-"));
    const ac = new AbortController();
    ac.abort();
    const cancelled = await synthesizeNarrationReal({
      text: "Hello science.",
      language: "en",
      outMp3Path: path.join(tmpDir, "cancel.mp3"),
      selectedProvider: "sapi_tts",
      signal: ac.signal,
    });
    assert.equal(cancelled.ok, false);
    assert.equal(cancelled.error, "CANCELLED");

    const timedOut = await synthesizeNarrationReal({
      text: "Timeout test sentence for adaptive audio intelligence.",
      language: "en",
      outMp3Path: path.join(tmpDir, "timeout.mp3"),
      selectedProvider: "sapi_tts",
      timeoutMs: 1, // 1ms guaranteed timeout
    });
    assert.equal(timedOut.ok, false);
    if (process.platform === "win32") {
      assert.match(timedOut.error || "", /PROVIDER_TIMEOUT/);
    } else {
      // SAPI cannot even start off Windows: honest BLOCKED, not a leaked
      // "spawn powershell.exe ENOENT" and not a fake timeout.
      assert.match(timedOut.error || "", /BLOCKED: Windows SAPI TTS unavailable/);
    }
  });

  it("Adversarial: detects clipping, silent output, wrong sample rate, corrupted & missing audio", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m78-meas-"));
    const engine = new AdaptiveAudioEngine();
    const plan = await engine.createPlan({ topic: "Merge Sort", language: "en", durationSec: 4 });

    // Missing audio artifact
    const missingM = await measureAudioFileReal(path.join(tmpDir, "does_not_exist.m4a"));
    assert.equal(missingM.fileExists, false);
    assert.equal(missingM.corrupted, true);

    // Corrupted audio file (random bytes)
    const corruptPath = path.join(tmpDir, "corrupt.m4a");
    fs.writeFileSync(corruptPath, Buffer.from("not valid audio bytes at all"));
    const corruptM = await measureAudioFileReal(corruptPath);
    assert.equal(corruptM.corrupted, true);

    // Silent audio file (4s silence at wrong sample rate 22050Hz)
    const silentPath = path.join(tmpDir, "silent_22k.wav");
    await execFileAsync(getFFmpegCommand(), [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=22050:cl=stereo",
      "-t",
      "2",
      silentPath,
    ]);
    const silentM = await measureAudioFileReal(silentPath);
    assert.equal(silentM.sampleRateHz, 22050);
    const silentSync = evaluateSynchronization({
      plan,
      rawNarrationDurationSec: 2,
      mixedAudioDurationSec: 2,
      measuredVideoDurationSec: null,
      silenceRatio: silentM.silenceRatio,
    });
    const silentQc = evaluateAudioQuality({ plan, metrics: silentM, sync: silentSync });
    assert.equal(silentQc.technical.silenceCheck, "FAIL");
    assert.equal(silentQc.technical.sampleRateCheck, "FAIL");

    // Clipped audio file (+24dB on -18.1dBFS sine wave via -af so PCM hard-clips at 0.0 dBFS)
    const clipPath = path.join(tmpDir, "clipped.wav");
    await execFileAsync(getFFmpegCommand(), [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=1.5",
      "-af",
      "volume=24dB",
      "-ac",
      "2",
      clipPath,
    ]);
    const clipM = await measureAudioFileReal(clipPath);
    assert.equal(clipM.clipped, true);
    const clipQc = evaluateAudioQuality({ plan, metrics: clipM, sync: silentSync });
    assert.equal(clipQc.technical.clippingCheck, "FAIL");
    // Honest human review separation: NEVER PASS from file existence
    assert.equal(clipQc.speech.pronunciationHumanReview, "NOT_VERIFIED");
    assert.equal(clipQc.speech.naturalnessHumanReview, "NOT_VERIFIED");
    assert.equal(clipQc.artifactVerificationFlags.humanListeningReviewed, false);
  });

  it("Adversarial: detects truncation, narration overlap, subtitle drift, AV drift, loud music, LICENSE_UNKNOWN", async () => {
    const engine = new AdaptiveAudioEngine();
    const plan = await engine.createPlan({
      topic: "Photosynthesis",
      language: "en",
      durationSec: 10,
    });
    // Inject overlapping narration segments + drifting subtitle cue + loud music + unlicensed music
    plan.pacingProfile.segments = [
      { ...plan.pacingProfile.segments[0]!, startSec: 0, endSec: 6 },
      { ...plan.pacingProfile.segments[1]!, startSec: 4, endSec: 10 },
    ];
    plan.timelineReferences.subtitleCues = [
      { index: 1, startSec: 0, endSec: plan.durationSec + 3.5, text: "Drifting subtitle" },
    ];
    plan.mixingProfile.musicDuckingDb = -3; // music overpowering speech
    plan.musicDirection.licenseStatus = "LICENSE_UNKNOWN";
    plan.musicDirection.distributionApproved = false;

    const sync = evaluateSynchronization({
      plan,
      rawNarrationDurationSec: 15, // exceeds 10s visual window -> truncation!
      mixedAudioDurationSec: 10,
      measuredVideoDurationSec: 8.5, // 1.5s AV drift!
      silenceRatio: 0.1,
    });
    assert.equal(sync.narrationTruncated, true);
    assert.equal(sync.narrationOverlapsDetected, 1);
    assert.ok(sync.subtitleMaxDriftSec > 3);
    assert.ok((sync.avDriftSec ?? 0) > 1);
    assert.equal(sync.overallStatus, "FAIL");

    const fakeGoodMetrics = {
      filePath: "x.m4a",
      fileExists: true,
      fileSizeBytes: 50000,
      sha256: "abc",
      codec: "aac",
      sampleRateHz: 48000,
      channels: 2,
      bitrateKbps: 192,
      durationSec: 10,
      integratedLufs: -16,
      truePeakDbtp: -1.6,
      meanVolumeDb: -18,
      maxVolumeDb: -1.8,
      clipped: false,
      silenceSec: 0.5,
      silenceRatio: 0.05,
      corrupted: false,
      measurementMethod: "ffprobe_ffmpeg_ebur128_volumedetect_silencedetect" as const,
    };
    const qc = evaluateAudioQuality({ plan, metrics: fakeGoodMetrics, sync });
    assert.equal(qc.mix.musicInterferenceCheck, "FAIL");
    assert.equal(qc.mix.licenseRightsCheck, "FAIL");
    assert.equal(qc.artifactVerificationFlags.distributionRightsVerified, false);

    // Executing plan with LICENSE_UNKNOWN must BLOCK cleanly
    const execBlocked = await engine.executePlan(plan);
    assert.equal(execBlocked.status, "BLOCKED");
    assert.match(execBlocked.error || "", /LICENSE_UNKNOWN/);
  });

  it("Adversarial: real local SAPI end-to-end execution, duplicate dedupe, timeline invalidation & retry exhaustion", async (t) => {
    const caps = await probeAudioCapabilities();
    if (caps.sapiTts.status !== "AVAILABLE") {
      return t.skip(
        `requires real Windows SAPI voices; platform=${process.platform} sapi=${caps.sapiTts.status} (${caps.sapiTts.error || "no voices"})`
      );
    }
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m78-e2e-"));
    const engine = new AdaptiveAudioEngine();
    const plan = await engine.createPlan({
      topic: "Electromagnetic Induction",
      language: "en",
      durationSec: 10,
      controls: {
        preferredProvider: "sapi_tts", // guaranteed offline local Windows SAPI
        musicStyle: "experimental",
        soundEffectsEnabled: true,
        audioQualityProfile: "educational_standard",
      },
      scenes: [
        {
          sceneId: "s1",
          label: "Flux Change",
          narration: "Electromagnetic induction occurs when magnetic flux dΦ/dt changes through a coil.",
          durationSec: 5,
        },
        {
          sceneId: "s2",
          label: "Lenz Law",
          narration: "Faraday and Lenz showed the induced current opposes the changing flux.",
          durationSec: 5,
        },
      ],
    });

    // Duplicate execution request deduplication
    const [r1, r2] = await Promise.all([
      engine.executePlan(plan, { outDir: tmpDir, dedupeKey: "dup-test-1" }),
      engine.executePlan(plan, { outDir: tmpDir, dedupeKey: "dup-test-1" }),
    ]);
    assert.equal(r1, r2, "Concurrent duplicate requests must share single execution");
    assert.equal(r1.status, "COMPLETED");
    assert.ok(r1.mixedAudioMetrics && r1.mixedAudioMetrics.fileExists);
    assert.ok(r1.mixedAudioMetrics.sha256 && r1.mixedAudioMetrics.sha256.length === 64);
    assert.equal(r1.mixedAudioMetrics.clipped, false);
    assert.equal(r1.mixedAudioMetrics.sampleRateHz, 48000);
    assert.ok(r1.mixedAudioMetrics.integratedLufs !== null);
    assert.equal(r1.syncReport.overallStatus, "PASS");
    assert.equal(r1.qualityReport.artifactVerificationFlags.humanListeningReviewed, false);

    // Timeline update invalidation check
    assert.equal(
      engine.isAudioInvalidatedByTimeline(plan.id, plan.timelineReferences.sceneBoundariesSec),
      false
    );
    assert.equal(
      engine.isAudioInvalidatedByTimeline(plan.id, [
        { sceneId: "s1", startSec: 0, endSec: 8, label: "Expanded" },
      ]),
      true
    );

    // Retry exhaustion test: force impossible loudness target (-6 LUFS) with maxRefinementRetries=1
    const hardPlan = await engine.createPlan({
      topic: "Merge Sort",
      language: "en",
      durationSec: 6,
      controls: { preferredProvider: "sapi_tts", musicStyle: "no_music", soundEffectsEnabled: false },
      scenes: [
        { sceneId: "s1", label: "Sort", narration: "Merge sort runs in O(n log n).", durationSec: 6 },
      ],
    });
    hardPlan.masteringProfile.targetLufs = -5; // intentionally mismatched from mixingProfile -16 LUFS
    hardPlan.masteringProfile.loudnessToleranceLu = 0.5;
    const exhausted = await engine.executePlan(hardPlan, {
      outDir: path.join(tmpDir, "exhaust"),
      maxRefinementRetries: 1,
    });
    assert.equal(exhausted.refinementHistory.length, 1);
    assert.equal(exhausted.status, "PARTIAL", "Must NOT bypass QC to force COMPLETED on retry exhaustion");
  });

  it("API v1 endpoints (/api/v1/audio-intelligence/*) & OpenAPI catalog synced", async () => {
    assert.ok(
      M69_V1_ROUTE_CATALOG.some((r) => r.path === "/api/v1/audio-intelligence/capabilities")
    );
    assert.ok(M69_V1_ROUTE_CATALOG.some((r) => r.path === "/api/v1/audio-intelligence/plan"));
    assert.ok(M69_V1_ROUTE_CATALOG.some((r) => r.path === "/api/v1/audio-intelligence/execute"));

    const db = new DatabaseSync(":memory:");
    const invoke = async (method: string, url: string, body?: unknown, role: "admin" | "owner" | "viewer" = "owner") => {
      let status = 200;
      let payload: any = null;
      const handled = await handleM69V1Request(
        db,
        {
          method,
          path: url.split("?")[0]!,
          user: { id: "u-m78-test", email: "m78@test.local", role },
          body,
          headers: { "x-api-version": "1" },
        },
        {
          status(code: number) {
            status = code;
            return this;
          },
          json(data: unknown) {
            payload = data;
          },
        }
      );
      assert.equal(handled, true);
      return { status, payload };
    };

    const capsRes = await invoke("GET", "/api/v1/audio-intelligence/capabilities");
    assert.equal(capsRes.status, 200);
    const apiCaps = capsRes.payload.data.capabilities;
    if (apiCaps.edgeTts.status === "AVAILABLE" || apiCaps.sapiTts.status === "AVAILABLE") {
      assert.ok(apiCaps.voices.length > 0);
    } else {
      assert.equal(apiCaps.voices.length, 0, "no provider on host must report zero voices honestly");
    }

    const planRes = await invoke("POST", "/api/v1/audio-intelligence/plan", {
      topic: "Molecular Orbitals",
      language: "en",
    });
    assert.equal(planRes.status, 201);
    const planId = planRes.payload.data.audio_plan.id;
    assert.ok(planId);

    const getRes = await invoke("GET", `/api/v1/audio-intelligence/plans/${planId}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.payload.data.audio_plan.topic, "Molecular Orbitals");

    // Viewer RBAC check on execute mutator
    const viewerExec = await invoke(
      "POST",
      "/api/v1/audio-intelligence/execute",
      { planId },
      "viewer"
    );
    assert.equal(viewerExec.status, 403);
  });

  it("buildMixingProfile covers all 7 mixing profiles with headroom preservation", () => {
    const ids = [
      "educational_standard",
      "documentary",
      "cinematic",
      "technical_lecture",
      "short_form",
      "voice_only",
      "accessibility_focused",
    ] as const;
    for (const id of ids) {
      const p = buildMixingProfile(id);
      assert.equal(p.profileId, id);
      assert.equal(p.preserveHeadroom, true);
      assert.equal(p.avoidAggressiveCompression, true);
      assert.ok(p.maxTruePeakDbtp <= -1.0);
    }
  });
});
