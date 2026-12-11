import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { parseGrokVisionQaJson, runGrokVisionQa } from "./grokVisionQa.js";

describe("M8.11 Grok Vision QA", () => {
  it("parseGrokVisionQaJson extracts findings from JSON payload", () => {
    const raw = `Here is the report:\n{"reviewerSummary":"OK overall","findings":[{"severity":"High","category":"diagram","location":"Cảnh 3","finding":"English label Hydrogen Bonding Wa..."}]}`;
    const parsed = parseGrokVisionQaJson(raw);
    assert.equal(parsed.findings.length, 1);
    assert.equal(parsed.findings[0]!.severity, "High");
    assert.match(parsed.findings[0]!.finding, /English label/);
  });

  it("runGrokVisionQa calls xAI with mock fetch and frames from qa_frames", async () => {
    const prevKey = process.env.XAI_API_KEY;
    process.env.XAI_API_KEY = "xai-test-key-not-placeholder";
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "grok-qa-"));
  const qaDir = path.join(tmp, "qa_frames");
    fs.mkdirSync(qaDir, { recursive: true });
    fs.writeFileSync(path.join(qaDir, "t_0_15s.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    try {
      const mockFetch: typeof fetch = async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    reviewerSummary: "No critical issues",
                    findings: [],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );

      const res = await runGrokVisionQa({
        qaFramesDir: qaDir,
        topic: "Sao Neutron",
        domain: "astronomy",
        subtitleExcerpt: "phát hiện sóng hấp dẫn",
        fetchImpl: mockFetch,
      });
      assert.equal(res.status, "PASSED");
      assert.equal(res.framesReviewed.length, 1);
      assert.equal(res.provider, "xai");
    } finally {
      if (prevKey === undefined) delete process.env.XAI_API_KEY;
      else process.env.XAI_API_KEY = prevKey;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});