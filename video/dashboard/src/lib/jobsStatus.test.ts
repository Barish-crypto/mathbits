import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countInFlightJobs,
  inFlightBannerText,
  isJobInFlight,
  jobsPollIntervalMs,
} from "./jobsStatus.js";

describe("jobsStatus async UX", () => {
  it("classifies scripting/generating as in-flight", () => {
    assert.equal(isJobInFlight("scripting"), true);
    assert.equal(isJobInFlight("generating_voice"), true);
    assert.equal(isJobInFlight("completed"), false);
    assert.equal(isJobInFlight("failed"), false);
  });

  it("polls faster when in-flight", () => {
    assert.ok(jobsPollIntervalMs(1) < jobsPollIntervalMs(0));
    assert.equal(countInFlightJobs([{ status: "scripting" }, { status: "completed" }]), 1);
    assert.match(inFlightBannerText(2), /2 jobs/);
    assert.equal(inFlightBannerText(0), "");
  });
});
