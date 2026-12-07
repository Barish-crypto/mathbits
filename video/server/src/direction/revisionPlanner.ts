/**
 * M30.1 targeted revision planner (A11): QA findings → per-shot RevisionRequests.
 */
import { MAX_REVISION_ATTEMPTS } from "./types.js";
import type { PlanTargetedRevisions, QaFinding, RevisionRequest } from "./types.js";

export const MAX_SHOTS_PER_ATTEMPT = 3;

const ACTION_FOR_COMPONENT: Record<NonNullable<QaFinding["component"]>, RevisionRequest["action"]> = {
  asset: "replace_asset",
  camera: "change_camera",
  lighting: "regrade",
  rendering: "rerender",
  editing: "retime",
  composition: "change_camera",
  storyboard: "replace_asset",
  script: "retime",
};

/** Technical findings with no shot that only a full re-render can fix. */
function isGlobalTechnical(f: QaFinding): boolean {
  if (f.shotId || f.category !== "technical") return false;
  return f.severity === "fail" || f.id === "technical:video_codec";
}

export const planTargetedRevisions: PlanTargetedRevisions = (report, sequence, attempt) => {
  if (attempt >= MAX_REVISION_ATTEMPTS) return [];
  const shotIds = new Set(sequence.shots.map((s) => s.shotId));
  const longest = [...sequence.shots].sort((a, b) => b.durationSec - a.durationSec || a.index - b.index)[0];
  const severityRank = { fail: 0, warn: 1, info: 2 } as const;
  const ordered = report.findings
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => f.severity !== "info")
    .sort((a, b) => severityRank[a.f.severity] - severityRank[b.f.severity] || a.i - b.i)
    .map(({ f }) => f);

  const out: RevisionRequest[] = [];
  const globals = ordered.filter(isGlobalTechnical);
  if (globals.length) {
    out.push({
      shotId: "*",
      component: "rendering",
      action: "rerender",
      reason: globals.map((f) => f.message).join("; "),
      findingIds: globals.map((f) => f.id),
    });
  }

  const perShot = new Map<string, RevisionRequest>();
  for (const f of ordered) {
    if (isGlobalTechnical(f)) continue;
    let shotId = f.shotId;
    const component = f.component;
    if (!shotId && component === "editing" && f.category === "cinematic" && longest) shotId = longest.shotId;
    if (!shotId || !component || !shotIds.has(shotId)) continue;
    const existing = perShot.get(shotId);
    if (existing) {
      if (!existing.findingIds.includes(f.id)) {
        existing.findingIds.push(f.id);
        existing.reason += `; ${f.message}`;
      }
      continue;
    }
    if (perShot.size >= MAX_SHOTS_PER_ATTEMPT) continue;
    perShot.set(shotId, { shotId, component, action: ACTION_FOR_COMPONENT[component], reason: f.message, findingIds: [f.id] });
  }
  out.push(...perShot.values());
  return out;
};
