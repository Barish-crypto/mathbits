import { routeObjective, loadRegistry, auditSkillsFilesystem } from "../src/index.ts";

const reg = loadRegistry();
const fsAudit = auditSkillsFilesystem(reg);
const r = routeObjective({
  objective:
    "Improve entire MathBits educational algorithm video platform: free-produce reliability, Merge Sort/Bubble/Binary board quality, Epidemic music, dashboard UX honesty, skills orchestration, QA gates",
  domain: "algorithm",
  desired_output: ["video", "platform", "interactive"],
  constraints: { freeToolsOnly: true },
});
console.log(
  JSON.stringify(
    {
      registrySkills: reg.skills.length,
      fsAuditOk: fsAudit.ok,
      missing: fsAudit.missingSkillMd,
      selected_skills: r.selected_skills,
      execution_order: r.execution_order,
      waves: r.waves,
      rationale: r.rationale,
      needs_clarification: r.needs_clarification,
    },
    null,
    2
  )
);
