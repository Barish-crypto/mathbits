import { writeFileSync } from "node:fs";
import { buildCoferVerticalDesignPlan, validateDesignPlan } from "./visual_scenes_vertical.ts";

const plan = buildCoferVerticalDesignPlan();
const errors = validateDesignPlan(plan);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
writeFileSync(new URL("../evidence/design_plan_vertical.json", import.meta.url), JSON.stringify(plan, null, 2) + "\n");
console.log("spec ok:", plan.canvas.w, "x", plan.canvas.h, plan.scenes.map((s) => s.id).join(", "));
