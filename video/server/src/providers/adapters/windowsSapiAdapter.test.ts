import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { windowsSapiSynthesize } from "./windowsSapiAdapter.js";

describe("windows SAPI fallback (issue #3)", () => {
  it("never fakes voice off Windows: throws explicit platform error", async () => {
    if (process.platform === "win32") return; // live voice verified on Barish machine
    await assert.rejects(
      () => windowsSapiSynthesize("Đô la chiếm 56,70% dự trữ.", "/tmp/sapi-test.mp3", "vi"),
      /chỉ chạy trên Windows/
    );
  });
});
