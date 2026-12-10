/**
 * M4.5 Phase K — Canonical 15-Skill & Agent Role Integration Bridge.
 *
 * Audits actual SKILL.md presence on disk under `C:/Project/.cursor/skills/`
 * and maps M4.5 AI Director roles to the 15 canonical skills WITHOUT duplicating
 * skill definitions and WITHOUT fabricating autonomous Cursor Task invocations.
 */
import fs from "node:fs";
import path from "node:path";
import type { DomainId } from "../domains/types.js";
import type { M45ExecutionMode, M45SkillRoleAssignment } from "./types.js";

const DEFAULT_SKILLS_DIR = path.resolve(process.cwd(), "..", "..", ".cursor", "skills");

export const CANONICAL_15_SKILL_IDS = [
  "supreme-ai-orchestrator",
  "algorithm-video-creator",
  "algorithm-researcher",
  "algorithm-animator",
  "mathematics-visualizer",
  "physics-simulator",
  "ai-visualization-engineer",
  "3d-motion-designer",
  "educational-scriptwriter",
  "storyboard-architect",
  "video-rendering-engineer",
  "audio-narration-engineer",
  "scientific-accuracy-fact-checker",
  "interactive-learning-experience-designer",
  "educational-platform-architect",
] as const;

export const CANONICAL_16_SKILL_IDS = [
  ...CANONICAL_15_SKILL_IDS,
  "universal-debugger",
] as const;

export function auditCanonical16SkillsOnDisk(skillsDir: string = DEFAULT_SKILLS_DIR): {
  skillsDir: string;
  totalCanonical: number;
  presentCount: number;
  missing: string[];
} {
  const missing: string[] = [];
  for (const id of CANONICAL_16_SKILL_IDS) {
    const p = path.join(skillsDir, id, "SKILL.md");
    if (!fs.existsSync(p)) missing.push(id);
  }
  return {
    skillsDir,
    totalCanonical: CANONICAL_16_SKILL_IDS.length,
    presentCount: CANONICAL_16_SKILL_IDS.length - missing.length,
    missing,
  };
}

export function getUniversalDebuggerAssignment(
  executionMode: M45ExecutionMode = "deterministic_rule_engine",
  skillsDir: string = DEFAULT_SKILLS_DIR
): M45SkillRoleAssignment {
  return {
    role: "Universal Debugger",
    skillId: "universal-debugger",
    skillPresentOnDisk: fs.existsSync(path.join(skillsDir, "universal-debugger", "SKILL.md")),
    executionMode,
    responsibility: "Evidence-based root-cause diagnosis, minimal safe repair, regression testing, and DEBUG REPORT generation across M1–M7.11.",
  };
}

export const CANONICAL_17_SKILL_IDS = [
  ...CANONICAL_16_SKILL_IDS,
  "universal-qa-engineer",
] as const;

export function auditCanonical17SkillsOnDisk(skillsDir: string = DEFAULT_SKILLS_DIR): {
  skillsDir: string;
  totalCanonical: number;
  presentCount: number;
  missing: string[];
} {
  const missing: string[] = [];
  for (const id of CANONICAL_17_SKILL_IDS) {
    const p = path.join(skillsDir, id, "SKILL.md");
    if (!fs.existsSync(p)) missing.push(id);
  }
  return {
    skillsDir,
    totalCanonical: CANONICAL_17_SKILL_IDS.length,
    presentCount: CANONICAL_17_SKILL_IDS.length - missing.length,
    missing,
  };
}

export function getUniversalQaAssignment(
  executionMode: M45ExecutionMode = "deterministic_rule_engine",
  skillsDir: string = DEFAULT_SKILLS_DIR
): M45SkillRoleAssignment {
  return {
    role: "Universal QA Engineer",
    skillId: "universal-qa-engineer",
    skillPresentOnDisk: fs.existsSync(path.join(skillsDir, "universal-qa-engineer", "SKILL.md")),
    executionMode,
    responsibility: "Independent verification of M1–M7.11, generated media, scientific accuracy, security, and UNIVERSAL QA REPORT generation.",
  };
}

