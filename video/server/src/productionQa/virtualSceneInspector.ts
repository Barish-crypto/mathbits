/**
 * VirtualSceneInspector — M19 3D path only. Separate from free 2D produce checks.
 */
import fs from "node:fs";
import { evaluateSharedFfprobeGate } from "../rendering/sharedFfprobeGate.js";
import { PRODUCTION_QA_AGENT_MAP } from "./rubrics.js";
import { evidence, meanConfidence, newId, statusFromFindings } from "./helpers.js";
import type { InspectorReport, ProductionQaRunInput, QualityFinding } from "./types.js";

export async function runVirtualSceneInspector(
  input: ProductionQaRunInput
): Promise<InspectorReport> {
  const t0 = Date.now();
  const owningAgent = PRODUCTION_QA_AGENT_MAP.virtual_scene;
  const findings: QualityFinding[] = [];
  const limitations = [
    "Applies only to Virtual Studio / true3D path",
    "GPU offline render remains unimplemented (M19 honesty)",
    "Does not re-run CPU raster — validates scene JSON + output evidence",
  ];

  if (!input.virtualStudio) {
    return {
      inspectorId: "virtual_scene",
      status: "SKIPPED",
      score: null,
      confidence: 1,
      findings: [
        {
          id: newId("f"),
          inspectorId: "virtual_scene",
          code: "skipped_free_2d",
          severity: "info",
          status: "SKIPPED",
          message: "Free 2D produce path — VirtualSceneInspector skipped",
          evidence: [
            evidence({
              kind: "measured",
              summary: "virtualStudio=false",
              metric: "pathKind",
              value: "free_2d",
              confidence: 1,
            }),
          ],
          confidence: 1,
        },
      ],
      evidence: [],
      limitations,
      warnings: [],
      durationMs: Date.now() - t0,
      owningAgent,
    };
  }

  if (input.sceneJsonPath && fs.existsSync(input.sceneJsonPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(input.sceneJsonPath, "utf8")) as {
        version?: string;
        objects?: unknown[];
        cameras?: unknown[];
        lights?: unknown[];
        meta?: { honesty?: { offlineRender?: string; renderMode?: string } };
      };
      const objN = Array.isArray(raw.objects) ? raw.objects.length : 0;
      const camN = Array.isArray(raw.cameras) ? raw.cameras.length : 0;
      const lightN = Array.isArray(raw.lights) ? raw.lights.length : 0;
      findings.push({
        id: newId("f"),
        inspectorId: "virtual_scene",
        code: "scene_json_ok",
        severity: "info",
        status: objN > 0 && camN > 0 ? "PASSED" : "FAILED",
        message: `Scene JSON objects=${objN} cameras=${camN} lights=${lightN} version=${raw.version || "n/a"}`,
        evidence: [
          evidence({
            kind: "measured",
            summary: "Parsed VirtualScene document",
            path: input.sceneJsonPath,
            metric: "objectCount",
            value: objN,
            confidence: 0.95,
          }),
        ],
        confidence: 0.95,
        correctionMode: objN === 0 ? "REQUIRES_APPROVAL" : undefined,
      });
      if (raw.meta?.honesty?.offlineRender === "gpu_unimplemented") {
        findings.push({
          id: newId("f"),
          inspectorId: "virtual_scene",
          code: "gpu_offline_unimplemented",
          severity: "info",
          status: "NOT_CONNECTED",
          message: "GPU offline final render honestly unimplemented",
          evidence: [
            evidence({
              kind: "measured",
              summary: "meta.honesty.offlineRender=gpu_unimplemented",
              path: input.sceneJsonPath,
              metric: "offlineRender",
              value: "gpu_unimplemented",
            }),
          ],
          confidence: 1,
        });
      }
    } catch (e) {
      findings.push({
        id: newId("f"),
        inspectorId: "virtual_scene",
        code: "scene_json_corrupt",
        severity: "failure",
        status: "FAILED",
        message: e instanceof Error ? e.message : String(e),
        evidence: [
          evidence({
            kind: "measured",
            summary: "JSON parse failed",
            path: input.sceneJsonPath,
            metric: "parse",
            value: false,
          }),
        ],
        confidence: 0.95,
        correctionMode: "REQUIRES_APPROVAL",
      });
    }
  } else {
    findings.push({
      id: newId("f"),
      inspectorId: "virtual_scene",
      code: "scene_json_missing",
      severity: "warning",
      status: "PASSED_WITH_WARNINGS",
      message: "VP job without scene JSON path — validating MP4 only",
      evidence: [
        evidence({
          kind: "unavailable",
          summary: "sceneJsonPath missing",
          confidence: 0,
        }),
      ],
      confidence: 0.4,
      correctionMode: "RECOMMEND",
    });
  }

  if (input.videoPath && fs.existsSync(input.videoPath)) {
    const gate = await evaluateSharedFfprobeGate({
      videoPath: input.videoPath,
      requireAudio: false,
      requireH264: true,
      minBytes: 2048,
      minDurationSec: 0.5,
    });
    findings.push({
      id: newId("f"),
      inspectorId: "virtual_scene",
      code: gate.passed ? "vp_mp4_ok" : "vp_mp4_failed",
      severity: gate.passed ? "info" : "failure",
      status: gate.passed ? "PASSED" : "FAILED",
      message: gate.passed
        ? `VP MP4 ok ${gate.width}x${gate.height} ${gate.durationSec}s`
        : `VP MP4 gate failed: ${gate.failReasons.join(",")}`,
      evidence: [
        evidence({
          kind: "measured",
          summary: "shared ffprobe gate (audio optional for VP)",
          path: input.videoPath,
          metric: "ffprobe_passed",
          value: gate.passed,
          confidence: 0.95,
        }),
      ],
      confidence: 0.95,
      correctionMode: gate.passed ? undefined : "REQUIRES_APPROVAL",
    });
  } else {
    findings.push({
      id: newId("f"),
      inspectorId: "virtual_scene",
      code: "vp_mp4_missing",
      severity: "failure",
      status: "FAILED",
      message: "Virtual Studio output MP4 missing",
      evidence: [
        evidence({
          kind: "unavailable",
          summary: "videoPath missing for VP",
          confidence: 0,
        }),
      ],
      confidence: 0.9,
      correctionMode: "REQUIRES_APPROVAL",
    });
  }

  const status = statusFromFindings(
    findings.filter((f) => f.code !== "gpu_offline_unimplemented")
  );
  const score = status === "FAILED" ? 25 : status === "PASSED_WITH_WARNINGS" ? 70 : 88;

  return {
    inspectorId: "virtual_scene",
    status,
    score,
    confidence: meanConfidence(findings.map((f) => f.confidence)),
    findings,
    evidence: findings.flatMap((f) => f.evidence),
    limitations,
    warnings: [],
    durationMs: Date.now() - t0,
    owningAgent,
  };
}
