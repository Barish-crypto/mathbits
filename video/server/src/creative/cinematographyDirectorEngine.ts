/**
 * CinematographyDirectorEngine — shot list with honest camera fallbacks.
 * Owned by StoryboardAgent; executes via M19 VP cameras or 2D Ken Burns.
 */
import type {
  CameraFallback,
  CinematographyPlan,
  CinematographyShot,
  CreativeBrief,
  CreativeConcept,
  NarrativePlan,
  SupportedCameraMove,
} from "./types.js";

export const SUPPORTED_VP_MOVES: readonly SupportedCameraMove[] = [
  "static",
  "dolly_in",
  "dolly_out",
  "pan_left",
  "pan_right",
  "orbit",
  "crane_up",
] as const;

const SUPPORTED_SET = new Set<string>(SUPPORTED_VP_MOVES);

/** Map creative/cinema vocabulary → executable move or 2D fallback. */
export function resolveCameraMove(
  requested: string,
  preferVp: boolean
): CameraFallback {
  const raw = (requested || "static").trim().toLowerCase().replace(/\s+/g, "_");
  if (SUPPORTED_SET.has(raw)) {
    return {
      requested: raw,
      resolved: raw as SupportedCameraMove,
      path: "vp_camera",
      reason: "natively supported by M19 VirtualCameraEngine",
      supported: true,
    };
  }

  const table: Array<{ re: RegExp; vp: SupportedCameraMove; kb: CameraFallback["resolved"]; why: string }> = [
    { re: /handheld|shake|verite/, vp: "static", kb: "zoom_in", why: "handheld_shake unsupported — static/zoom_in" },
    { re: /whip.?pan|swish/, vp: "pan_right", kb: "pan_right", why: "whip_pan unsupported — soft pan_right" },
    { re: /dutch|roll|tilt.?angle/, vp: "static", kb: "static", why: "dutch_angle_roll unsupported — static" },
    { re: /rack.?focus|pull.?focus/, vp: "dolly_in", kb: "zoom_in", why: "rack_focus unsupported — dolly_in/zoom_in" },
    { re: /drone|aerial|flyover/, vp: "crane_up", kb: "pan_up", why: "drone_flyover unsupported — crane_up/pan_up" },
    { re: /steadicam|follow|tracking/, vp: "dolly_in", kb: "zoom_in", why: "steadicam_follow unsupported — dolly_in" },
    { re: /push.?in|zoom.?in/, vp: "dolly_in", kb: "zoom_in", why: "mapped push-in" },
    { re: /pull.?out|zoom.?out/, vp: "dolly_out", kb: "zoom_out", why: "mapped pull-out" },
    { re: /orbit|circle/, vp: "orbit", kb: "pan_left", why: "mapped orbit" },
    { re: /crane|rise/, vp: "crane_up", kb: "pan_up", why: "mapped crane" },
    { re: /pan.?left/, vp: "pan_left", kb: "pan_left", why: "mapped pan_left" },
    { re: /pan.?right/, vp: "pan_right", kb: "pan_right", why: "mapped pan_right" },
  ];

  for (const row of table) {
    if (row.re.test(raw) || row.re.test(requested)) {
      const native = SUPPORTED_SET.has(raw);
      if (preferVp) {
        return {
          requested: raw,
          resolved: row.vp,
          path: "vp_camera",
          reason: row.why,
          // supported = requested move is natively executable (not merely the fallback)
          supported: native,
        };
      }
      return {
        requested: raw,
        resolved: row.kb,
        path: row.kb === "static" ? "static" : "ken_burns_2d",
        reason: `${row.why} (2D path)`,
        supported: false,
      };
    }
  }

  return {
    requested: raw,
    resolved: preferVp ? "dolly_in" : "zoom_in",
    path: preferVp ? "vp_camera" : "ken_burns_2d",
    reason: `unknown move "${raw}" — default ${preferVp ? "dolly_in" : "zoom_in"}`,
    supported: false,
  };
}

function genreShotMoves(genre: string): string[] {
  switch (genre) {
    case "futuristic":
      return ["orbit", "dolly_in", "crane_up", "static"];
    case "nature":
      return ["crane_up", "pan_right", "dolly_in", "static"];
    case "product":
      return ["orbit", "dolly_in", "dolly_out", "static"];
    case "educational":
      return ["dolly_in", "static", "pan_left", "static"];
    default:
      return ["dolly_in", "pan_right", "dolly_out", "static"];
  }
}

export class CinematographyDirectorEngine {
  build(
    brief: CreativeBrief,
    concept: CreativeConcept,
    narrative: NarrativePlan,
    opts?: { preferVp?: boolean; requestedMoves?: string[] }
  ): CinematographyPlan {
    const preferVp = !!opts?.preferVp;
    const moves = opts?.requestedMoves?.length
      ? opts.requestedMoves
      : genreShotMoves(brief.genre);
    // Inject one intentionally unsupported request for honesty when futuristic asks for drone language
    if (brief.genre === "futuristic" && !opts?.requestedMoves?.length) {
      moves[moves.length - 1] = "drone_flyover";
    }

    let t = 0;
    const shots: CinematographyShot[] = narrative.beats.map((beat, i) => {
      const startSec = t;
      const endSec = t + beat.targetSec;
      t = endSec;
      const requested = moves[i % moves.length] || "dolly_in";
      const fallback = resolveCameraMove(requested, preferVp);
      return {
        id: `shot-${i + 1}`,
        startSec: Math.round(startSec * 100) / 100,
        endSec: Math.round(endSec * 100) / 100,
        subject: beat.visualIntent || beat.role,
        mood: beat.emotion,
        requestedMove: requested,
        fallback,
        fovDeg: brief.genre === "nature" ? 50 : 45,
        lightingHint:
          brief.genre === "futuristic"
            ? "cool key + soft rim"
            : brief.genre === "product"
              ? "studio softbox key"
              : "daylight key",
      };
    });

    const unsupportedRequested = [
      ...new Set(
        shots.filter((s) => !s.fallback.supported || s.fallback.requested !== s.fallback.resolved).map((s) => s.requestedMove)
      ),
    ];

    return {
      shots,
      executableOnVp: preferVp && shots.every((s) => SUPPORTED_SET.has(String(s.fallback.resolved))),
      unsupportedRequested,
      notes: [
        `visual thesis: ${concept.visualThesis}`,
        preferVp
          ? "VP path: only SUPPORTED_VP_MOVES render as camera transforms"
          : "2D path: cinema moves fall back to Ken Burns / static",
        ...shots
          .filter((s) => !s.fallback.supported)
          .map((s) => `fallback: ${s.requestedMove} → ${s.fallback.resolved} (${s.fallback.reason})`),
      ],
    };
  }
}
