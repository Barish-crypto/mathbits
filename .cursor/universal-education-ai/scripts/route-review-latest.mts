import { routeObjective, loadRegistry } from "../src/index.ts";
loadRegistry();
const r = routeObjective({
  objective:
    "Review latest MathBits Merge Sort free-produce final.mp4 and improve algorithm board quality: pacing, freeze warns, DOI markers readability, compact code sync",
  domain: "algorithm",
  desired_output: ["video"],
  constraints: { freeToolsOnly: true },
});
console.log(JSON.stringify({ selected: r.selected_skills, order: r.execution_order, rationale: r.rationale }, null, 2));
