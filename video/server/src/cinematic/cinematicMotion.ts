/**
 * CinematicMotion — camera moves + Ken Burns 2D fallback language.
 */
import type { SupportedCameraMove } from "./types.js";
import { resolveCinematicCameraMove } from "./cinematicCamera.js";

export type KenBurnsMotion =
  | "zoom_in"
  | "zoom_out"
  | "pan_left"
  | "pan_right"
  | "pan_up"
  | "static";

export class CinematicMotionEngine {
  toKenBurns(move: SupportedCameraMove): KenBurnsMotion {
    switch (move) {
      case "dolly_in":
        return "zoom_in";
      case "dolly_out":
        return "zoom_out";
      case "pan_left":
        return "pan_left";
      case "pan_right":
        return "pan_right";
      case "crane_up":
        return "pan_up";
      case "orbit":
        return "pan_left";
      case "static":
      default:
        return "static";
    }
  }

  resolveRequested(requested: string | undefined): {
    vpMove: SupportedCameraMove;
    kenBurns: KenBurnsMotion;
    supported: boolean;
    fallbackReason?: string;
  } {
    const r = resolveCinematicCameraMove(requested);
    return {
      vpMove: r.move,
      kenBurns: this.toKenBurns(r.move),
      supported: r.supported,
      fallbackReason: r.fallbackReason,
    };
  }
}
