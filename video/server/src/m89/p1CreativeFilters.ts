/**
 * Minimal P1 creative-execution pass for M8.9.
 *
 * P1 Creative Direction is attached to every M8.7 scene as metadata.
 * This module makes the renderer consume three measurable instructions:
 *   - camera (animated crop/push-in/pull-back/lateral/orbit)
 *   - lightingColor (subtle color-balance/eq look)
 *   - visualMedium (a distinct 4px accent line)
 *
 * Unknown/unsupported instructions are explicitly UNSUPPORTED and produce no
 * filter. In particular, an unknown camera string is NOT silently mapped to a
 * default push-in. Missing/unknown creative directions produce no filters,
 * preserving legacy output.
 */
import type { M87ComposedScene } from "../m87/types.js";
import type { P1SceneDirection, P1VisualMedium } from "../p1/types.js";

const MEDIUM_ACCENT: Record<P1VisualMedium, string> = {
  abstract_conceptual: "7ee0ff",
  algorithm_animation: "f6b73c",
  scientific_simulation: "34d399",
  mathematical_visualization: "a78bfa",
  cinematic_explainer: "f8fafc",
  historical_documentary: "e76f51",
};

export interface P1FilterChannelAnalysis {
  /** Whether the renderer explicitly supports the requested operation (including a supported no-op). */
  supported: boolean;
  /** Human-readable operation or explicit reason it is unsupported. */
  operation: string;
  /** FFmpeg filter emitted by this channel, or null for a supported no-op / unsupported instruction. */
  filter: string | null;
  /** Present when the instruction is unsupported; never used to claim an unrelated effect. */
  reason?: string;
  /** Declared RGB channel shifts for lighting (rs/gs/bs), used by P1.3 verification direction checks. */
  colorShift?: { rs: number; gs: number; bs: number };
}

export interface P1CreativeFilterAnalysis {
  camera: P1FilterChannelAnalysis;
  lighting: P1FilterChannelAnalysis;
  medium: P1FilterChannelAnalysis;
  filters: string[];
}

function unsupportedChannel(operation: string, reason: string): P1FilterChannelAnalysis {
  return { supported: false, operation, filter: null, reason };
}

function cameraAnalysis(
  camera: string,
  width: number,
  height: number,
  durationSec: number,
  fps: number
): P1FilterChannelAnalysis {
  const c = camera.toLowerCase();
  const frames = Math.max(1, Math.round(durationSec * fps));
  const centered = (zoomExpr: string, xExpr?: string, yExpr?: string) =>
    `zoompan=z='${zoomExpr}':x='${xExpr ?? `iw/2-(iw/zoom/2)`}':y='${yExpr ?? `ih/2-(ih/zoom/2)`}':d=1:s=${width}x${height}:fps=${fps}`;

  if (!camera.trim()) {
    return unsupportedChannel("none (missing camera)", "Camera instruction is missing.");
  }
  if (/static|locked[-\s]?off|no camera|\bnone\b/i.test(c)) {
    return {
      supported: true,
      operation: "none (static locked-off camera)",
      filter: null,
    };
  }
  if (/pull-?back|zoom ?out|zoom out/i.test(c)) {
    return {
      supported: true,
      operation: "pull-back / zoom-out (2D crop, not 3D)",
      filter: centered(`1.12-0.12*min(1,on/${frames})`),
    };
  }
  if (/orbit/i.test(c)) {
    return {
      supported: true,
      operation: "orbit (2D lateral crop, not genuine 3D orbit)",
      filter: centered(
        `1.04`,
        `(iw-iw/zoom)*sin(3.14159265*on/${frames})/2`,
        `ih/2-(ih/zoom/2)`
      ),
    };
  }
  if (/lateral|track|pan|sweep/i.test(c)) {
    return {
      supported: true,
      operation: "lateral/track/pan (2D crop, not 3D dolly)",
      filter: centered(
        `1.04`,
        `(iw-iw/zoom)*min(1,on/${frames})`,
        `ih/2-(ih/zoom/2)`
      ),
    };
  }
  if (/push-?in|zoom ?in|push in/i.test(c)) {
    return {
      supported: true,
      operation: "push-in / zoom-in (2D crop, not 3D dolly)",
      filter: centered(`1+0.06*min(1,on/${frames})`),
    };
  }
  return unsupportedChannel(
    "none (unsupported camera instruction)",
    `Unsupported camera instruction: ${camera.trim()}`
  );
}

