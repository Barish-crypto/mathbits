/**
 * Live TTS stability smoke — 60s budget via AudioIntelligenceEngine.
 * Prefer SAPI when edge circuit/IP flakes. Cost $0.
 *
 * Usage: npx tsx scripts/tts-stability-smoke.ts [60|90]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { ensureSpokenWordBudget } from "../src/pipeline/durationIntegrity.js";
import { AudioIntelligenceEngine } from "../src/audio/audioEngine.js";
import { planVoice } from "../src/audio/voicePlanner.js";
import {
  edgeTtsHealth,
  isEdgeTtsCircuitOpen,
  resetEdgeTtsCircuit,
} from "../src/providers/adapters/edgeTtsAdapter.js";

async function main() {
  const args = process.argv.slice(2);
  const forceSapi = args.includes("--sapi");
  const targetArg = args.find((a) => /^\d+$/.test(a));
  const targetRaw = Number(targetArg ?? 60);
  const target = Math.min(
    120,
    Math.max(15, Number.isFinite(targetRaw) && targetRaw > 0 ? targetRaw : 60)
  );
  resetEdgeTtsCircuit();
  if (forceSapi) {
    const { tripEdgeTtsCircuit } = await import("../src/providers/adapters/edgeTtsAdapter.js");
    tripEdgeTtsCircuit(180_000);
  }
  const topic = "ngủ ngon mỗi tối";
  const spoken = ensureSpokenWordBudget("Hook ngắn về thói quen ngủ.", target, {
    language: "vi",
    topic,
  });
  const plan = planVoice({ topic, script: spoken, language: "vi", category: "educational_facts" });
  const edgeH = await edgeTtsHealth();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tts-stab-"));
  const dbPath = path.join(tmp, "smoke.db");
  const workDir = path.join(tmp, "work");
  fs.mkdirSync(workDir, { recursive: true });

  console.log(
    JSON.stringify(
      {
        targetSec: target,
        forceSapi,
        ttsChars: plan.ttsText.length,
        providerPreference: plan.providerPreference,
        edgeHealth: edgeH,
        circuitOpen: isEdgeTtsCircuitOpen(),
        workDir,
      },
      null,
      2
    )
  );

  const engine = new AudioIntelligenceEngine({ dbPath });
  const t0 = Date.now();
  const report = await engine.resolveAll({
    jobId: `tts-smoke-${Date.now()}`,
    topic,
    script: spoken,
    language: "vi",
    styleHint: "faceless educational",
    category: "educational_facts",
    workDir,
    dbPath,
    videoDurationSec: target,
  });
  const ms = Date.now() - t0;
  const durationSec =
    typeof report.voice?.durationSec === "number" && Number.isFinite(report.voice.durationSec)
      ? report.voice.durationSec
      : null;
  const out = {
    ok: !!report.voice?.localPath && fs.existsSync(report.voice.localPath),
    provider: report.voice?.provider,
    voiceId: report.voice?.voiceId,
    durationSec,
    targetSec: target,
    withinLoose:
      durationSec != null && Math.abs(durationSec - target) <= Math.max(8, target * 0.25),
    bytes: report.voice?.localPath ? fs.statSync(report.voice.localPath).size : 0,
    audioPassed: report.audioPassed,
    ms,
    circuitOpenAfter: isEdgeTtsCircuitOpen(),
  };
  console.log(JSON.stringify(out, null, 2));
  if (!out.ok) process.exit(1);
  // Soft duration check — SAPI EN may be faster/slower than VN neural; require not FreeLLM-truncate short
  if (durationSec == null || durationSec < Math.min(25, target * 0.4)) {
    console.error("FAIL: voice severely undershot (likely FreeLLM truncate)");
    process.exit(2);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
