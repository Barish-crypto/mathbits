/**
 * Local curated prompt library — offline fallback + cache of discovered items.
 * Stored under server/data/prompt_library.json (runtime; may be gitignored via data patterns).
 */
import fs from "node:fs";
import path from "node:path";
import type { PromptRole, PromptSummary, RankedPrompt } from "./types.js";
import { sanitizeExternalPrompt } from "./promptSecurity.js";

export interface LocalPromptEntry extends PromptSummary {
  role: PromptRole;
  content: string;
  curatedAt: string;
  relevanceScore?: number;
}

const SEED: LocalPromptEntry[] = [
  {
    id: "local-script-vn-1",
    title: "VN faceless script skeleton",
    description: "Hook → 1 tip → micro example → CTA (spoken only)",
    content:
      "Viết voiceover TikTok faceless 55–90 từ: (1) hook gọi đúng nỗi đau cụ thể, (2) một mẹo làm được ngay, (3) ví dụ 1 câu, (4) CTA save/follow. Không emoji, không bịa thống kê.",
    role: "script",
    source: "local",
    tags: ["vietnamese", "script", "short-form"],
    category: "local",
    curatedAt: "2026-12-06T00:00:00.000Z",
  },
  {
    id: "local-hook-1",
    title: "Concrete-pain hook",
    description: "≤18 words naming a felt problem + micro promise",
    content:
      "Open with a concrete problem the viewer feels today, then one micro-promise. No fake %, no 'you won't believe'. Spoken, punchy, ≤18 words.",
    role: "hook",
    source: "local",
    tags: ["hook", "retention"],
    category: "local",
    curatedAt: "2026-12-06T00:00:00.000Z",
  },
  {
    id: "local-visual-1",
    title: "Bright vertical still",
    description: "Single subject, daylight, no text overlay",
    content:
      "Bright vertical TikTok still, vivid daylight, high contrast, single clear subject centered, photoreal, no text overlay, no black frame, 1080x1920.",
    role: "visual",
    source: "local",
    tags: ["visual", "storyboard"],
    category: "local",
    curatedAt: "2026-12-06T00:00:00.000Z",
  },
  {
    id: "local-storyboard-1",
    title: "4-beat storyboard",
    description: "hook / context / tip / CTA visual beats",
    content:
      "Split into 4 vertical scenes: hook close-up, context wide, tip medium with clear object, CTA medium. Each visualPrompt = subject + setting + light. No on-image text.",
    role: "storyboard",
    source: "local",
    tags: ["storyboard"],
    category: "local",
    curatedAt: "2026-12-06T00:00:00.000Z",
  },
  {
    id: "local-research-1",
    title: "Claim-safe research",
    description: "Facts without invented citations",
    content:
      "List 3 speakable facts for the topic. Mark opinion vs fact. Never invent statistics, citations, or trend percentages.",
    role: "research",
    source: "local",
    tags: ["research", "accuracy"],
    category: "local",
    curatedAt: "2026-12-06T00:00:00.000Z",
  },
  // --- M15.3 Analysis Intelligence prompts (versioned; do not silently rewrite) ---
  {
    id: "analysis-prompts-v1-overview",
    title: "Analysis overview (v1)",
    description: "Honest multi-score analysis — no fake views/trends",
    content:
      "Analyze the video job artifacts. Report separate TECHNICAL, EDITORIAL, FACT, HEURISTIC retention, and REAL PERFORMANCE scores. Never invent view counts, trend %, or citations. Label missing performance as NOT_CONNECTED. Recommendations must be RECOMMEND-only with evidence.",
    role: "research",
    source: "local",
    tags: ["analysis", "m15.3", "analysis-prompts-v1"],
    category: "analysis",
    curatedAt: "2026-12-06T04:00:00.000Z",
  },
  {
    id: "analysis-prompts-v1-hook-ab",
    title: "Hook A/B controlled vars (v1)",
    description: "Experiment scaffold — no fake significance",
    content:
      "Propose two hook variants with controlled variables only (length, pain specificity). Do not claim statistical significance without real metrics.",
    role: "hook",
    source: "local",
    tags: ["analysis", "experiment", "hook", "analysis-prompts-v1"],
    category: "analysis",
    curatedAt: "2026-12-06T04:00:00.000Z",
  },
];

function libraryPath(): string {
  const candidates = [
    path.resolve(process.cwd(), "data", "prompt_library.json"),
    path.resolve(process.cwd(), "server", "data", "prompt_library.json"),
    path.resolve("C:/Project/video/server/data/prompt_library.json"),
  ];
  for (const p of candidates) {
    const dir = path.dirname(p);
    if (fs.existsSync(dir)) return p;
  }
  return candidates[0];
}

export function loadLocalLibrary(): LocalPromptEntry[] {
  const file = libraryPath();
  try {
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, "utf8")) as LocalPromptEntry[];
      if (Array.isArray(raw) && raw.length) return raw;
    }
  } catch {
    /* fall through to seed */
  }
  return [...SEED];
}

export function saveLocalLibrary(entries: LocalPromptEntry[]): void {
  const file = libraryPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(entries, null, 2), "utf8");
}

export function upsertLocalPrompt(entry: Omit<LocalPromptEntry, "curatedAt"> & { curatedAt?: string }): LocalPromptEntry {
  const lib = loadLocalLibrary();
  const sanitized = sanitizeExternalPrompt(entry.content, 2000);
  const full: LocalPromptEntry = {
    ...entry,
    content: sanitized.text,
    curatedAt: entry.curatedAt || new Date().toISOString(),
  };
  const idx = lib.findIndex((e) => e.id === full.id);
  if (idx >= 0) lib[idx] = full;
  else lib.push(full);
  saveLocalLibrary(lib);
  return full;
}

export function searchLocalLibrary(query: string, role?: PromptRole): RankedPrompt[] {
  const q = query.toLowerCase();
  const tokens = q.split(/\s+/).filter((t) => t.length > 1);
  return loadLocalLibrary()
    .filter((e) => !role || role === "general" || e.role === role || e.role === "general")
    .map((e) => {
      const hay = `${e.title} ${e.description || ""} ${e.content} ${(e.tags || []).join(" ")}`.toLowerCase();
      let score = 40;
      for (const t of tokens) if (hay.includes(t)) score += 12;
      if (role && e.role === role) score += 15;
      const san = sanitizeExternalPrompt(e.content, 400);
      return {
        id: e.id,
        title: e.title,
        description: e.description,
        contentPreview: e.content.slice(0, 160),
        type: "TEXT",
        tags: e.tags,
        category: e.category,
        source: "local" as const,
        role: e.role,
        relevanceScore: Math.min(100, score),
        shortFormFit: e.role === "visual" || e.role === "hook" || e.role === "script" ? 90 : 75,
        safetyScore: san.safetyScore,
        rationale: `Local curated · role=${e.role}`,
        sanitizedHint: san.text,
      } satisfies RankedPrompt;
    })
    .sort((a, b) => b.relevanceScore - a.relevanceScore);
}
