import { routeObjective, validateRegistry } from "../src/index.ts";

const v = validateRegistry();
console.log(
  JSON.stringify(
    {
      registry_ok: (v as { ok?: boolean }).ok ?? (v as { valid?: boolean }).valid,
      errors: (v as { errors?: unknown[] }).errors?.slice?.(0, 5) ?? v,
    },
    null,
    2
  )
);

const r = routeObjective({
  objective:
    "Improve MathBits TikTok algorithm educational video project: Merge Sort quality, Epidemic music, compact code viz, free-produce reliability, platform UX",
  domain: "algorithm",
  desired_output: ["video", "platform"],
  constraints: { freeToolsOnly: true },
});

console.log(
  JSON.stringify(
    {
      selected_skills: r.selected_skills,
      execution_order: r.execution_order,
      execution_mode: r.execution_mode,
      waves: r.waves,
      rationale: r.rationale,
      needs_clarification: r.needs_clarification,
    },
    null,
    2
  )
);
