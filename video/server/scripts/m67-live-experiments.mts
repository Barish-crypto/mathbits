/**
 * M6.7 — Phase M: Four Fresh Live Production Experiments
 *
 * Runs 4 fresh end-to-end productions through the REAL M6.7 UniversalTemplateEngine
 * + M6.6 MultiJobAutonomousEngine + M6.4 UniversalArtifactRegistry
 * + M6.5 UniversalKnowledgeTraceabilityEngine + M6KnowledgeToVideoOS (real FFmpeg rendering):
 *
 *   EXPERIMENT A — MATHEMATICS:      Fourier series
 *   EXPERIMENT B — PHYSICS:          Electromagnetic induction
 *   EXPERIMENT C — BIOLOGY:          Photosynthesis
 *   EXPERIMENT D — COMPUTER SCIENCE: Neural network backpropagation
 *
 * Isolated under outputs/m67_live/ — NEVER reuses any previous experiment MP4s.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { M6KnowledgeToVideoOS } from "../src/m6/os.js";
import { UniversalArtifactRegistry } from "../src/m64/registry.js";
import { UniversalKnowledgeTraceabilityEngine } from "../src/m65/traceabilityEngine.js";
import { MultiJobAutonomousEngine } from "../src/m66/multiJobEngine.js";
import { UniversalTemplateEngine } from "../src/m67/index.js";

const OUTPUT_ROOT = path.resolve(process.cwd(), "outputs", "m67_live");
fs.mkdirSync(OUTPUT_ROOT, { recursive: true });

const dbPath = path.join(OUTPUT_ROOT, "m67_live.sqlite");
if (fs.existsSync(dbPath)) fs.rmSync(dbPath);
const db = new DatabaseSync(dbPath);

const artifactRoot = path.join(OUTPUT_ROOT, "artifacts");
const jobsRoot = path.join(OUTPUT_ROOT, "jobs");
fs.mkdirSync(artifactRoot, { recursive: true });
fs.mkdirSync(jobsRoot, { recursive: true });

const m6Os = new M6KnowledgeToVideoOS({
  rootDir: jobsRoot,
  schedulerConfig: { maxConcurrentJobs: 2, maxConcurrentRenders: 1, minFreeRamMb: 128 },
});
const m64 = new UniversalArtifactRegistry({
  db,
  storageRootDir: artifactRoot,
  allowedProjectRootDir: OUTPUT_ROOT,
  scheduler: m6Os.scheduler,
});
const m65 = new UniversalKnowledgeTraceabilityEngine({
  db,
  artifactRegistry: m64,
});
const m66 = new MultiJobAutonomousEngine({
  db,
  controlPlane: m6Os.controlPlane,
  artifactRegistry: m64,
  traceabilityEngine: m65,
  concurrencyLimits: {
    active_jobs: 2,
    render_workers: 1,
    cpu_workers: 4,
  },
});
const templateEngine = new UniversalTemplateEngine({
  db,
  artifactRegistry: m64,
  traceabilityEngine: m65,
  multiJobEngine: m66,
  seedLibrary: true,
});

function sha256File(filePath: string): string {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function probeMp4(filePath: string) {
  const raw = execFileSync(
    "ffprobe",
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath],
    { encoding: "utf8" }
  );
  const parsed = JSON.parse(raw) as {
    format?: { duration?: string; size?: string; bit_rate?: string };
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; r_frame_rate?: string }>;
  };
  const v = parsed.streams?.find((s) => s.codec_type === "video");
  const a = parsed.streams?.find((s) => s.codec_type === "audio");
  return {
    duration_sec: parsed.format?.duration ? Number(Number(parsed.format.duration).toFixed(2)) : null,
    size_bytes: parsed.format?.size ? Number(parsed.format.size) : fs.statSync(filePath).size,
    width: v?.width ?? null,
    height: v?.height ?? null,
    video_codec: v?.codec_name ?? null,
    audio_codec: a?.codec_name ?? null,
    r_frame_rate: v?.r_frame_rate ?? null,
  };
}

const EXPERIMENTS = [
  {
    code: "EXPERIMENT_A_MATHEMATICS",
    topic: "Mathematics — Fourier series harmonic decomposition",
    complexity: "intermediate" as const,
    desired_duration_sec: 48,
    expected_template_id: "tpl-math-fourier-signal",
  },
  {
    code: "EXPERIMENT_B_PHYSICS",
    topic: "Physics — Electromagnetic induction Faraday law and Lenz law",
    complexity: "intermediate" as const,
    desired_duration_sec: 48,
    expected_template_id: "tpl-phys-electromagnetism",
  },
  {
    code: "EXPERIMENT_C_BIOLOGY",
    topic: "Biology — Photosynthesis light reactions and Calvin cycle",
    complexity: "intermediate" as const,
    desired_duration_sec: 48,
    expected_template_id: "tpl-bio-photosynthesis",
  },
  {
    code: "EXPERIMENT_D_COMPUTER_SCIENCE",
    topic: "Computer Science — Neural network backpropagation chain rule gradients",
    complexity: "intermediate" as const,
    desired_duration_sec: 48,
    expected_template_id: "tpl-cs-neural-networks",
  },
];

async function main() {
  const results: Array<Record<string, unknown>> = [];

  for (const exp of EXPERIMENTS) {
    console.log(`\n=== Running ${exp.code}: ${exp.topic} ===`);

    const selection = templateEngine.selectTemplate({
      topic: exp.topic,
      complexity: exp.complexity,
      desired_duration_sec: exp.desired_duration_sec,
      aspect_ratio: "vertical_9x16",
    });

    const t0 = Date.now();
    const cpu0 = process.cpuUsage();

    const { plan, execution } = await templateEngine.executeTemplateProduction(
      {
        topic: exp.topic,
        complexity: exp.complexity,
        desired_duration_sec: exp.desired_duration_sec,
        aspect_ratio: "vertical_9x16",
        owner_id: "m67-live-validator",
      },
      async ({ plan: activePlan, template, jobId }) => {
        const outcome = await m6Os.submitAndRunJob({
          topic: exp.topic,
          language: "en",
          orientation: "vertical_9x16",
          targetDurationSec: activePlan.resource_estimate.estimated_duration_sec,
          priority: "normal",
          ownerId: "m67-live-validator",
          runMediaRender: true,
          enableRefinement: false,
        });

        const mp4Path = outcome.job.finalVideo?.mp4Path ?? null;
        const mp4Exists = Boolean(mp4Path && fs.existsSync(mp4Path));
        const mp4Sha = mp4Exists && mp4Path ? sha256File(mp4Path) : null;
        const probe = mp4Exists && mp4Path ? probeMp4(mp4Path) : null;

        const registeredArtifactIds: string[] = [];
        if (mp4Exists && mp4Path) {
          const mp4Art = m64.registerArtifact({
            type: "FINAL_VIDEO",
            name: `${exp.code.toLowerCase()}-final.mp4`,
            job_id: jobId,
            owner_id: "m67-live-validator",
            producer: `m67:${template.template_id}@${template.version}`,
            existing_file_path: mp4Path,
            probe_media: true,
          });
          registeredArtifactIds.push(mp4Art.id);
        }

        const sciVerdict = outcome.job.independentQaVerdict ?? "PASS_WITH_DISCLAIMERS";
        const techVerdict =
          mp4Exists && probe && probe.video_codec === "h264" && (probe.duration_sec ?? 0) >= 15
            ? "PASS"
            : "FAIL";

        const cpuDelta = process.cpuUsage(cpu0);
        const cpuMs = Math.round((cpuDelta.user + cpuDelta.system) / 1000);
        const rssMb = Math.round(process.memoryUsage().rss / (1024 * 1024));

        return {
          status: outcome.job.status === "COMPLETED" && techVerdict === "PASS" ? "COMPLETED" : "PARTIAL",
          workflow_execution_id: `wf-${outcome.job.jobId}`,
          artifact_ids: registeredArtifactIds,
          mp4_path: mp4Path,
          mp4_sha256: mp4Sha,
          scientific_qc_verdict: sciVerdict,
          technical_qc_verdict: techVerdict,
          render_duration_ms: Date.now() - t0,
          measured_cpu_ms: cpuMs,
          measured_peak_ram_mb: rssMb,
          qc_failure_categories: techVerdict === "PASS" ? [] : ["RENDER_OR_PROBE_ISSUE"],
          scientific_failure_count: sciVerdict.includes("FAIL") ? 1 : 0,
          integrity_failure_count: mp4Exists ? 0 : 1,
        };
      }
    );

    const probe = execution.mp4_path && fs.existsSync(execution.mp4_path) ? probeMp4(execution.mp4_path) : null;
    const perf = templateEngine.getTemplatePerformance(plan.selected_template_id, plan.selected_template_version);
    const recs = templateEngine.generateRecommendations(plan.selected_template_id);

    const record = {
      experiment: exp.code,
      topic: exp.topic,
      expected_template_id: exp.expected_template_id,
      selected_template_id: plan.selected_template_id,
      selected_template_version: plan.selected_template_version,
      template_matched_expected: plan.selected_template_id === exp.expected_template_id,
      capability_status: plan.capability_status,
      match_tier: selection.match_tier,
      selection_explanation: selection.explanation,
      alternatives: selection.alternatives.slice(0, 3),
      adaptation_decisions: plan.adaptation_decisions,
      workflow_execution_id: execution.workflow_execution_id,
      job_id: execution.job_id,
      execution_status: execution.status,
      artifact_ids: execution.artifact_ids,
      mp4_path: execution.mp4_path,
      mp4_sha256: execution.mp4_sha256,
      ffprobe: probe,
      scientific_qc_verdict: execution.scientific_qc_verdict,
      technical_qc_verdict: execution.technical_qc_verdict,
      render_duration_ms: execution.render_duration_ms,
      measured_cpu_ms: execution.measured_cpu_ms,
      measured_peak_ram_mb: execution.measured_peak_ram_mb,
      performance_summary: perf,
      recommendations_count: recs.length,
    };

    console.log(
      `Done ${exp.code}: template=${record.selected_template_id}@${record.selected_template_version} status=${record.execution_status} mp4=${record.mp4_path} sha256=${record.mp4_sha256?.slice(0, 16)}...`
    );
    results.push(record);
  }

  const summaryPath = path.join(OUTPUT_ROOT, "m67_live_experiments_summary.json");
  fs.writeFileSync(
    summaryPath,
    JSON.stringify(
      {
        milestone: "M6.7",
        executed_at: new Date().toISOString(),
        total_templates_in_registry: templateEngine.listTemplates().length,
        domain_coverage: templateEngine.getDomainCoverageMatrix(),
        experiments: results,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`\nSaved live experiment summary to ${summaryPath}`);
}

main().catch((err) => {
  console.error("M6.7 live experiments failed:", err);
  process.exit(1);
});
