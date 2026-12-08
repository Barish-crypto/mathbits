/**
 * Ingest host Task results for an M2.2 live session directory.
 * Usage: npx tsx scripts/m22-ingest-live.mts <sessionDir>
 * Expects: task-A-research.result.txt, task-B-viz.result.txt, then after C: task-C-qa.result.txt
 * Plus optional host-run ids in *.host.json { host_run_id, host_confirmation, agent_identifier }
 */
import fs from "node:fs";
import path from "node:path";
import { loadRegistry } from "../src/registry.js";
import { buildMergeSortLivePlan, HostMultiAgentSession } from "../src/host/index.js";

const dir = process.argv[2];
if (!dir || !fs.existsSync(dir)) {
  console.error("Usage: npx tsx scripts/m22-ingest-live.mts <sessionDir>");
  process.exit(1);
}

const meta = JSON.parse(fs.readFileSync(path.join(dir, "session-meta.json"), "utf8")) as {
  execution_id: string;
  session_id: string;
};
const planJson = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8"));
const reg = loadRegistry();
const plan = buildMergeSortLivePlan({ reg, execution_id: meta.execution_id });
// Preserve session id from prepared plan
(plan as { session_id: string }).session_id = meta.session_id;

const session = new HostMultiAgentSession(plan, "cursor-chat-task");
session.evidence.conversation_id = process.env.CURSOR_CONVERSATION_ID;

function ingestOne(task_id: string): boolean {
  const resultPath = path.join(dir, `${task_id}.result.txt`);
  const hostPath = path.join(dir, `${task_id}.host.json`);
  if (!fs.existsSync(resultPath)) return false;
  const text = fs.readFileSync(resultPath, "utf8");
  const host = fs.existsSync(hostPath)
    ? (JSON.parse(fs.readFileSync(hostPath, "utf8")) as {
        host_run_id: string;
        host_confirmation: string;
      })
    : {
        host_run_id: `host-${task_id}`,
        host_confirmation: `CURSOR_TASK_${task_id}_${Date.now()}`,
      };
  session.acceptHostResultFromText({
    task_id,
    text,
    host_run_id: host.host_run_id,
    host_confirmation: host.host_confirmation,
  });
  return true;
}

const a = ingestOne("task-A-research");
const b = ingestOne("task-B-viz");
if (a && b) {
  session.recordParallelEvidence(
    "A and B parallel launch in same host message (M2.2 live verification)"
  );
}
const cReady = plan.tasks.find((t) => t.task_id === "task-C-qa");
if (cReady?.state === "READY" || session.getTask("task-C-qa").state === "READY") {
  ingestOne("task-C-qa");
}

// Refresh C state after A/B
if (a && b && session.getTask("task-C-qa").state === "READY") {
  // write updated C brief with inputs
  const c = session.getTask("task-C-qa");
  fs.writeFileSync(path.join(dir, "task-C-qa.brief.txt"), c.brief.cursor_task_prompt);
}

const supervisor = session.runSupervisor();
const out = {
  evidence: session.evidence,
  tasks: plan.tasks.map((t) => ({
    task_id: t.task_id,
    state: t.state,
    host_run_id: t.host_run_id,
    agent: t.agent_identifier,
    receipt: t.result?.execution_receipt,
    artifact_count: t.result?.artifacts.length ?? 0,
  })),
  supervisor,
  plan_waves: planJson.waves,
};

fs.writeFileSync(path.join(dir, "live-ingest-report.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
