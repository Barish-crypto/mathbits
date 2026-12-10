/**
 * M7.10 Live End-to-End Experiments Runner (Section 20 — 10 Topics + 6 Real FFprobe MP4s).
 *
 * Runs all 10 required experiments through the real `UniversalProductionIntelligenceEngine`,
 * producing 6 real FFprobe-verified H.264+AAC MP4s (A, C, D, F, H, I), real TTS narration,
 * real EBU R128 loudness metrics, real M7.9 10-dimension quality evaluation + bounded repair,
 * real Production Memory observations, and measured CPU/RAM/wallclock benchmarks.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getSharedM710Engine, probeProductionCapabilities, type M710ProductionMode } from "../src/m710/index.js";

interface ExperimentSpec {
  code: string;
  topic: string;
  mode: M710ProductionMode;
  renderRealMp4: boolean;
  durationSec: number;
  audience: string;
}

const EXPERIMENTS: ExperimentSpec[] = [
  { code: "A", topic: "Fourier Series", mode: "VISUAL_EXPLORATION", renderRealMp4: true, durationSec: 12, audience: "university_stem" },
  { code: "B", topic: "Spacetime Curvature", mode: "DEEP_RESEARCH", renderRealMp4: false, durationSec: 16, audience: "general_learners" },
  { code: "C", topic: "Photosynthesis", mode: "SCIENTIFIC_DOCUMENTARY", renderRealMp4: true, durationSec: 12, audience: "high_school" },
  { code: "D", topic: "Neural Network Backpropagation", mode: "FULL_AUTONOMOUS", renderRealMp4: true, durationSec: 12, audience: "university_stem" },
  { code: "E", topic: "Molecular Orbitals", mode: "DEEP_RESEARCH", renderRealMp4: false, durationSec: 14, audience: "university_stem" },
  { code: "F", topic: "Electromagnetic Induction", mode: "VISUAL_EXPLORATION", renderRealMp4: true, durationSec: 12, audience: "high_school" },
  { code: "G", topic: "Evolution", mode: "SCIENTIFIC_DOCUMENTARY", renderRealMp4: false, durationSec: 14, audience: "general_learners" },
  { code: "H", topic: "Merge Sort", mode: "FAST", renderRealMp4: true, durationSec: 10, audience: "cs_students" },
  { code: "I", topic: "Projectile Motion", mode: "STANDARD", renderRealMp4: true, durationSec: 12, audience: "high_school" },
  { code: "J", topic: "Information Theory and Entropy", mode: "FULL_AUTONOMOUS", renderRealMp4: false, durationSec: 14, audience: "university_stem" },
];

async function main() {
  const outRoot = path.resolve(process.cwd(), "data", "m710_live_experiments");
  fs.mkdirSync(outRoot, { recursive: true });
  const dbPath = path.join(outRoot, "m710_live.sqlite");
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  const db = new DatabaseSync(dbPath);
  const eng = getSharedM710Engine({ db });
  const caps = await probeProductionCapabilities();

  const results: Array<Record<string, unknown>> = [];

  for (const exp of EXPERIMENTS) {
    const expDir = path.join(outRoot, `${exp.code}_${exp.topic.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`);
    const plan = await eng.createProductionPlan({
      topic: exp.topic,
      productionMode: exp.mode,
      durationSec: exp.durationSec,
      audience: exp.audience,
      language: "en",
      ownerId: "m710-live-runner",
    });

    const run = await eng.executeProductionRun(plan, {
      outDir: expDir,
      renderRealMp4: exp.renderRealMp4,
    });

    const record = {
      code: exp.code,
      topic: exp.topic,
      mode: exp.mode,
      domain: plan.domain,
      templateId: plan.productionTemplate.templateId,
      simulationRequired: plan.simulationPlan.required,
      simulationStatus: plan.simulationPlan.status,
      musicProfile: plan.audioDirectionPlan.musicProfile,
      researchReadiness: plan.researchPlan.readiness,
      decisionCount: plan.decisions.length,
      selectedStrategies: plan.decisions.map((d) => `${d.category}=${d.selectedOption}`),
      runStatus: run.status,
      audioProvider: run.audioExecutionSummary?.provider ?? plan.audioDirectionPlan.providerSelected,
      audioLufs: run.audioExecutionSummary?.integratedLufs ?? null,
      mp4Output: run.mp4Output,
      educationalQuality: run.educationalQualitySummary,
      resourceUsage: run.resourceUsage,
      checkpointCount: run.checkpoints.length,
      memoryObservationIds: run.memoryObservationIds,
    };
    results.push(record);
    console.log(
      `[${exp.code}] ${exp.topic} | mode=${exp.mode} | status=${run.status} | mp4=${run.mp4Output ? `${run.mp4Output.durationSec}s (${run.mp4Output.fileSizeBytes}B)` : "not-rendered"} | m79=${run.educationalQualitySummary?.beforeStatus}->${run.educationalQualitySummary?.afterStatus} (resolved=${run.educationalQualitySummary?.resolvedDefectCodes.join(",")}) | ${run.resourceUsage.elapsedMs}ms`
    );
  }

  const evidence = {
    generatedAt: new Date().toISOString(),
    hostCapabilities: caps,
    totalExperiments: results.length,
    realMp4Count: results.filter((r) => Boolean(r.mp4Output)).length,
    memoryObservationsRecorded: eng.listMemoryObservations(50).length,
    experiments: results,
  };

  const evidencePath = path.resolve(process.cwd(), "data", "m710_live_experiments_evidence.json");
  fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2), "utf8");
  console.log(`\nWrote evidence to ${evidencePath} (realMp4Count=${evidence.realMp4Count}/${evidence.totalExperiments})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
