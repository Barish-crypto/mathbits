import { auditSkillsFilesystem, loadRegistry } from "./registry.js";

const reg = loadRegistry();
const audit = auditSkillsFilesystem(reg);
console.log(JSON.stringify({ registryVersion: reg.version, skillCount: reg.skills.length, audit }, null, 2));
process.exit(audit.ok ? 0 : 1);
