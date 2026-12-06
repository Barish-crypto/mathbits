/**
 * Quality gate detail strings must never print NaN scores.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { QualityChecker } from "./qualityChecker.js";

describe("qualityChecker score labels", () => {
  it("prints n/a instead of NaN for gate scores", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "qc-labels-"));
    const stub = path.join(tmp, "stub.mp4");
    fs.writeFileSync(stub, Buffer.alloc(64, 1));
    const qc = new QualityChecker();
    const report = await qc.check(stub, {
      visualScore: Number.NaN,
      visualPassed: false,
      solidFallbackCount: Number.NaN,
      audioScore: Number.NaN,
      audioPassed: false,
      contentScore: Number.NaN,
      contentPassed: false,
    });
    const blob = JSON.stringify(report.results);
    assert.ok(!blob.includes("NaN"));
    const visual = report.results.find((r) => r.checkId === "visual_score_gate");
    assert.ok(visual);
    assert.match(visual!.details, /Visual score n\/a\/100/);
    assert.match(visual!.details, /solidFallbacks=\?/);
    const audio = report.results.find((r) => r.checkId === "audio_score_gate");
    assert.ok(audio);
    assert.match(audio!.details, /Audio score n\/a\/100/);
  });
});
