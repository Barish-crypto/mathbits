import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  FsAuditResult,
  RegistryValidationError,
  RegistryValidationResult,
  SkillRecord,
  SkillsRegistryFile,
} from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PACKAGE_ROOT = path.resolve(HERE, "..");
export const REGISTRY_PATH = path.join(PACKAGE_ROOT, "data", "skills.registry.json");
export const SKILLS_ROOT = path.resolve(PACKAGE_ROOT, "..", "skills");

const REQUIRED_SKILL_FIELDS = [
  "skill_id",
  "name",
  "skill_file",
  "description",
  "responsibilities",
  "activation_conditions",
  "dependencies",
  "input_schema",
  "output_schema",
  "quality_requirements",
  "folder",
] as const;

export function getSkillById(reg: SkillsRegistryFile, skillId: string): SkillRecord | undefined {
  return reg.skills.find((s) => s.skill_id === skillId || s.name === skillId);
}

export function listCanonicalNames(reg: SkillsRegistryFile): string[] {
  return reg.skills.map((s) => s.name);
}

export function findRegistryDuplicates(reg: SkillsRegistryFile): string[] {
  const issues: string[] = [];
  const ids = new Map<string, number>();
  const names = new Map<string, number>();
  for (const s of reg.skills) {
    ids.set(s.skill_id, (ids.get(s.skill_id) || 0) + 1);
    names.set(s.name, (names.get(s.name) || 0) + 1);
  }
  for (const [k, n] of ids) if (n > 1) issues.push(`duplicate skill_id:${k}`);
  for (const [k, n] of names) if (n > 1) issues.push(`duplicate name:${k}`);
  return issues;
}

/** Detect cycles among dependency edges that reference known skill ids. */
export function detectCircularDependencies(reg: SkillsRegistryFile): string[] {
  const cycles: string[] = [];
  const ids = new Set(reg.skills.map((s) => s.skill_id));

  for (const start of reg.skills) {
    const stack: string[] = [];
    const visiting = new Set<string>();

    const dfs = (id: string): boolean => {
      if (visiting.has(id)) {
        const loop = [...stack, id].join("→");
        cycles.push(loop);
        return true;
      }
      if (!ids.has(id)) return false;
      visiting.add(id);
      stack.push(id);
      const sk = getSkillById(reg, id);
      for (const dep of sk?.dependencies || []) {
        if (dfs(dep)) return true;
      }
      stack.pop();
      visiting.delete(id);
      return false;
    };

    dfs(start.skill_id);
  }

  return [...new Set(cycles)];
}

/**
 * Full registry validation with structured errors.
 * Does not throw for recoverable validation — returns { ok, errors }.
 */
