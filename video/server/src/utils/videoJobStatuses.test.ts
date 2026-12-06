import assert from "node:assert/strict";
import { describe, it } from "node:test";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  isVideoJobInProgress,
  videoJobCompletedSqlList,
  videoJobFailedSqlList,
  videoJobInProgressSqlList,
  VIDEO_JOB_IN_PROGRESS_STATUSES,
} from "./videoJobStatuses.js";

describe("videoJobStatuses", () => {
  it("includes free-pipeline generating_assets", () => {
    assert.ok(VIDEO_JOB_IN_PROGRESS_STATUSES.includes("generating_assets"));
    assert.equal(isVideoJobInProgress("generating_assets"), true);
    assert.equal(isVideoJobInProgress("created"), false);
    assert.equal(isVideoJobInProgress("qa_failed"), false);
    for (const s of [
      "scripting",
      "generating_assets",
      "generating_video",
      "generating_voice",
      "storyboarding",
      "rendering",
    ] as const) {
      assert.ok(VIDEO_JOB_IN_PROGRESS_STATUSES.includes(s), s);
    }
  });

  it("builds SQL IN lists without injection-prone chars", () => {
    const sql = videoJobInProgressSqlList();
    assert.match(sql, /'generating_assets'/);
    assert.match(sql, /'scripting'/);
    assert.equal(sql.includes(";"), false);
    assert.equal(sql.includes("--"), false);
    assert.match(videoJobCompletedSqlList(), /'completed'/);
    assert.match(videoJobFailedSqlList(), /'qa_failed'/);
  });

  it("matches dashboard JOB_IN_FLIGHT_STATUSES (FE/BE drift lock)", async () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const dashJobs = path.resolve(here, "../../../dashboard/src/lib/jobsStatus.ts");
    const mod = await import(pathToFileURL(dashJobs).href);
    const fe: string[] = [...(mod.JOB_IN_FLIGHT_STATUSES as readonly string[])].sort();
    const be = [...VIDEO_JOB_IN_PROGRESS_STATUSES].sort();
    assert.deepEqual(fe, be);
    for (const s of be) assert.equal(isVideoJobInProgress(s), true);
  });
});
