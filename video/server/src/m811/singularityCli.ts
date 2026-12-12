/**
 * Singularity Real CLI — plan the next braked closed-loop wave.
 *
 * Usage (from video/server):
 *   npx tsx src/m811/singularityCli.ts plan
 *   npx tsx src/m811/singularityCli.ts status
 */
import {
  getSingularityStatus,
  persistWavePlan,
  planNextWave,
} from "./singularityEngine.js";

const cmd = (process.argv[2] || "plan").toLowerCase();

if (cmd === "status") {
  const st = getSingularityStatus();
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
      },
      null,
      2
    )
  );
  process.exit(0);
}

const plan = planNextWave();
const latestPath = persistWavePlan(plan);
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