export function validateRegistry(
  data: unknown,
  opts: { skillsRoot?: string; checkFiles?: boolean } = {}
): RegistryValidationResult {
  const errors: RegistryValidationError[] = [];
  const warnings: RegistryValidationError[] = [];
  const skillsRoot = opts.skillsRoot ?? SKILLS_ROOT;
  const checkFiles = opts.checkFiles !== false;

  if (!data || typeof data !== "object") {
    return {
      ok: false,
      errors: [{ code: "EMPTY_REGISTRY", message: "registry is not an object" }],
      warnings,
    };
  }

  const reg = data as SkillsRegistryFile;
  if (!Array.isArray(reg.skills) || reg.skills.length === 0) {
    errors.push({ code: "EMPTY_REGISTRY", message: "skills[] empty or missing" });
    return { ok: false, errors, warnings };
  }

  const idSet = new Set<string>();
  const nameSet = new Set<string>();

  for (const s of reg.skills) {
    if (!s || typeof s !== "object") {
      errors.push({ code: "INVALID_SCHEMA", message: "skill entry is not an object" });
      continue;
    }
    for (const field of REQUIRED_SKILL_FIELDS) {
      if ((s as SkillRecord)[field] === undefined || (s as SkillRecord)[field] === null) {
        errors.push({
          code: "MISSING_FIELD",
          skill_id: s.skill_id,
          message: `missing field ${field}`,
          path: field,
        });
      }
    }
    if (s.skill_id) {
      if (idSet.has(s.skill_id)) {
        errors.push({ code: "DUPLICATE_ID", skill_id: s.skill_id, message: `duplicate skill_id ${s.skill_id}` });
      }
      idSet.add(s.skill_id);
    }
    if (s.name) {
      if (nameSet.has(s.name)) {
        errors.push({ code: "DUPLICATE_NAME", skill_id: s.skill_id, message: `duplicate name ${s.name}` });
      }
      nameSet.add(s.name);
    }
    if (s.input_schema && typeof s.input_schema !== "object") {
      errors.push({ code: "INVALID_SCHEMA", skill_id: s.skill_id, message: "input_schema must be object" });
    }
    if (s.output_schema && typeof s.output_schema !== "object") {
      errors.push({ code: "INVALID_SCHEMA", skill_id: s.skill_id, message: "output_schema must be object" });
    }
  }

  for (const s of reg.skills) {
    for (const dep of s.dependencies || []) {
      if (!idSet.has(dep)) {
        errors.push({
          code: "INVALID_DEPENDENCY",
          skill_id: s.skill_id,
          message: `dependency ${dep} not in registry`,
          path: "dependencies",
        });
      }
    }
  }

  for (const loop of detectCircularDependencies(reg)) {
    errors.push({ code: "CIRCULAR_DEPENDENCY", message: `cycle detected: ${loop}` });
  }

  if (checkFiles) {
    for (const s of reg.skills) {
      const rel = s.skill_file || path.join(s.folder, "SKILL.md");
      const abs = path.isAbsolute(rel) ? rel : path.join(skillsRoot, s.folder, "SKILL.md");
      // skill_file may be "algorithm-video-creator/SKILL.md" relative to skills root
      const candidates = [
        abs,
        path.join(skillsRoot, rel),
        path.join(skillsRoot, s.folder, "SKILL.md"),
      ];
      const found = candidates.some((p) => fs.existsSync(p));
      if (!found) {
        errors.push({
          code: "MISSING_SKILL_FILE",
          skill_id: s.skill_id,
          message: `SKILL.md not found for ${s.name}`,
          path: s.skill_file || s.folder,
        });
      }
    }

    for (const h of reg.helper_skills || []) {
      const p = path.join(skillsRoot, h.folder, "SKILL.md");
      if (!fs.existsSync(p)) {
        warnings.push({
          code: "MISSING_SKILL_FILE",
          skill_id: h.skill_id,
          message: `optional helper missing: ${h.name}`,
          path: h.folder,
        });
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    registry: errors.length === 0 ? reg : reg,
  };
}

export function loadRegistry(registryPath = REGISTRY_PATH): SkillsRegistryFile {
  const raw = fs.readFileSync(registryPath, "utf8");
  const data = JSON.parse(raw) as SkillsRegistryFile;
  const result = validateRegistry(data, { checkFiles: true });
  if (!result.ok) {
    const msg = result.errors.map((e) => `${e.code}:${e.message}`).join("; ");
    throw new Error(`Invalid skills registry: ${msg}`);
  }
  return data;
}

/** Load without throwing — for tests injecting bad registries. */
export function loadRegistrySafe(
  registryPath = REGISTRY_PATH,
  opts?: { checkFiles?: boolean; skillsRoot?: string }
): RegistryValidationResult {
  try {
    const raw = fs.readFileSync(registryPath, "utf8");
    const data = JSON.parse(raw) as unknown;
    return validateRegistry(data, opts);
  } catch (e) {
    return {
      ok: false,
      errors: [{ code: "EMPTY_REGISTRY", message: e instanceof Error ? e.message : String(e) }],
      warnings: [],
    };
  }
}

export function auditSkillsFilesystem(
  reg: SkillsRegistryFile = loadRegistry(),
  skillsRoot = SKILLS_ROOT
): FsAuditResult {
  const expected = reg.skills.map((s) => s.folder || s.name);
  const present: string[] = [];
  const missingFolders: string[] = [];
  const missingSkillMd: string[] = [];

  if (!fs.existsSync(skillsRoot)) {
    return {
      expected,
      present: [],
      missingFolders: expected.slice(),
      missingSkillMd: expected.slice(),
      duplicates: findRegistryDuplicates(reg),
      extras: [],
      ok: false,
    };
  }

  const onDisk = fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_"))
    .map((d) => d.name);

  for (const folder of expected) {
    const dir = path.join(skillsRoot, folder);
    if (!fs.existsSync(dir)) {
      missingFolders.push(folder);
      continue;
    }
    present.push(folder);
    if (!fs.existsSync(path.join(dir, "SKILL.md"))) missingSkillMd.push(folder);
  }

  const expectedSet = new Set(expected);
  const helperNames = new Set((reg.helper_skills || []).map((h) => h.folder || h.name));
  const extras = onDisk.filter((n) => !expectedSet.has(n) && !helperNames.has(n));

  const duplicates = findRegistryDuplicates(reg);
  const ok =
    missingFolders.length === 0 &&
    missingSkillMd.length === 0 &&
    duplicates.length === 0 &&
    expected.length === 17;

  return { expected, present, missingFolders, missingSkillMd, duplicates, extras, ok };
}

export function assertCallableSkill(
  reg: SkillsRegistryFile,
  skillId: string,
  skillsRoot = SKILLS_ROOT
): { callable: boolean; reason?: string; skill?: SkillRecord } {
  const skill = getSkillById(reg, skillId);
  if (!skill) return { callable: false, reason: `unknown skill_id:${skillId}` };
  const dir = path.join(skillsRoot, skill.folder);
  if (!fs.existsSync(dir)) return { callable: false, reason: `missing folder:${skill.folder}`, skill };
  if (!fs.existsSync(path.join(dir, "SKILL.md"))) {
    return { callable: false, reason: `missing SKILL.md:${skill.folder}`, skill };
  }
  return { callable: true, skill };
}
