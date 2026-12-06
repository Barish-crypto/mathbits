/** Pure helpers for Settings Publisher dry-run (never posts). */

export type PublisherDryRunResponse = {
  jobId?: string;
  success?: boolean;
  dryRun?: boolean;
  mode?: string;
  error?: string | null;
  activation?: unknown;
  neverPosted?: boolean;
};

export type PublisherDryRunView = {
  ok: boolean;
  neverPosted: boolean;
  summary: string;
  jobId: string | null;
  reason: string | null;
};

export function interpretPublisherDryRun(
  data: PublisherDryRunResponse | null | undefined,
  httpOk = true
): PublisherDryRunView {
  const claimedDry = data?.dryRun === true;
  const blocked = data?.success === false;
  const jobId = typeof data?.jobId === "string" ? data.jobId : null;
  const reason =
    (typeof data?.error === "string" && data.error.trim()) ||
    (typeof data?.mode === "string" && data.mode.trim()) ||
    null;

  // dryRun=true with success=true is a policy/honesty bug — never treat as OK.
  if (claimedDry && data?.success === true) {
    return {
      ok: false,
      neverPosted: false,
      summary: "Dry-run claimed but success=true — refuse as live",
      jobId,
      reason,
    };
  }

  if (!httpOk && !claimedDry && !blocked) {
    return {
      ok: false,
      neverPosted: true,
      summary: reason || "Dry-run request failed",
      jobId,
      reason,
    };
  }

  const neverPosted = data?.neverPosted !== false;
  if (claimedDry || blocked) {
    return {
      ok: true,
      neverPosted,
      summary: `Dry-run OK — success=false · neverPosted=${neverPosted}${
        jobId ? ` · job ${jobId}` : ""
      }`,
      jobId,
      reason,
    };
  }

  // Live success would be a policy bug on free path — flag loudly.
  return {
    ok: false,
    neverPosted: false,
    summary: "Unexpected live success — free path must dry-run",
    jobId,
    reason,
  };
}

export function buildPublisherDryRunBody(videoJobId: string): {
  videoJobId: string;
  platform: "tiktok";
  title: string;
  dryRun: true;
  hashtags: string[];
} {
  return {
    videoJobId: videoJobId.trim(),
    platform: "tiktok",
    title: "Settings dry-run (no post)",
    dryRun: true,
    hashtags: ["dry_run"],
  };
}
