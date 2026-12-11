/**
 * Self-improvement loop — capture QA/production lessons and apply prompt patches.
 * Local JSON only; $0; never mutates paid config.
 */
import fs from "node:fs";
import path from "node:path";

export interface ImprovementLesson {
  id: string;
  at: string;
  jobId?: string;
  agent: string;
  category: "duration" | "subtitle" | "visual" | "audio" | "content" | "script" | "other";
  symptom: string;
  fixHint: string;
  applied: boolean;
}

export interface SelfImproveReport {
  lessonsLoaded: number;
  lessonsAdded: number;
  promptPatches: string[];
  storePath: string;
}

const DEFAULT_STORE = path.resolve("C:/Project/video/server/data/agent_lessons.json");

export function loadLessons(storePath = DEFAULT_STORE): ImprovementLesson[] {
  try {
    if (!fs.existsSync(storePath)) return [];
    const raw = JSON.parse(fs.readFileSync(storePath, "utf8")) as ImprovementLesson[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveLessons(lessons: ImprovementLesson[], storePath = DEFAULT_STORE): void {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  fs.writeFileSync(storePath, JSON.stringify(lessons.slice(-200), null, 2), "utf8");
}

/** Infer lessons from QA fail details / gate reasons. */
export function lessonsFromQaFailures(opts: {
  jobId?: string;
  fails: Array<{ checkType?: string; details?: string; agent?: string }>;
}): ImprovementLesson[] {
  const out: ImprovementLesson[] = [];
  const at = new Date().toISOString();
  for (const f of opts.fails) {
    const details = String(f.details || f.checkType || "").toLowerCase();
    let category: ImprovementLesson["category"] = "other";
    let agent = f.agent || "QAInspectorAgent";
    let fixHint = "Review pipeline gates and agent inputs";
    if (/compound|tách từ|từ ghép|split.*word/.test(details)) {
      category = "subtitle";
      agent = "VideoGeneratorAgent";
      fixHint = "Never split Vietnamese compound words (e.g. 'phát hiện', 'hấp dẫn') across subtitle cues; move the whole compound into one cue";
    } else if (/duration|undershoot|word.?budget|short/.test(details)) {
      category = "duration";
      agent = "ScriptwriterAgent";
      fixHint = "Increase spoken word budget (~2.45 wps, durationIntegrity.SPOKEN_WORDS_PER_SEC; min 40 words) and keep durationTargetSec end-to-end";
    } else if (/subtitle|past.?media|cue/.test(details)) {
      category = "subtitle";
      agent = "VideoGeneratorAgent";
      fixHint = "Rebuild voice-synced SRT; clamp cue end ≤ media duration";
    } else if (/visual|black|svg|placeholder|stock/.test(details)) {
      category = "visual";
      agent = "VisualGeneratorAgent";
      fixHint = "Prefer liveAssets/Pixabay; enrich English stock queries";
    } else if (/audio|tts|voice|duck/.test(details)) {
      category = "audio";
      agent = "VideoGeneratorAgent";
      fixHint = "Re-TTS with expanded script; verify probe duration";
    } else if (/content|hook|script|claim/.test(details)) {
      category = "content";
      agent = "ScriptwriterAgent";
      fixHint = "Tighten hook/body via Content Intelligence + Research claims";
    }
    out.push({
      id: `lesson-${Date.now()}-${out.length}`,
      at,
      jobId: opts.jobId,
      agent,
      category,
      symptom: String(f.details || f.checkType || "unknown"),
      fixHint,
      applied: false,
    });
  }
  return out;
}

/** Build short prompt patches from recent lessons for creative agents. */
export function promptPatchesFromLessons(
  lessons: ImprovementLesson[],
  agentClassName: string
): string[] {
  return lessons
    .filter((l) => l.agent === agentClassName || l.category === "duration")
    .slice(-5)
    .map((l) => `[lesson:${l.category}] ${l.fixHint}`);
}

export function recordAndPatch(opts: {
  jobId?: string;
  fails: Array<{ checkType?: string; details?: string; agent?: string }>;
  storePath?: string;
}): SelfImproveReport {
  const storePath = opts.storePath || DEFAULT_STORE;
  const existing = loadLessons(storePath);
  const added = lessonsFromQaFailures({ jobId: opts.jobId, fails: opts.fails });
  const merged = [...existing, ...added];
  for (const a of added) a.applied = true;
  saveLessons(merged, storePath);
  const patches = [
    ...promptPatchesFromLessons(merged, "ScriptwriterAgent"),
    ...promptPatchesFromLessons(merged, "StoryboardAgent"),
    ...promptPatchesFromLessons(merged, "VideoGeneratorAgent"),
  ];
  return {
    lessonsLoaded: existing.length,
    lessonsAdded: added.length,
    promptPatches: [...new Set(patches)].slice(0, 12),
    storePath,
  };
}
