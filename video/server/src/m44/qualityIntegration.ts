/**
 * M4.4 Phase J — M4.1.1 & M4.3 Visual & Scientific Quality Integration.
 *
 * Adds strict automated visual & scientific checks on top of M4.1.1/M4.3 gates
 * without weakening any prior thresholds (bitrate, freeze, blackdetect, AV sync,
 * resolution, subtitle bounds). Keeps human-only checks strictly NOT_VERIFIED.
 */
import type { M43QualityCheck } from "../m43/types.js";
import { aggregateM43Verdict } from "../m43/qualityGates.js";
import {
  checkSafeZoneContainment,
  computeSafeZones,
  contrastRatioHex,
  detectLabelCollisions,
  getDomainTheme,
  type LabeledBox,
} from "./designSystem.js";
import { validateScene3D } from "./engine3d.js";
import { evaluateSceneAt, validateSceneGraph } from "./sceneGraph.js";
import { verifyScientificMotionSync } from "./scientificMotion.js";
import type {
  M44DynamicSceneSpec,
  M44EvaluatedScene,
  M44RenderMetrics,
  M44VisualQcReport,
} from "./types.js";

export function runM44VisualAndScientificQc(opts: {
  spec: M44DynamicSceneSpec;
  evaluatedSamples?: M44EvaluatedScene[];
  renderMetrics?: M44RenderMetrics;
}): M44VisualQcReport {
  const { spec } = opts;
  const scene = spec.scene;
  const checks: M43QualityCheck[] = [];

  // 1. Scene graph integrity
  const sgVal = validateSceneGraph(scene);
  checks.push({
    id: "m44_scene_graph_valid",
    category: "video",
    status: sgVal.ok ? "PASS" : "FAILED",
    detail: sgVal.ok
      ? `${scene.nodes.length} nodes, ${scene.tracks.length} tracks, ${scene.segments.length} segments valid`
      : sgVal.issues.map((i) => `${i.code}: ${i.message}`).join("; "),
    automated: true,
  });

  // 2. 3D scene validation (when present)
  if (scene.scene3D) {
    const s3Val = validateScene3D(scene.scene3D);
    checks.push({
      id: "m44_scene_3d_valid",
      category: "video",
      status: s3Val.ok ? "PASS" : "FAILED",
      detail: s3Val.ok
        ? `3D scene ${scene.scene3D.id}: ${scene.scene3D.objects.length} objects, projection=${scene.scene3D.camera.projection}`
        : s3Val.issues.map((i) => i.message).join("; "),
      automated: true,
    });
  }

  // 3. Aspect ratio check
  const ratio = scene.width / scene.height;
  const expectedRatio =
    scene.aspectRatio === "landscape_16x9"
      ? 16 / 9
      : scene.aspectRatio === "square_1x1"
        ? 1
        : 9 / 16;
  const aspectOk = Math.abs(ratio - expectedRatio) < 0.02;
  checks.push({
    id: "m44_aspect_ratio",
    category: "video",
    status: aspectOk ? "PASS" : "FAILED",
    detail: `${scene.width}x${scene.height} (${scene.aspectRatio})`,
    automated: true,
  });

  // 4. Safe zones & text collision check for HUD zones
  const zones = computeSafeZones(scene.width, scene.height);
  const hudBoxes: LabeledBox[] = [
    { id: "header", text: "Title/Subtitle", rect: zones.headerZone },
    { id: "visual_stage", text: "Visual Stage", rect: zones.visualStage },
    { id: "equation_box", text: "Equation Panel", rect: zones.equationZone },
    { id: "disclaimer", text: "Disclaimer", rect: zones.disclaimerZone },
  ];
  const collisions = detectLabelCollisions(hudBoxes);
  const safeErrors: string[] = [];
  for (const box of hudBoxes) {
    const res = checkSafeZoneContainment(box.rect, zones, false);
    if (!res.ok) safeErrors.push(`${box.id}: ${res.reason}`);
  }
  checks.push({
    id: "m44_text_safe_zones",
    category: "subtitles",
    status: safeErrors.length === 0 ? "PASS" : "FAILED",
    detail:
      safeErrors.length === 0
        ? `All ${hudBoxes.length} HUD/stage zones clear of bottom subtitle band (y>=${zones.subtitleZone.y})`
        : safeErrors.join("; "),
    automated: true,
  });
  checks.push({
    id: "m44_text_collisions",
    category: "video",
    status: collisions.length === 0 ? "PASS" : "FAILED",
    detail:
      collisions.length === 0
        ? "0 HUD/diagram zone collisions"
        : `Overlaps: ${collisions.map((c) => `${c.a}<>${c.b}`).join(", ")}`,
    automated: true,
  });

  // 5. Color contrast check (WCAG 2.1 primary text vs panel & background)
  const theme = getDomainTheme(scene.scientificBinding.domainId);
  const contrastPanel = contrastRatioHex(theme.textPrimary, theme.panelFill);
  const contrastAccent = contrastRatioHex(theme.primaryAccent, theme.panelFill);
  checks.push({
    id: "m44_color_contrast",
    category: "video",
    status: contrastPanel >= 7.0 && contrastAccent >= 3.5 ? "PASS" : contrastPanel >= 4.5 ? "WARNING" : "FAILED",
    detail: `theme=${theme.name} · text/panel=${contrastPanel}:1 · accent/panel=${contrastAccent}:1`,
    automated: true,
  });

  // 6. Camera clipping & scene continuity across sampled timestamps
  const samples =
    opts.evaluatedSamples && opts.evaluatedSamples.length >= 3
      ? opts.evaluatedSamples
      : [0, 0.25, 0.5, 0.75, 1].map((u) => {
          const t = u * scene.durationSec;
          return spec.evaluateDynamicAt(t, evaluateSceneAt(scene, t));
        });

  const clipIssues: string[] = [];
  const disappearIssues: string[] = [];
  const focusIds = new Set(scene.nodes.filter((n) => n.focusTarget).map((n) => n.id));
  for (const ev of samples) {
    if (ev.camera2D.zoom < 0.8 || ev.camera2D.zoom > 1.35) {
      clipIssues.push(`t=${ev.tSec.toFixed(1)}s zoom=${ev.camera2D.zoom.toFixed(2)}`);
    }
    for (const fid of focusIds) {
      const node = ev.nodes.find((n) => n.node.id === fid);
      if (!node || !node.effectiveVisible) {
        // Vertex may intentionally fade in later; only flag disappearance of persistent focus nodes
        const orig = scene.nodes.find((n) => n.id === fid);
        if (orig && orig.opacity > 0.5 && ev.tSec > 0.5 && ev.tSec < scene.durationSec - 0.5) {
          disappearIssues.push(`${fid} vanished at t=${ev.tSec.toFixed(1)}s`);
        }
      }
    }
  }
  checks.push({
    id: "m44_camera_clipping",
    category: "video",
    status: clipIssues.length === 0 ? "PASS" : "WARNING",
    detail: clipIssues.length === 0 ? "Camera zoom/pan within safe clarity bounds" : clipIssues.join("; "),
    automated: true,
  });
  checks.push({
    id: "m44_scene_continuity",
    category: "timeline",
    status: disappearIssues.length === 0 ? "PASS" : "FAILED",
    detail:
      disappearIssues.length === 0
        ? `0 unexpected focus-object disappearances across ${samples.length} sampled frames`
        : disappearIssues.join("; "),
    automated: true,
  });

  // 7. Scientific state consistency against authoritative M4.2 DomainModel
  const sciSync = verifyScientificMotionSync(spec.model, samples);
  checks.push({
    id: "m44_scientific_state_sync",
    category: "scientific",
    status: sciSync.ok ? "PASS" : "FAILED",
    detail: sciSync.ok
      ? `Animation states match M4.2 ${spec.model.domainId}/${spec.model.conceptId} equations (${sciSync.checkedSamples} samples)`
      : sciSync.errors.slice(0, 4).join("; "),
    automated: true,
  });

  // 8. Dropped frames / render metrics integrity (when renderMetrics supplied)
  if (opts.renderMetrics) {
    checks.push({
      id: "m44_frame_integrity",
      category: "video",
      status: opts.renderMetrics.droppedFrames === 0 && !opts.renderMetrics.cancelled ? "PASS" : "FAILED",
      detail: `rendered=${opts.renderMetrics.framesRendered}, cached=${opts.renderMetrics.framesFromCache}, dropped=${opts.renderMetrics.droppedFrames}, renderFps=${opts.renderMetrics.renderFps}`,
      automated: true,
    });
  }

  // 9. Mandatory human-only checks (NEVER auto-passed)
  checks.push(
    {
      id: "human_visual_aesthetic_review",
      category: "human",
      status: "NOT_VERIFIED",
      detail: "Automated visual checks cannot certify subjective cinematic aesthetics or visual appeal.",
      automated: false,
    },
    {
      id: "human_pedagogical_clarity",
      category: "human",
      status: "NOT_VERIFIED",
      detail: "Educational effectiveness of animations requires human/learner evaluation.",
      automated: false,
    }
  );

  const automatedChecks = checks.filter((c) => c.automated);
  return {
    version: "m4.4",
    sceneId: scene.sceneId,
    checks,
    automatedVerdict: aggregateM43Verdict(automatedChecks),
    overallVerdict: aggregateM43Verdict(checks),
    warnings: checks.filter((c) => c.status === "WARNING").map((c) => `${c.id}: ${c.detail}`),
    failures: checks.filter((c) => c.status === "FAILED").map((c) => `${c.id}: ${c.detail}`),
    notVerifiedItems: checks.filter((c) => c.status === "NOT_VERIFIED").map((c) => `${c.id}: ${c.detail}`),
    generatedAt: new Date().toISOString(),
  };
}
