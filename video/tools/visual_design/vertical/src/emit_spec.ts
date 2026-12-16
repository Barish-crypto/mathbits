import { writeFileSync } from "node:fs";
import { buildCoferVerticalDesignPlan, validateDesignPlan } from "./visual_scenes_vertical.ts";
import { buildSampleProductionPlan, validateProductionPlan } from "./production_plan.ts";
import { buildSampleTimingManifest, validateTimingManifest } from "./timing_manifest.ts";

const plan = buildCoferVerticalDesignPlan();
const prod = buildSampleProductionPlan();
const manifest = buildSampleTimingManifest();
const errors = [
  ...validateDesignPlan(plan).map((e) => `design: ${e}`),
  ...validateProductionPlan(prod).map((e) => `production: ${e}`),
  ...validateTimingManifest(manifest).map((e) => `manifest: ${e}`),
];
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
const outDir = process.argv[2] ?? "evidence";
import { mkdirSync } from "node:fs";
mkdirSync(new URL(`../${outDir}/`, import.meta.url), { recursive: true });
writeFileSync(new URL(`../${outDir}/design_plan_g7_fix2.json`, import.meta.url), JSON.stringify(plan, null, 2) + "\n");
writeFileSync(new URL(`../${outDir}/production_plan_sample.json`, import.meta.url), JSON.stringify(prod, null, 2) + "\n");
writeFileSync(new URL(`../${outDir}/timing_manifest_sample.json`, import.meta.url), JSON.stringify(manifest, null, 2) + "\n");
console.log("spec ok: design + production + manifest all pass validators");