export function auditCanonicalSkillsOnDisk(skillsDir: string = DEFAULT_SKILLS_DIR): {
  skillsDir: string;
  totalCanonical: number;
  presentCount: number;
  missing: string[];
} {
  const missing: string[] = [];
  for (const id of CANONICAL_15_SKILL_IDS) {
    const p = path.join(skillsDir, id, "SKILL.md");
    if (!fs.existsSync(p)) missing.push(id);
  }
  return {
    skillsDir,
    totalCanonical: CANONICAL_15_SKILL_IDS.length,
    presentCount: CANONICAL_15_SKILL_IDS.length - missing.length,
    missing,
  };
}

export function buildDirectorSkillAssignments(
  domainId: DomainId,
  uses3D: boolean,
  executionMode: M45ExecutionMode = "deterministic_rule_engine",
  skillsDir: string = DEFAULT_SKILLS_DIR
): M45SkillRoleAssignment[] {
  const has = (id: string) => fs.existsSync(path.join(skillsDir, id, "SKILL.md"));

  const vizSkill =
    domainId === "mathematics"
      ? "mathematics-visualizer"
      : domainId === "physics" || domainId === "astronomy"
        ? "physics-simulator"
        : domainId === "computer_science"
          ? "ai-visualization-engineer"
          : "algorithm-animator";

  const assignments: M45SkillRoleAssignment[] = [
    {
      role: "AI Director",
      skillId: "supreme-ai-orchestrator",
      skillPresentOnDisk: has("supreme-ai-orchestrator"),
      executionMode,
      responsibility: "Overall creative, educational, multi-variant and refinement coordination.",
    },
    {
      role: "Researcher",
      skillId: "algorithm-researcher",
      skillPresentOnDisk: has("algorithm-researcher"),
      executionMode,
      responsibility: "Evidence collection, domain resolution & M3 knowledge retrieval.",
    },
    {
      role: "Fact Checker",
      skillId: "scientific-accuracy-fact-checker",
      skillPresentOnDisk: has("scientific-accuracy-fact-checker"),
      executionMode,
      responsibility: "Hard-blocker scientific consistency & claim grounding verification.",
    },
    {
      role: "Scriptwriter",
      skillId: "educational-scriptwriter",
      skillPresentOnDisk: has("educational-scriptwriter"),
      executionMode,
      responsibility: "Pedagogical narrative structures, pacing, and non-repetitive narration.",
    },
    {
      role: "Storyboard Architect",
      skillId: "storyboard-architect",
      skillPresentOnDisk: has("storyboard-architect"),
      executionMode,
      responsibility: "Shot selection, scene continuity, transitions, and authoritative timeline.",
    },
    {
      role: "Visualization Engineer",
      skillId: vizSkill,
      skillPresentOnDisk: has(vizSkill),
      executionMode,
      responsibility: `Domain-accurate ${domainId} visual representation & scientific motion bindings.`,
    },
    ...(uses3D
      ? [
          {
            role: "3D Motion Designer",
            skillId: "3d-motion-designer",
            skillPresentOnDisk: has("3d-motion-designer"),
            executionMode,
            responsibility: "3D spatial depth, camera orbits, and Z-buffered scientific models.",
          },
        ]
      : []),
    {
      role: "Audio Engineer",
      skillId: "audio-narration-engineer",
      skillPresentOnDisk: has("audio-narration-engineer"),
      executionMode,
      responsibility: "Free local Vietnamese TTS synthesis, AAC 48kHz normalization & subtitle sync.",
    },
    {
      role: "Rendering Engineer",
      skillId: "video-rendering-engineer",
      skillPresentOnDisk: has("video-rendering-engineer"),
      executionMode,
      responsibility: "M4.4 deterministic frame rendering & FFmpeg libx264 1080x1920@30fps encoding.",
    },
    {
      role: "QA",
      skillId: "algorithm-video-creator",
      skillPresentOnDisk: has("algorithm-video-creator"),
      executionMode,
      responsibility: "Independent 6-dimension evaluation, FFprobe/FFmpeg QC & regression verification.",
    },
  ];

  return assignments;
}
