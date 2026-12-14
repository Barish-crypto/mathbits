import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  appendProposals,
  collectFailureClusters,
  generateBoundedProposals,
  loadBoundedLedger,
  transitionProposal,
  validateBoundedProposal,
  type BoundedJobEvidenceInput,
  type BoundedProposal,
} from "./boundedSingularity.js";

function jobWithOverlayIssue(jobId: string, score: number): BoundedJobEvidenceInput {
  return {
    jobId,
    state: "COMPLETED",
    qaReports: [
      {
        round: 1,
        overallScore: score,
        decision: "repair",
        issues: [
          {
            issueId: `${jobId}-i1`,
            code: "TEXT_OVERLAY_OVERFLOW",
            severity: "error",
            message: "cue hook tràn 2 dòng",
            evidenceRef: `job:${jobId}:qa_round_1:overlay`,
          },
        ],
      },
    ],
    repairActions: [],
  };
}

function tmpLedger(): string {
  return path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "bounded-singularity-")),
    "ledger.json",
  );
}

test("bounded singularity: lỗi lặp lại gom cụm và sinh đề xuất đúng bề mặt", () => {
  const clusters = collectFailureClusters({
    jobs: [jobWithOverlayIssue("job_a", 70), jobWithOverlayIssue("job_b", 74), jobWithOverlayIssue("job_c", 72)],
  });
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].category, "overlay_text");
  assert.equal(clusters[0].count, 3);
  assert.deepEqual(clusters[0].jobIds, ["job_a", "job_b", "job_c"]);
  assert.equal(clusters[0].meanQaScore, 72);

  const proposals = generateBoundedProposals(clusters, [], new Date("2026-12-14T12:00:00Z"));
  assert.equal(proposals.length, 1);
  assert.equal(proposals[0].change.surface, "overlay");
  assert.equal(proposals[0].status, "proposed");
  assert.equal(proposals[0].evidenceCount, 3);
  assert.ok(proposals[0].evidenceRefs.length >= 3);
  assert.equal(validateBoundedProposal(proposals[0]).ok, true);

  // Đã có đề xuất đang chờ cho cụm này thì không sinh trùng.
  const again = generateBoundedProposals(clusters, proposals, new Date("2026-12-14T13:00:00Z"));
  assert.equal(again.length, 0);
});

test("bounded singularity: lỗi một lần và cụm học thuật không tự sinh đề xuất", () => {
  const clusters = collectFailureClusters({
    jobs: [
      jobWithOverlayIssue("job_a", 70),
      {
        jobId: "job_x",
        state: "FAILED",
        qaReports: [
          {
            round: 1,
            overallScore: 40,
            decision: "fail",
            issues: [
              { issueId: "i1", code: "CLAIM_UNVERIFIABLE", severity: "critical", message: "claim không nguồn" },
              { issueId: "i2", code: "CLAIM_UNVERIFIABLE", severity: "critical", message: "claim không nguồn" },
            ],
          },
        ],
      },
    ],
  });
  const proposals = generateBoundedProposals(clusters, [], new Date("2026-12-14T12:00:00Z"));
  assert.equal(proposals.length, 0);
});

test("bounded singularity: format đủ mẫu nhưng completion thấp thành cụm bằng chứng", () => {
  const clusters = collectFailureClusters({
    jobs: [],
    formatAggregates: [
      { format: "A", eligibleVideos: 8, medianViews: 900, medianCompletionRatePct: 18, medianSaveSharePer1000: 4 },
      { format: "B", eligibleVideos: 3, medianViews: 900, medianCompletionRatePct: 10, medianSaveSharePer1000: 4 },
    ],
  });
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].category, "format_metrics");
  assert.match(clusters[0].code, /FORMAT_A/);
});

function baseProposal(): BoundedProposal {
  const clusters = collectFailureClusters({
    jobs: [jobWithOverlayIssue("job_a", 70), jobWithOverlayIssue("job_b", 72)],
  });
  return generateBoundedProposals(clusters, [], new Date("2026-12-14T12:00:00Z"))[0];
}

test("bounded singularity: validator chặn chạm quality gate và test", () => {
  const gate = baseProposal();
  gate.change.files = ["server/src/m811/qaReport.ts"];
  const gateResult = validateBoundedProposal(gate);
  assert.equal(gateResult.ok, false);
  assert.ok(gateResult.errors.some((e) => e.includes("vùng cấm")));

  const testFile = baseProposal();
  testFile.change.files = ["server/src/m89/textOverlay.test.ts"];
  assert.equal(validateBoundedProposal(testFile).ok, false);

  const secret = baseProposal();
  secret.change.files = ["server/src/m811/createOptions.ts"];
  secret.change.surface = "format";
  // createOptions nằm trong allowlist format nhưng đổi surface sai file thì chặn:
  const wrongSurface = baseProposal();
  wrongSurface.change.surface = "timing";
  wrongSurface.change.files = ["server/src/m89/textOverlay.ts"];
  assert.equal(validateBoundedProposal(wrongSurface).ok, false);
  assert.equal(validateBoundedProposal(secret).ok, true);
});

test("bounded singularity: validator chặn thiếu bằng chứng, nhiều giả thuyết, vượt trần", () => {
  const weak = baseProposal();
  weak.evidenceCount = 1;
  weak.evidenceRefs = [];
  const weakResult = validateBoundedProposal(weak);
  assert.equal(weakResult.ok, false);
  assert.ok(weakResult.errors.length >= 2);

  const multi = baseProposal();
  multi.hypothesis = "Giả thuyết một.\n1. Giả thuyết hai";
  assert.equal(validateBoundedProposal(multi).ok, false);

  const overBudget = baseProposal();
  overBudget.budget = { rounds: 9, costUsd: 5, minutes: 600 };
  const budgetResult = validateBoundedProposal(overBudget);
  assert.equal(budgetResult.ok, false);
  assert.ok(budgetResult.errors.length >= 3);

  const dailyCap = validateBoundedProposal(baseProposal(), { proposalsCreatedToday: 3 });
  assert.equal(dailyCap.ok, false);
});

test("bounded singularity: ledger chuyển trạng thái đúng và chặn chuyển sai", () => {
  const storePath = tmpLedger();
  const proposal = baseProposal();
  appendProposals([proposal], storePath);
  assert.equal(loadBoundedLedger(storePath).proposals.length, 1);

  // proposed -> applied trực tiếp là sai: phải qua duyệt.
  assert.throws(
    () => transitionProposal(proposal.proposalId, "applied", { decidedBy: "abigail", storePath }),
    /TRANSITION_INVALID/,
  );

  const approved = transitionProposal(proposal.proposalId, "approved", {
    decidedBy: "abigail",
    note: "duyệt thử",
    storePath,
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.decidedBy, "abigail");

  const applied = transitionProposal(proposal.proposalId, "applied", {
    decidedBy: "muse",
    scoreAfter: 81,
    storePath,
  });
  assert.equal(applied.scoreAfter, 81);
  assert.equal(applied.scoreBefore, 71);

  const rolledBack = transitionProposal(proposal.proposalId, "rolled_back", {
    decidedBy: "muse",
    note: "QA giảm",
    storePath,
  });
  assert.equal(rolledBack.status, "rolled_back");
  assert.throws(
    () => transitionProposal(proposal.proposalId, "approved", { decidedBy: "abigail", storePath }),
    /TRANSITION_INVALID/,
  );
});