function lightingAnalysis(lightingColor: string): P1FilterChannelAnalysis {
  const s = lightingColor.toLowerCase().trim();
  if (!s) {
    return unsupportedChannel("none (missing lighting)", "Lighting instruction is missing.");
  }
  if (/neutral|no color|studio|\bnone\b/i.test(s)) {
    return {
      supported: true,
      operation: "none (neutral lighting)",
      filter: null,
    };
  }

  let rs = 0;
  let gs = 0;
  let bs = 0;
  let matched = false;

  if (/warm|amber/.test(s)) {
    rs += 0.06;
    gs += 0.01;
    bs -= 0.05;
    matched = true;
  }
  if (/cool|cyan/.test(s)) {
    rs -= 0.03;
    gs += 0.01;
    bs += 0.05;
    matched = true;
  }
  if (/violet|magenta/.test(s)) {
    rs += 0.03;
    gs -= 0.01;
    bs += 0.05;
    matched = true;
  }
  if (/green/.test(s)) {
    rs -= 0.03;
    gs += 0.04;
    bs -= 0.03;
    matched = true;
  }

  if (!matched) {
    return unsupportedChannel(
      "none (unsupported lighting instruction)",
      `Unsupported lighting keyword: ${lightingColor.trim()}`
    );
  }
  if (Math.abs(rs) + Math.abs(gs) + Math.abs(bs) < 0.001) {
    return {
      supported: true,
      operation: "none (no color shift)",
      filter: null,
    };
  }

  const r = rs.toFixed(3);
  const g = gs.toFixed(3);
  const b = bs.toFixed(3);
  return {
    supported: true,
    operation: `colorbalance rs=${r}:gs=${g}:bs=${b} + eq contrast/saturation`,
    filter: `colorbalance=rs=${r}:gs=${g}:bs=${b}:rm=${r}:gm=${g}:bm=${b}:rh=${r}:gh=${g}:bh=${b},eq=contrast=1.02:saturation=1.04`,
    colorShift: { rs, gs, bs },
  };
}

function mediumAnalysis(medium: P1VisualMedium, width: number): P1FilterChannelAnalysis {
  const color = MEDIUM_ACCENT[medium];
  if (!color) {
    return unsupportedChannel(
      "none (unsupported visual medium)",
      `Unsupported visual medium: ${medium}`
    );
  }
  return {
    supported: true,
    operation: "4px medium-specific accent line (stylistic indicator only)",
    filter: `drawbox=x=0:y=0:w=${width}:h=4:color=0x${color}@0.95:t=fill`,
  };
}

export function buildP1CreativeFiltersDetailed(
  scene: M87ComposedScene,
  width: number,
  height: number,
  durationSec: number,
  fps: number
): P1CreativeFilterAnalysis {
  const direction: P1SceneDirection | undefined = scene.creativeDirection;
  if (!direction) {
    return {
      camera: unsupportedChannel(
        "none (missing scene direction)",
        "Scene has no P1 creative direction; legacy/missing-direction path."
      ),
      lighting: unsupportedChannel(
        "none (missing scene direction)",
        "Scene has no P1 creative direction; legacy/missing-direction path."
      ),
      medium: unsupportedChannel(
        "none (missing scene direction)",
        "Scene has no P1 creative direction; legacy/missing-direction path."
      ),
      filters: [],
    };
  }

  const camera = cameraAnalysis(direction.camera, width, height, durationSec, fps);
  const lighting = lightingAnalysis(direction.lightingColor);
  const medium = mediumAnalysis(direction.visualMedium, width);
  const filters = [camera.filter, lighting.filter, medium.filter].filter(
    (f): f is string => Boolean(f)
  );

  return { camera, lighting, medium, filters };
}

export function buildP1CreativeFilters(
  scene: M87ComposedScene,
  width: number,
  height: number,
  durationSec: number,
  fps: number
): string[] {
  return buildP1CreativeFiltersDetailed(scene, width, height, durationSec, fps).filters;
}