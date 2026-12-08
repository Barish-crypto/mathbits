import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countInFlightJobs,
  inFlightBannerText,
  isJobInFlight,
  isJobTerminal,
  JOB_IN_FLIGHT_STATUSES,
  jobDetailPollIntervalMs,
  jobStatusBadgeClass,
  jobsPollIntervalMs,
  produceBannerClass,
  produceBannerCopy,
  produceBannerTone,
} from "./jobsStatus.js";

describe("jobsStatus async UX", () => {
  it("classifies scripting/generating as in-flight", () => {
    assert.equal(isJobInFlight("scripting"), true);
    assert.equal(isJobInFlight("generating_voice"), true);
    assert.equal(isJobInFlight("generating_assets"), true);
    assert.equal(isJobInFlight("rendering"), true);
    assert.equal(isJobInFlight("queued"), true);
    assert.equal(isJobInFlight("completed"), false);
    assert.equal(isJobInFlight("failed"), false);
  });

  it("exports in-flight list covering free-pipeline statuses", () => {
    for (const s of [
      "scripting",
      "generating_assets",
      "generating_video",
      "generating_voice",
      "storyboarding",
      "rendering",
    ]) {
      assert.ok((JOB_IN_FLIGHT_STATUSES as readonly string[]).includes(s), s);
    }
  });

  it("produce banner tone stays honest for fail/loading", () => {
    assert.equal(produceBannerTone({ jobStatus: null, asyncProduce: true }), "pending");
    assert.equal(produceBannerTone({ jobStatus: "scripting", asyncProduce: true }), "inflight");
    assert.equal(produceBannerTone({ jobStatus: "qa_failed", asyncProduce: true }), "failed");
    assert.equal(produceBannerTone({ jobStatus: "completed", asyncProduce: false }), "success");
    assert.match(produceBannerCopy("failed", "qa_failed", "vi"), /qa_failed/);
    assert.match(
      produceBannerCopy("failed", "qa_failed", "vi"),
      /QA không đạt|chưa tính là video đạt|xem MP4/i
    );
    assert.match(
      produceBannerCopy("failed", "qa_failed", "en"),
      /QA failed|not counted as quality-passed|viewable/i
    );
    assert.doesNotMatch(produceBannerCopy("failed", "qa_failed", "vi"), /xong — xem video/);
    assert.doesNotMatch(produceBannerCopy("failed", "qa_failed", "en"), /produce done/i);
    assert.match(produceBannerClass("failed"), /red/);
    assert.doesNotMatch(produceBannerClass("failed"), /green/);
  });

  it("treats qa_failed as terminal", () => {
    assert.equal(isJobTerminal("qa_failed"), true);
    assert.equal(isJobTerminal("completed"), true);
    assert.equal(isJobTerminal("scripting"), false);
    assert.equal(jobDetailPollIntervalMs("qa_failed"), null);
    assert.equal(jobDetailPollIntervalMs("generating_assets"), 2500);
  });

  it("polls faster when in-flight", () => {
    assert.equal(jobsPollIntervalMs(1), 2500);
    assert.ok(jobsPollIntervalMs(1) < jobsPollIntervalMs(0));
    assert.equal(countInFlightJobs([{ status: "scripting" }, { status: "completed" }]), 1);
    assert.match(inFlightBannerText(2), /2 jobs/);
    assert.equal(inFlightBannerText(0), "");
  });

  it("badge colors distinguish success / fail / in-flight", () => {
    assert.equal(jobStatusBadgeClass("completed"), "bg-green-600");
    assert.equal(jobStatusBadgeClass("qa_failed"), "bg-red-600");
    assert.equal(jobStatusBadgeClass("generating_assets"), "bg-amber-700");
    assert.equal(jobStatusBadgeClass("created"), "bg-gray-600");
  });
});
