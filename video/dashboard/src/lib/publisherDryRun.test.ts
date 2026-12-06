import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPublisherDryRunBody,
  interpretPublisherDryRun,
} from "./publisherDryRun.js";

describe("publisherDryRun helpers", () => {
  it("builds dryRun=true TikTok payload without live flags", () => {
    const body = buildPublisherDryRunBody(" job-free-1 ");
    assert.equal(body.videoJobId, "job-free-1");
    assert.equal(body.platform, "tiktok");
    assert.equal(body.dryRun, true);
    assert.equal(body.title.includes("dry-run"), true);
  });

  it("interprets success=false dry-run as neverPosted OK", () => {
    const view = interpretPublisherDryRun(
      {
        jobId: "pub-1",
        success: false,
        dryRun: true,
        error: "COST_MODE=free_only — no TikTok/social publish",
      },
      true
    );
    assert.equal(view.ok, true);
    assert.equal(view.neverPosted, true);
    assert.match(view.summary, /success=false/);
    assert.equal(view.jobId, "pub-1");
  });

  it("flags unexpected live success", () => {
    const view = interpretPublisherDryRun(
      { jobId: "pub-2", success: true, dryRun: false },
      true
    );
    assert.equal(view.ok, false);
    assert.equal(view.neverPosted, false);
    assert.match(view.summary, /Unexpected live success/i);
  });

  it("refuses dryRun=true with success=true as live", () => {
    const view = interpretPublisherDryRun(
      { jobId: "pub-3", success: true, dryRun: true },
      true
    );
    assert.equal(view.ok, false);
    assert.equal(view.neverPosted, false);
    assert.match(view.summary, /success=true/i);
  });
});
