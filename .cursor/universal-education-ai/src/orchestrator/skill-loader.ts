import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SkillRecord, SkillsRegistryFile } from "../types.js";
import { getSkillById, SKILLS_ROOT } from "../registry.js";
import type { AgentTaskBrief, LoadedSkill, OrchestratorArtifact } from "./types.js";

export class SkillLoadError extends Error {
  constructor(
    message: string,
    public code: "UNKNOWN_ID" | "MISSING_FILE" | "UNREADABLE" | "EMPTY"
  ) {
    super(message);
    this.name = "SkillLoadError";
  }
}

function versionHint(content: string, mtimeMs?: number): string {
  const hash = crypto.createHash("sha256").update(content).digest("hex").slice(0, 12);
  return mtimeMs != null ? `${hash}@${Math.floor(mtimeMs)}` : hash;
}

/** Resolve absolute path to SKILL.md from registry record. */
export function resolveSkillMdPath(skill: SkillRecord, skillsRoot = SKILLS_ROOT): string {
  if (path.isAbsolute(skill.skill_file)) return skill.skill_file;
  const fromRoot = path.join(skillsRoot, skill.skill_file);
  if (fs.existsSync(fromRoot)) return fromRoot;
  return path.join(skillsRoot, skill.folder, "SKILL.md");
}

export function resolveReferenceMdPath(skill: SkillRecord, skillsRoot = SKILLS_ROOT): string {
  return path.join(skillsRoot, skill.folder, "reference.md");
}

/**
 * Live Skill Loading: read actual SKILL.md (+ optional reference.md).
 * Mentions of skill names are NOT equivalent to loading.
 */
export function loadSkillById(
  reg: SkillsRegistryFile,
  skillId: string,
  skillsRoot = SKILLS_ROOT
): LoadedSkill {
  const skill = getSkillById(reg, skillId);
  if (!skill) {
    return {
      skill_id: skillId,
      name: skillId,
      folder: "",
      skill_md_path: "",
      skill_md_content: "",
      content_bytes: 0,
      loaded_at: new Date().toISOString(),
      version_hint: "",
      ok: false,
      error: `Unknown skill id/name: ${skillId}`,
    };
  }

  const skill_md_path = resolveSkillMdPath(skill, skillsRoot);
  if (!fs.existsSync(skill_md_path)) {
    return {
      skill_id: skill.skill_id,
      name: skill.name,
      folder: skill.folder,
      skill_md_path,
      skill_md_content: "",
      content_bytes: 0,
      loaded_at: new Date().toISOString(),
      version_hint: "",
      ok: false,
      error: `Missing SKILL.md at ${skill_md_path}`,
    };
  }

  let skill_md_content: string;
  let stat: fs.Stats;
  try {
    skill_md_content = fs.readFileSync(skill_md_path, "utf8");
    stat = fs.statSync(skill_md_path);
  } catch (e) {
    return {
      skill_id: skill.skill_id,
      name: skill.name,
      folder: skill.folder,
      skill_md_path,
      skill_md_content: "",
      content_bytes: 0,
      loaded_at: new Date().toISOString(),
      version_hint: "",
      ok: false,
      error: `Unreadable SKILL.md: ${(e as Error).message}`,
    };
  }

  if (!skill_md_content.trim()) {
    return {
      skill_id: skill.skill_id,
      name: skill.name,
      folder: skill.folder,
      skill_md_path,
      skill_md_content: "",
      content_bytes: 0,
      loaded_at: new Date().toISOString(),
      version_hint: "",
      ok: false,
      error: "Empty SKILL.md",
    };
  }

  const reference_md_path = resolveReferenceMdPath(skill, skillsRoot);
  let reference_md_content: string | undefined;
  if (fs.existsSync(reference_md_path)) {
    try {
      reference_md_content = fs.readFileSync(reference_md_path, "utf8");
    } catch {
      reference_md_content = undefined;
    }
  }

  return {
    skill_id: skill.skill_id,
    name: skill.name,
    folder: skill.folder,
    skill_md_path,
    skill_md_content,
    reference_md_path: reference_md_content != null ? reference_md_path : undefined,
    reference_md_content,
    content_bytes: Buffer.byteLength(skill_md_content, "utf8"),
    loaded_at: new Date().toISOString(),
    version_hint: versionHint(skill_md_content, stat.mtimeMs),
    ok: true,
  };
}

export function loadSkills(
  reg: SkillsRegistryFile,
  skillIds: string[],
  skillsRoot = SKILLS_ROOT
): LoadedSkill[] {
  return skillIds.map((id) => loadSkillById(reg, id, skillsRoot));
}

export function assertSkillLoaded(loaded: LoadedSkill): void {
  if (!loaded.ok) {
    throw new SkillLoadError(
      loaded.error || "Skill load failed",
      loaded.error?.includes("Unknown")
        ? "UNKNOWN_ID"
        : loaded.error?.includes("Missing")
          ? "MISSING_FILE"
          : loaded.error?.includes("Empty")
            ? "EMPTY"
            : "UNREADABLE"
    );
  }
}

/** Build the brief every agent must receive (instructions + artifacts + criteria). */
export function buildAgentTaskBrief(opts: {
  objective: string;
  loaded: LoadedSkill;
  skill: SkillRecord;
  inputArtifacts: OrchestratorArtifact[];
  acceptanceCriteria: string[];
  restrictions?: string[];
}): AgentTaskBrief {
  assertSkillLoaded(opts.loaded);
  return {
    objective: opts.objective,
    skill_instructions: opts.loaded.skill_md_content,
    reference_instructions: opts.loaded.reference_md_content,
    input_artifacts: opts.inputArtifacts,
    output_schema: opts.skill.output_schema as unknown as Record<string, unknown>,
    quality_requirements: opts.skill.quality_requirements.slice(),
    restrictions: opts.restrictions ?? [
      "Do not invent research, citations, or media assets",
      "Do not claim success without verifying outputs",
      "Preserve provenance of input artifacts",
      "Do not change disable-model-invocation without approval",
    ],
    completion_criteria: opts.acceptanceCriteria.slice(),
    expected_response_format: [
      "Return JSON-compatible SkillResult fields:",
      "status, output, evidence[], validation_status, errors[], artifact_references[], unresolved_issues[]",
      "Include measurable evidence for acceptance criteria.",
    ].join("\n"),
  };
}
