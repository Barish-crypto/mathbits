import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "../src/registry.js";
import {
  buildMergeSortLivePlan,
  detectHostCapabilitySnapshot,
} from "../src/host/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const reg = loadRegistry();
const caps = detectHostCapabilitySnapshot({ chatTaskAvailable: true });
const plan = buildMergeSortLivePlan({
  reg,
  execution_id: `exec-m22-live-${Date.now()}`,
});
const dir = path.join(ROOT, "data", "bridge", "m22-live", plan.session_id);
fs.mkdirSync(dir, { recursive: true });

fs.writeFileSync(
  path.join(dir, "plan.json"),
  JSON.stringify(
    {
      caps,
      session_id: plan.session_id,
      execution_id: plan.execution_id,
      objective: plan.objective,
      waves: plan.waves,
      tasks: plan.tasks.map((t) => ({
        task_id: t.task_id,
        skill_id: t.skill_id,
        state: t.state,
        skill_bytes: t.envelope.skill_instructions.length,
        skill_hash: t.envelope.skill_version_hash,
        deps: t.envelope.dependencies,
      })),
    },
    null,
    2
  )
);

for (const t of plan.tasks) {
  fs.writeFileSync(path.join(dir, `${t.task_id}.brief.txt`), t.brief.cursor_task_prompt);
  fs.writeFileSync(
    path.join(dir, `${t.task_id}.envelope.json`),
    JSON.stringify(t.envelope, null, 2)
  );
}

fs.writeFileSync(
  path.join(dir, "session-meta.json"),
  JSON.stringify({ dir, session_id: plan.session_id, execution_id: plan.execution_id }, null, 2)
);

console.log(dir);
console.log(plan.session_id);
console.log(plan.execution_id);
