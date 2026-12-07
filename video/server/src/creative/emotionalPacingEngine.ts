/**
 * EmotionalPacingEngine — intensity curve + retention notes (no watch-time claims).
 * Owned by ScriptwriterAgent; uses retentionEngine honestly.
 */
import { analyzeRetention } from "../content/retentionEngine.js";
import type {
  CreativeBrief,
  EmotionalPacingPlan,
  NarrativePlan,
} from "./types.js";

export class EmotionalPacingEngine {
  build(brief: CreativeBrief, narrative: NarrativePlan): EmotionalPacingPlan {
    const retention = analyzeRetention({
      script: narrative.spokenScript,
      beats: narrative.beats.map((b) => ({
        role: b.role as "hook" | "context" | "main" | "example" | "insight" | "conclusion" | "cta",
        text: b.text,
        targetSec: b.targetSec,
      })),
      language: brief.language,
    });

    let t = 0;
    const curve = narrative.beats.map((b) => {
      const atSec = t + b.targetSec / 2;
      t += b.targetSec;
      const intensity =
        b.role === "hook"
          ? 0.85
          : b.role === "insight"
            ? 0.9
            : b.role === "cta"
              ? 0.75
              : b.role === "main"
                ? 0.7
                : 0.45;
      return {
        atSec: Math.round(atSec * 100) / 100,
        intensity,
        label: `${b.role}:${b.emotion}`,
      };
    });

    const peak = curve.reduce((a, b) => (b.intensity > a.intensity ? b : a), curve[0]);

    return {
      curve,
      peakSec: peak?.atSec ?? brief.durationTargetSec * 0.55,
      lullAvoidance: [
        "avoid consecutive low-intensity beats without visual change",
        ...retention.visualChangeCues.slice(0, 4),
      ],
      retentionNotes: retention.issues.map(
        (i) => `${i.kind}: ${i.suggestion} (${i.severity})`
      ),
    };
  }
}
