import { routeObjective, loadRegistry } from "../src/index.ts";

loadRegistry();
const r = routeObjective({
  objective:
    "Improve MathBits algorithm educational video quality: clearer change markers on Merge Sort / Bubble / Binary boards when state changes between steps",
  domain: "algorithm",
  desired_output: ["video"],
  constraints: { freeToolsOnly: true },
});
console.log(
  JSON.stringify(
    {
      selected_skills: r.selected_skills,
      execution_order: r.execution_order,
      rationale: r.rationale,
    },
    null,
    2
  )
);
