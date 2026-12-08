/**
 * End-to-end M4 pipeline for educational Merge Sort (and extensible topics).
 * Research uses M3; media encode delegates to video/server.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VideoProductionOrchestrator } from "./orchestration/orchestrator.js";
import { buildVideoConcept } from "./concept/conceptEngine.js";
import { loadKnowledgeResearchPackage } from "./research/researchPackage.js";
import { buildScript } from "./script/scriptEngine.js";
import { buildStoryboard } from "./storyboard/storyboardEngine.js";
import { runEducationalMergeSortProducer } from "./production/renderDelegate.js";
import {
  buildQualityReportFromProducerQc,
  canMarkCompleted,
} from "./quality/qualityReport.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DEFAULT_KNOWLEDGE = path.join(ROOT, "data", "knowledge", "merge-sort-package");
const DEFAULT_JOBS = path.join(ROOT, "data", "video-jobs");

export interface RunM4PipelineOpts {
  topic?: string;
  language?: string;
  knowledgeDir?: string;
  jobsDir?: string;
  /** When false, skip FFmpeg/TTS producer (unit/integration of control plane only). */
  runRender?: boolean;
}

export async function runM4EducationalPipeline(opts: RunM4PipelineOpts = {}) {
  const topic = opts.topic || "Merge Sort — How Computers Sort Data";
  const language = opts.language || "vi";
  const knowledgeDir = opts.knowledgeDir || DEFAULT_KNOWLEDGE;
  const jobsDir = opts.jobsDir || DEFAULT_JOBS;
  const runRender = opts.runRender !== false;

  const orch = new VideoProductionOrchestrator(jobsDir);
  const job = orch.createJob({
    topic,
    language,
    target_duration: 60,
    aspect_ratio: "16:9",
    output_resolution: "1920x1080",
    visual_style: "modern scientific motion graphics",
    audience_level: "intro",
    knowledge_package_id: "knowledge.merge_sort.v1",
  });

  orch.transition(job.job_id, "RESEARCHING", "Load M3 knowledge package");
  const research = loadKnowledgeResearchPackage(knowledgeDir, topic);
  if (!research.researched) {
    orch.transition(job.job_id, "NEEDS_REVIEW", "Knowledge package missing", "RESEARCH_NOT_CONDUCTED");
    return { job: orch.getJob(job.job_id)!, research, render: null, quality: null };
  }
  const researchPath = path.join(jobsDir, `${job.job_id}.research.json`);
  fs.writeFileSync(researchPath, JSON.stringify(research, null, 2));
  orch.addArtifact(job.job_id, {
    kind: "research_package",
    path: researchPath,
    provenance: ["m3-knowledge-engine", knowledgeDir],
  });

  orch.transition(job.job_id, "FACT_CHECKING", "Attach contested vs supported claims");
  orch.transition(job.job_id, "CONCEPT_DESIGN", "Build concept");
  const concept = buildVideoConcept({
    topic,
    language,
    target_duration: 60,
    aspect_ratio: "16:9",
    audience_level: "intro",
  });
  const conceptPath = path.join(jobsDir, `${job.job_id}.concept.json`);
  fs.writeFileSync(conceptPath, JSON.stringify(concept, null, 2));
  orch.addArtifact(job.job_id, {
    kind: "concept",
    path: conceptPath,
    provenance: ["concept-engine"],
  });

  orch.transition(job.job_id, "SCRIPTING", "Write narration script");
  const script = buildScript(concept, research, language);
  const scriptPath = path.join(jobsDir, `${job.job_id}.script.json`);
  fs.writeFileSync(scriptPath, JSON.stringify(script, null, 2));
  orch.addArtifact(job.job_id, {
    kind: "script",
    path: scriptPath,
    provenance: ["script-engine", ...research.sources.filter((s) => s.consulted).map((s) => s.source_id)],
  });

  orch.transition(job.job_id, "STORYBOARDING", "Build storyboard");
  const storyboard = buildStoryboard(script, concept, "16:9");
  const sbPath = path.join(jobsDir, `${job.job_id}.storyboard.json`);
  fs.writeFileSync(sbPath, JSON.stringify(storyboard, null, 2));
  orch.addArtifact(job.job_id, {
    kind: "storyboard",
    path: sbPath,
    provenance: ["storyboard-engine"],
  });

  orch.transition(job.job_id, "ASSET_PREPARATION", "Assets prepared by producer");
  orch.transition(job.job_id, "ANIMATION", "Delegate merge_sort visualization");
  orch.transition(job.job_id, "AUDIO", "Delegate VN narration TTS");
  orch.transition(job.job_id, "COMPOSITING", "Delegate FFmpeg compose");
  orch.transition(job.job_id, "RENDERING", "Submit real local render");

  let render = null;
  if (runRender) {
    render = await runEducationalMergeSortProducer();
    if (render.final_mp4) {
      orch.addArtifact(job.job_id, {
        kind: "final_mp4",
        path: render.final_mp4,
        provenance: ["video-server-m4-producer", render.mode],
        metadata: { exit_code: render.exit_code, output_dir: render.output_dir },
      });
    }
    if (render.qc_path) {
      orch.addArtifact(job.job_id, {
        kind: "producer_qc",
        path: render.qc_path,
        provenance: ["video-server-m4-producer"],
      });
    }
  }

  orch.transition(job.job_id, "QUALITY_CONTROL", "Inspect QC + artifacts");
  const quality = render?.qc_path
    ? buildQualityReportFromProducerQc(render.qc_path)
    : buildQualityReportFromProducerQc("");

  const qualityPath = path.join(jobsDir, `${job.job_id}.quality.json`);
  fs.writeFileSync(qualityPath, JSON.stringify(quality, null, 2));
  orch.addArtifact(job.job_id, {
    kind: "quality_report",
    path: qualityPath,
    provenance: ["m4-quality"],
  });

  if (canMarkCompleted(quality)) {
    orch.transition(job.job_id, "COMPLETED", "Technical+audio+scientific pass with real MP4");
  } else if (render && !render.ok) {
    orch.transition(
      job.job_id,
      "FAILED",
      "Render/QC failed",
      render.stderr.slice(0, 500) || "RENDER_FAILED"
    );
  } else {
    orch.transition(job.job_id, "NEEDS_REVIEW", "QC incomplete or visual needs review");
  }

  return {
    job: orch.getJob(job.job_id)!,
    research,
    concept,
    script,
    storyboard,
    render,
    quality,
  };
}
