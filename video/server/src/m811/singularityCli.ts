/**
 * Singularity Real CLI — plan / apply closed-loop waves (with reviewable diffs).
 *
 * Usage (from video/server):
 *   npx tsx src/m811/singularityCli.ts plan
 *   npx tsx src/m811/singularityCli.ts apply
 *   npx tsx src/m811/singularityCli.ts plan-apply
 *   npx tsx src/m811/singularityCli.ts status
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyWavePlan, planAndApply, proposedFilesForTargets } from "./singularityApply.js";
import {
  getSingularityStatus,
  persistWavePlan,
  planNextWave,
  type WavePlan,
} from "./singularityEngine.js";

const cmd = (process.argv[2] || "plan-apply").toLowerCase();
const VIDEO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SING_DIR = path.join(VIDEO_ROOT, ".evolution", "singularity");

if (cmd === "status") {
  const st = getSingularityStatus();
  const latestApply = (() => {
    try {
      const p = path.join(SING_DIR, "latest_apply.json");
      if (!fs.existsSync(p)) return null;
      return JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
    } catch {
      return null;
    }
  })();
  console.log(
    JSON.stringify(
      {
        profile: st.config.profile,
        armed: st.config.armed,
        softBrakes: st.config.softBrakes === true,
        intervalSeconds: st.config.intervalSeconds,
        improvementsPerWave: st.config.improvementsPerWave,
        scoreThreshold: st.config.closedLoop?.scoreThreshold ?? null,
        honestLabel: st.config.honestLabel,
        loop: st.loop,
        latestTarget: st.latestPlan?.selectedTarget ?? null,
        latestTargets: st.latestPlan?.selectedTargets ?? [],
        latestScore: st.latestPlan?.score ?? null,
        latestRationale: st.latestPlan?.rationale ?? null,
        latestApply: latestApply
          ? {
              status: latestApply.status,
              filesChanged: latestApply.filesChanged,
              reviewPath: latestApply.reviewPath,
              diffPath: latestApply.diffPath,
              patchIds: latestApply.patchIds,
            }
          : null,
      },
      null,
      2
    )
  );
  process.exit(0);
}

if (cmd === "apply") {
  const planPath = path.join(SING_DIR, "latest_plan.json");
  if (!fs.existsSync(planPath)) {
    console.error(JSON.stringify({ ok: false, error: "no latest_plan.json — run plan first" }));
    process.exit(1);
  }
  const plan = JSON.parse(fs.readFileSync(planPath, "utf8")) as WavePlan;
  const apply = applyWavePlan(plan);
  console.log(
    JSON.stringify(
      {
        ok: true,
        status: apply.status,
        filesChanged: apply.filesChanged.map((f) => `video/${f}`),
        patchIds: apply.patchIds,
        reviewPath: apply.reviewPath,
        diffPath: apply.diffPath,
        summary: apply.summary,
      },
      null,
      2
    )
  );
  process.exit(apply.status === "APPLIED" || apply.status === "SKIPPED" ? 0 : 0);
}

if (cmd === "plan-apply" || cmd === "tick") {
  const { plan, apply } = planAndApply();
  console.log(
    JSON.stringify(
      {
        ok: true,
        plan: {
          selectedTarget: plan.selectedTarget,
          selectedTargets: plan.selectedTargets,
          score: plan.score,
          proposedChange: plan.proposedChange,
          proposedFiles: proposedFilesForTargets(plan.selectedTargets).map((f) => `video/${f}`),
        },
        apply: {
          status: apply.status,
          filesChanged: apply.filesChanged.map((f) => `video/${f}`),
          patchIds: apply.patchIds,
          reviewPath: apply.reviewPath,
          diffPath: apply.diffPath,
          summary: apply.summary,
          fingerprint: apply.fingerprint,
        },
      },
      null,
      2
    )
  );
  process.exit(0);
}

const plan = planNextWave();
const withFiles = { ...plan, proposedFiles: proposedFilesForTargets(plan.selectedTargets) };
const latestPath = persistWavePlan(withFiles);
console.log(
  JSON.stringify(
    {
      ok: true,
      latestPath,
      selectedTarget: plan.selectedTarget,
      selectedTargets: plan.selectedTargets,
      softBrakes: plan.softBrakes,
      score: plan.score,
      rationale: plan.rationale,
      proposedChange: plan.proposedChange,
      proposedFiles: withFiles.proposedFiles.map((f) => `video/${f}`),
      acceptanceChecks: plan.acceptanceChecks,
      brakes: plan.brakes,
      honestLabel: plan.honestLabel,
      topEvidence: plan.evidence.slice(0, 5).map((e) => ({
        id: e.id,
        target: e.target,
        score: e.score,
        detail: e.detail,
      })),
    },
    null,
    2
  )
);
