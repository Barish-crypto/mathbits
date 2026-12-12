import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  isGrokVisionQaEnabled,
  isXaiVisionPaidEnabled,
  parseGrokVisionQaJson,
  resolveXaiVisionModel,
  runGrokVisionQa,
} from "./grokVisionQa.js";

describe("M8.11 Grok Vision QA", () => {
  it("auto model selection picks the cheapest image-capable text model from the catalog", async () => {
    const prev = process.env.XAI_VISION_MODEL;
    delete process.env.XAI_VISION_MODEL;
    try {
      const catalog = {
        models: [
          { id: "grok-text-only", created: 3, input_modalities: ["text"], output_modalities: ["text"], prompt_text_token_price: 1, completion_text_token_price: 1 },
          { id: "grok-expensive", created: 2, input_modalities: ["text", "image"], output_modalities: ["text"], prompt_text_token_price: 20000, completion_text_token_price: 60000 },
          { id: "grok-cheap-old", created: 1, input_modalities: ["text", "image"], output_modalities: ["text"], prompt_text_token_price: 12500, completion_text_token_price: 25000 },
          { id: "grok-cheap-new", created: 4, input_modalities: ["text", "image"], output_modalities: ["text"], prompt_text_token_price: 12500, completion_text_token_price: 25000 },
          { id: "grok-multi-agent-x", created: 5, input_modalities: ["text", "image"], output_modalities: ["text"], prompt_text_token_price: 1, completion_text_token_price: 1 },
        ],
      };
      const fetchImpl: typeof fetch = async () =>
        new Response(JSON.stringify(catalog), { status: 200, headers: { "Content-Type": "application/json" } });
      const model = await resolveXaiVisionModel({ apiKey: "xai-test", fetchImpl });
      assert.equal(model, "grok-cheap-new");

      const failing: typeof fetch = async () => new Response("nope", { status: 500 });
      assert.equal(await resolveXaiVisionModel({ apiKey: "xai-test", fetchImpl: failing }), "grok-4.3");

      process.env.XAI_VISION_MODEL = "grok-custom";
      assert.equal(await resolveXaiVisionModel({ apiKey: "xai-test", fetchImpl }), "grok-custom");
    } finally {
      if (prev === undefined) delete process.env.XAI_VISION_MODEL;
      else process.env.XAI_VISION_MODEL = prev;
    }
  });

  it("parseGrokVisionQaJson extracts findings from JSON payload", () => {
    const raw = `Here is the report:\n{"reviewerSummary":"OK overall","findings":[{"severity":"High","category":"diagram","location":"Cảnh 3","finding":"English label Hydrogen Bonding Wa..."}]}`;
    const parsed = parseGrokVisionQaJson(raw);
    assert.equal(parsed.findings.length, 1);
    assert.equal(parsed.findings[0]!.severity, "High");
    assert.match(parsed.findings[0]!.finding, /English label/);
  });

  it("parseGrokVisionQaJson deduplicates identical category+finding pairs", () => {
    const raw = JSON.stringify({
      reviewerSummary: "dup",
      findings: [
        { severity: "Medium", category: "subtitle", location: "Cue 8", finding: "Split compound kết | tụ" },
        { severity: "Low", category: "subtitle", location: "Cue 9", finding: "  split  compound  kết | tụ " },
      ],
    });
    const parsed = parseGrokVisionQaJson(raw);
    assert.equal(parsed.findings.length, 1);
  });

  it("does not enable or call paid xAI just because an API key file/env exists", async () => {
    const prevKey = process.env.XAI_API_KEY;
    const prevPaid = process.env.M811_XAI_VISION_PAID;
    const prevGrok = process.env.M811_GROK_VISION_QA;
    const prevLocal = process.env.LOCAL_VISION_FALLBACK;
    process.env.XAI_API_KEY = "xai-test-key-not-placeholder";
    delete process.env.M811_XAI_VISION_PAID;
    delete process.env.M811_GROK_VISION_QA;
    delete process.env.LOCAL_VISION_FALLBACK;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "grok-qa-off-"));
    const qaDir = path.join(tmp, "qa_frames");
    fs.mkdirSync(qaDir, { recursive: true });
    fs.writeFileSync(path.join(qaDir, "t_0_15s.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    let fetchCalled = false;
    try {
      assert.equal(isXaiVisionPaidEnabled(), false);
      assert.equal(isGrokVisionQaEnabled(), false);
      const res = await runGrokVisionQa({
        qaFramesDir: qaDir,
        topic: "Sao Neutron",
        domain: "astronomy",
        subtitleExcerpt: "phát hiện sóng hấp dẫn",
        fetchImpl: async () => {
          fetchCalled = true;
          return new Response("should not call", { status: 500 });
        },
      });
      assert.equal(res.status, "SKIPPED");
      assert.match(res.reviewerSummary, /cost control|disabled/i);
      assert.equal(fetchCalled, false);
    } finally {
      if (prevKey === undefined) delete process.env.XAI_API_KEY;
      else process.env.XAI_API_KEY = prevKey;
      if (prevPaid === undefined) delete process.env.M811_XAI_VISION_PAID;
      else process.env.M811_XAI_VISION_PAID = prevPaid;
      if (prevGrok === undefined) delete process.env.M811_GROK_VISION_QA;
      else process.env.M811_GROK_VISION_QA = prevGrok;
      if (prevLocal === undefined) delete process.env.LOCAL_VISION_FALLBACK;
      else process.env.LOCAL_VISION_FALLBACK = prevLocal;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("runGrokVisionQa calls xAI with mock fetch and frames from qa_frames", async () => {
    const prevKey = process.env.XAI_API_KEY;
    const prevPaid = process.env.M811_XAI_VISION_PAID;
    process.env.XAI_API_KEY = "xai-test-key-not-placeholder";
    process.env.M811_XAI_VISION_PAID = "1";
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
      if (prevPaid === undefined) delete process.env.M811_XAI_VISION_PAID;
      else process.env.M811_XAI_VISION_PAID = prevPaid;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("runGrokVisionQa falls back to local Ollama Vision when LOCAL_VISION_FALLBACK=1 and xAI returns 429", async () => {
    const prevKey = process.env.XAI_API_KEY;
    const prevPaid = process.env.M811_XAI_VISION_PAID;
    const prevFallback = process.env.LOCAL_VISION_FALLBACK;
    const prevBase = process.env.LOCAL_VISION_BASE_URL;
    const prevModel = process.env.LOCAL_VISION_MODEL;
    process.env.XAI_API_KEY = "xai-test-key-not-placeholder";
    process.env.M811_XAI_VISION_PAID = "1";
    process.env.LOCAL_VISION_FALLBACK = "1";
    process.env.LOCAL_VISION_BASE_URL = "http://127.0.0.1:11434/v1";
    process.env.LOCAL_VISION_MODEL = "qwen2.5vl:7b";

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "grok-qa-ollama-"));
    const qaDir = path.join(tmp, "qa_frames");
    fs.mkdirSync(qaDir, { recursive: true });
    fs.writeFileSync(path.join(qaDir, "t_0_15s.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    const calledUrls: string[] = [];
    try {
      const mockFetch: typeof fetch = async (input) => {
        const url = String(input);
        calledUrls.push(url);
        if (url.includes("api.x.ai") && url.endsWith("/language-models")) {
          return new Response(JSON.stringify({ models: [] }), { status: 200 });
        }
        if (url.includes("api.x.ai") && url.endsWith("/chat/completions")) {
          return new Response("quota exceeded", { status: 429 });
        }
        if (url === "http://127.0.0.1:11434/v1/chat/completions") {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      reviewerSummary: "Ollama vision check found 1 layout issue",
                      findings: [
                        {
                          severity: "Medium",
                          category: "layout",
                          location: "Cảnh 1",
                          finding: "Card label truncated with ellipsis",
                        },
                      ],
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response("unexpected url", { status: 500 });
      };

      const res = await runGrokVisionQa({
        qaFramesDir: qaDir,
        topic: "Hiệu ứng Doppler",
        domain: "physics",
        subtitleExcerpt: "tần số sóng thay đổi khi nguồn chuyển động",
        fetchImpl: mockFetch,
      });

      assert.equal(res.provider, "ollama");
      assert.equal(res.model, "qwen2.5vl:7b");
      assert.equal(res.status, "WARN");
      assert.equal(res.mediumCount, 1);
      assert.ok(calledUrls.some((u) => u === "http://127.0.0.1:11434/v1/chat/completions"));
    } finally {
      if (prevKey === undefined) delete process.env.XAI_API_KEY;
      else process.env.XAI_API_KEY = prevKey;
      if (prevPaid === undefined) delete process.env.M811_XAI_VISION_PAID;
      else process.env.M811_XAI_VISION_PAID = prevPaid;
      if (prevFallback === undefined) delete process.env.LOCAL_VISION_FALLBACK;
      else process.env.LOCAL_VISION_FALLBACK = prevFallback;
      if (prevBase === undefined) delete process.env.LOCAL_VISION_BASE_URL;
      else process.env.LOCAL_VISION_BASE_URL = prevBase;
      if (prevModel === undefined) delete process.env.LOCAL_VISION_MODEL;
      else process.env.LOCAL_VISION_MODEL = prevModel;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});