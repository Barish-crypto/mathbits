/**
 * ProductionQualityIntelligenceCore — M20 orchestrator.
 * Maps onto QAInspectorAgent (no 13th agent). Runs inspectors, scores, corrects, persists.
 */
import fs from "node:fs";
import { evaluateSharedFfprobeGate } from "../rendering/sharedFfprobeGate.js";
import { PRODUCTION_QA_AGENT_MAP, PRODUCTION_QA_SUPPORT_AGENTS } from "./rubrics.js";
import {
  PRODUCTION_QA_ENGINE_VERSION,
  PRODUCTION_QA_RUBRIC_VERSION,
  PRESERVED_M15_ANALYZER_VERSION,
  PRESERVED_M15_RUBRIC_VERSION,
  type InspectorReport,
  type ProductionQaReport,
  type ProductionQaRunInput,
} from "./types.js";
import { meanConfidence, newId, nowIso } from "./helpers.js";
import { evidenceDir, saveReport } from "./store.js";
import { aggregateInspectorScores } from "./qualityScoringEngine.js";
import { planAndMaybeApplyCorrections } from "./qualityCorrectionEngine.js";
import { runVideoTechnicalInspector } from "./videoTechnicalInspector.js";
import { runVisualQualityInspector } from "./visualQualityInspector.js";
import { runCinematicQualityInspector } from "./cinematicQualityInspector.js";
import { runAudioQualityInspector } from "./audioQualityInspector.js";
import { runSubtitleQualityInspector } from "./subtitleQualityInspector.js";
import { runNarrativeQualityInspector } from "./narrativeQualityInspector.js";
import { runVirtualSceneInspector } from "./virtualSceneInspector.js";
import { expectedAgentCount } from "../agents/agentRegistry.js";

export class ProductionQualityIntelligenceCore {
  assertCatalogAgents(): void {
    const n = expectedAgentCount();
    if (n < 1) throw new Error(`M20 requires a non-empty agent catalog, found ${n}`);
  }

  async run(input: ProductionQaRunInput): Promise<ProductionQaReport> {
    this.assertCatalogAgents();
    const id = newId("pq");
    const evidenceRoot = evidenceDir(id);
    const mocked = input.mocked === true;
    const pathKind = input.virtualStudio
      ? "virtual_studio_3d"
      : input.videoPath
        ? "free_2d"
        : "unknown";

    // Parallel groups: technical+audio+subtitle | visual | narrative+cinematic | virtual
    const [videoTechnical, audio, subtitle] = await Promise.all([
      runVideoTechnicalInspector(input),
      runAudioQualityInspector(input),
      runSubtitleQualityInspector(input),
    ]);

    const [visual, narrative, cinematic, virtualScene] = await Promise.all([
      runVisualQualityInspector(input, id),
      runNarrativeQualityInspector(input),
      runCinematicQualityInspector(input),
      runVirtualSceneInspector(input),
    ]);

    const inspectors: InspectorReport[] = [
      videoTechnical,
      visual,
      cinematic,
      audio,
      subtitle,
      narrative,
      virtualScene,
    ];

    const scored = aggregateInspectorScores(inspectors);
    const findings = inspectors.flatMap((i) => i.findings);

    let mediaDurationSec: number | null = null;
    if (input.videoPath && fs.existsSync(input.videoPath)) {
      const gate = await evaluateSharedFfprobeGate({
        videoPath: input.videoPath,
        requireAudio: false,
        requireH264: false,
        minBytes: 64,
      });
      mediaDurationSec = gate.durationSec ?? null;
    }

    const corrections = await planAndMaybeApplyCorrections({
      findings,
      input,
      mediaDurationSec,
      applySafeFixes: input.applySafeFixes === true,
    });

    // If a safe subtitle fix ran, re-check subtitle inspector once (bounded — no loop)
    let finalInspectors = inspectors;
    let finalScored = scored;
    let finalFindings = findings;
    const subtitleFixed = corrections.some(
      (c) =>
        c.executed &&
        c.success &&
        (c.code === "cue_past_media_duration" || c.code === "subtitle_timeline_failed")
    );
    if (subtitleFixed) {
      const subtitle2 = await runSubtitleQualityInspector(input);
      finalInspectors = inspectors.map((i) =>
        i.inspectorId === "subtitle_quality" ? subtitle2 : i
      );
      finalScored = aggregateInspectorScores(finalInspectors);
      finalFindings = finalInspectors.flatMap((i) => i.findings);
    }

    const report: ProductionQaReport = {
      id,
      engineVersion: PRODUCTION_QA_ENGINE_VERSION,
      rubricVersion: PRODUCTION_QA_RUBRIC_VERSION,
      preservedM15: {
        analyzerVersion: PRESERVED_M15_ANALYZER_VERSION,
        rubricVersion: PRESERVED_M15_RUBRIC_VERSION,
      },
      createdAt: nowIso(),
      videoPath: input.videoPath,
      workDir: input.workDir,
      videoJobId: input.videoJobId,
      pathKind,
      overallStatus: finalScored.overallStatus,
      overallScore: finalScored.overallScore,
      confidence: meanConfidence([
        finalScored.confidence,
        ...finalInspectors.map((i) => i.confidence),
      ]),
      inspectors: finalInspectors,
      findings: finalFindings,
      corrections,
      evidenceRoot,
      limitations: [
        ...new Set(finalInspectors.flatMap((i) => i.limitations)),
        "OCR/ASR NOT_CONNECTED unless proven on host",
        "Cinematic scores are subjective/heuristic — not vanity productionSuccess",
        ...finalScored.warnings.map((w) => `scoring:${w}`),
      ],
      warnings: [
        ...finalInspectors.flatMap((i) => i.warnings),
        ...(mocked ? ["Report marked mocked=true — not production truth"] : []),
      ],
      mocked,
      agentMapping: {
        ...PRODUCTION_QA_AGENT_MAP,
        ...PRODUCTION_QA_SUPPORT_AGENTS,
      },
    };

    saveReport(report);
    return report;
  }
}

export function createProductionQualityIntelligenceCore(): ProductionQualityIntelligenceCore {
  return new ProductionQualityIntelligenceCore();
}
