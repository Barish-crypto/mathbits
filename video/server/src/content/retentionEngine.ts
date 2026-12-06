/**
 * Retention engine — detect dull/repetitive sections, pacing, visual change cues.
 * Does not claim to predict watch-time.
 */
import type { RetentionIssue, StoryBeat } from "./types.js";

const FILLER_RE =
  /\b(basically|actually|literally|just|really|very|kind of|sort of|uh|um|thực ra|kiểu như|nói chung là)\b/gi;

export function analyzeRetention(opts: {
  script: string;
  beats?: StoryBeat[];
  language?: string;
}): { issues: RetentionIssue[]; optimizedScript: string; visualChangeCues: string[] } {
  const issues: RetentionIssue[] = [];
  const visualChangeCues: string[] = [];
  let script = (opts.script || "").replace(/\s+/g, " ").trim();

  const sentences = script.split(/(?<=[.!?…])\s+/).filter(Boolean);
  for (const s of sentences) {
    if (s.split(/\s+/).length > 28) {
      issues.push({
        kind: "long_sentence",
        detail: s.slice(0, 80),
        suggestion: "Split into two shorter spoken lines for pacing.",
        severity: "warning",
      });
    }
  }

  const fillers = script.match(FILLER_RE) || [];
  if (fillers.length >= 2) {
    issues.push({
      kind: "filler",
      detail: `filler count=${fillers.length}`,
      suggestion: "Remove filler words that add no information.",
      severity: "info",
    });
    script = script.replace(FILLER_RE, " ").replace(/\s+/g, " ").trim();
  }

  // Repetition: repeated 3+ gram
  const words = script.toLowerCase().split(/\s+/);
  const grams = new Map<string, number>();
  for (let i = 0; i < words.length - 2; i++) {
    const g = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    grams.set(g, (grams.get(g) || 0) + 1);
  }
  for (const [g, n] of grams) {
    if (n >= 2 && g.length > 8) {
      issues.push({
        kind: "repetition",
        detail: `"${g}" ×${n}`,
        suggestion: "Vary wording; keep one instance of the key phrase.",
        severity: "warning",
      });
    }
  }

  if (sentences.length >= 3) {
    const lens = sentences.map((s) => s.split(/\s+/).length);
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    const variance = lens.reduce((a, b) => a + (b - avg) ** 2, 0) / lens.length;
    if (Number.isFinite(variance) && variance < 4) {
      issues.push({
        kind: "flat_pacing",
        detail: `sentence length variance=${variance.toFixed(1)}`,
        suggestion: "Alternate short punch lines with one slightly longer explanation.",
        severity: "info",
      });
    }
  }

  // Pattern interrupt / visual change recommendations (editorial, not auto-views)
  const beats = opts.beats || [];
  for (const b of beats) {
    if (b.role === "hook" || b.role === "insight" || b.role === "example") {
      visualChangeCues.push(`${b.role}: change camera/motion or graphic on this beat`);
      issues.push({
        kind: "weak_visual_cue",
        detail: `beat=${b.role}`,
        suggestion: `Force a visual change (Ken Burns direction / overlay / SVG scene) on ${b.role}.`,
        severity: "info",
      });
    }
  }

  // Soft pattern interrupt: ensure a mid-script punch if missing
  if (!/[?]/.test(script) && script.length > 80) {
    const mid = Math.floor(sentences.length / 2) || 0;
    if (sentences[mid] && !sentences[mid].includes("?")) {
      // don't mutate meaning aggressively — only note
      issues.push({
        kind: "flat_pacing",
        detail: "no mid-script question interrupt",
        suggestion: "Add a short rhetorical question mid-way as a pattern interrupt.",
        severity: "info",
      });
    }
  }

  return { issues, optimizedScript: script, visualChangeCues: [...new Set(visualChangeCues)] };
}
