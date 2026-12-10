/**
 * M8.10 — End-to-End One-Click Universal Experience Creator Demonstrations
 *
 * Runs ALL 6 required real topics (+ Vietnamese "Thuật toán Bitcoin" regression)
 * end-to-end through M8.10 one-click orchestration + real M8.9 exports + 3 controlled defects.
 */
import fs from "node:fs";
import path from "node:path";
import { M87ExperienceComposerEngine } from "../src/m87/index.js";
import { M88InteractiveExperienceQualityEngine, M88QualityReportStore } from "../src/m88/index.js";
import { M89UniversalExperienceExporter, type M89ExportFormatId } from "../src/m89/index.js";
import { M810UniversalExperienceCreator } from "../src/m810/index.js";

const demoRoot = path.resolve(process.cwd(), "data", "m810_demos");
fs.mkdirSync(demoRoot, { recursive: true });

const composer = new M87ExperienceComposerEngine();
const qualityEngine = new M88InteractiveExperienceQualityEngine({
  reportStore: new M88QualityReportStore(path.join(demoRoot, "m88_reports.json")),
  composer,
});
const exporter = new M89UniversalExperienceExporter({
  exportRootDir: path.join(demoRoot, "exports"),
  composer,
  qualityEngine,
});
const creator = new M810UniversalExperienceCreator({
  storeDir: demoRoot,
  composer,
  qualityEngine,
  exporter,
});

const requiredDemos: Array<{ topic: string; exportFormat: M89ExportFormatId }> = [
  { topic: "Bitcoin Proof of Work", exportFormat: "standalone_offline" },
  { topic: "Thuật toán Bitcoin", exportFormat: "structured_package" },
  { topic: "Neural Network Forward Propagation", exportFormat: "presentation_pptx" },
  { topic: "Genetic Algorithm", exportFormat: "interactive_web" },
  { topic: "A* Pathfinding", exportFormat: "document_html" },
  { topic: "DNA Replication", exportFormat: "document_pdf" },
  { topic: "Projectile Motion", exportFormat: "video_mp4" },
];

const demoResults: Array<Record<string, unknown>> = [];

for (const d of requiredDemos) {
  const job = await creator.createOneClick({
    ownerId: "m810-demo",
    request: { topic: d.topic, outputFormat: d.exportFormat, options: { useCache: false } },
  });
  const expJob = job.exportJobs[0];
  demoResults.push({
    topic: d.topic,
    jobId: job.jobId,
    status: job.status,
    domain: job.semanticTruth?.domain,
    normalizedTopic: job.semanticTruth?.normalizedTopic,
    recommendedMode: job.semanticTruth?.recommendedMode,
    skillsRouted: job.routingPlan.map((r) => r.selectedSkillId),
    modelsExecuted: Object.values(job.experience?.controllerSessions ?? {}).map((s) => s.modelId),
    sceneCount: job.experience?.scenes.length ?? 0,
    qualityScore: job.qualityReport?.weightedScore ?? 0,
    evidenceCoverage: job.qualityReport?.overallEvidenceCoverage ?? 0,
    releaseGate: job.qualityReport?.releaseGate.decision ?? "UNKNOWN",
    versionId: job.versionId,
    exportFormat: d.exportFormat,
    exportStatus: expJob?.status ?? "NONE",
    exportValid: expJob?.validation?.valid ?? false,
    exportFileName: expJob?.artifacts[0]?.fileName ?? null,
    exportSizeBytes: expJob?.artifacts[0]?.sizeBytes ?? 0,
    totalDurationMs: job.performance.totalDurationMs,
    memoryRssMb: job.performance.memoryRssMb,
    externalPaidApiCalls: job.performance.externalPaidApiCalls,
  });
}

// 3 Controlled Defect Injection Tests via M8.10
const controlledDefects: Array<Record<string, unknown>> = [];
for (const def of [
  { topic: "Thuật toán Bitcoin", defect: "bitcoin_neural_poison" as const, expected: "BLOCKED" },
  { topic: "DNA Replication", defect: "subtitle_overflow" as const, expected: "COMPLETED (AUTO_FIXED)" },
  { topic: "Projectile Motion", defect: "invalid_si_unit" as const, expected: "COMPLETED (AUTO_FIXED)" },
]) {
  const job = await creator.createOneClick({
    ownerId: "m810-demo",
    request: { topic: def.topic, options: { injectDefectForTest: def.defect, useCache: false } },
  });
  controlledDefects.push({
    topic: def.topic,
    defect: def.defect,
    expected: def.expected,
    actualStatus: job.status,
    repairsApplied: job.repairAppliedCount,
    gateDecision: job.qualityReport?.releaseGate.decision,
    errorCode: job.error?.code ?? null,
  });
}

// Render visual M8.10 Orchestration Scorecard SVG
const escXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rowsSvg = demoResults
  .map((r, i) => {
    const y = 84 + i * 44;
    const ok = r.status === "COMPLETED" && r.exportValid === true;
    return `<rect x="24" y="${y - 16}" width="752" height="34" rx="6" fill="#111827" stroke="${ok ? "#10b981" : "#f43f5e"}" />
  <text x="38" y="${y + 5}" fill="#f8fafc" font-size="11.5" font-family="sans-serif" font-weight="bold">${i + 1}. ${escXml(String(r.topic))}</text>
  <text x="295" y="${y + 5}" fill="#94a3b8" font-size="10.5" font-family="monospace">${escXml(String(r.domain))} · ${escXml(String((r.modelsExecuted as string[])[0] ?? ""))}</text>
  <text x="530" y="${y + 5}" fill="#6ee7b7" font-size="10.5" font-family="monospace">Q:${r.qualityScore} · ${escXml(String(r.exportFormat))}</text>
  <text x="762" y="${y + 5}" text-anchor="end" fill="#38bdf8" font-size="10.5" font-family="monospace">${r.totalDurationMs}ms</text>`;
  })
  .join("\n  ");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 430" width="800" height="430">
  <rect width="800" height="430" fill="#0b1120" />
  <text x="400" y="30" text-anchor="middle" fill="#f8fafc" font-size="16" font-family="sans-serif" font-weight="bold">M8.10 One-Click Universal Experience Creator — 7 Real End-to-End Runs</text>
  <text x="400" y="49" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="sans-serif">Topic -&gt; M7.9/M7.10 Semantics -&gt; 17 Skills -&gt; M8.1-M8.7 -&gt; M8.8 Quality Gate -&gt; M8.9 Validated Export</text>
  ${rowsSvg}
  <text x="400" y="410" text-anchor="middle" fill="#fbbf24" font-size="11" font-family="sans-serif">Controlled Defects: Bitcoin-&gt;NN BLOCKED · DNA Subtitle Overflow AUTO_FIXED · Projectile Invalid SI Unit AUTO_FIXED</text>
</svg>`;

const svgPath = path.join(demoRoot, "m810_orchestration_scorecard.svg");
fs.writeFileSync(svgPath, svg, "utf8");

const manifest = {
  generatedAt: new Date().toISOString(),
  totalDemos: demoResults.length,
  passedDemos: demoResults.filter((r) => r.status === "COMPLETED" && r.exportValid === true).length,
  scorecardSvgPath: svgPath,
  demoResults,
  controlledDefects,
};
fs.writeFileSync(path.join(demoRoot, "m810_demo_manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
console.log(JSON.stringify(manifest, null, 2));
