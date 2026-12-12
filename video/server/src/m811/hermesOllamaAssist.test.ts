import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CODER_MODEL,
  QUALITY_LLAMACPP_AGENT_MODEL,
  QUALITY_OLLAMA_27B_MODEL,
  QUALITY_OLLAMA_CODER_MODEL,
  resolveSingularityOllamaModel,
} from "./hermesOllamaAssist.js";

describe("hermesOllamaAssist model resolve", () => {
  it("defaults to qwen2.5-coder:7b for GTX 1660 fast path", () => {
    const prev = process.env.SINGULARITY_OLLAMA_MODEL;
    delete process.env.SINGULARITY_OLLAMA_MODEL;
    try {
      const r = resolveSingularityOllamaModel();
      assert.equal(r.preferred, DEFAULT_CODER_MODEL);
      assert.equal(DEFAULT_CODER_MODEL, "qwen2.5-coder:7b");
      assert.equal(QUALITY_OLLAMA_CODER_MODEL, "qwen2.5-coder:14b");
      assert.equal(QUALITY_OLLAMA_27B_MODEL, "qwen3.8:27b");
      assert.match(QUALITY_LLAMACPP_AGENT_MODEL, /Qwen3\.8.*27B/i);
    } finally {
      if (prev === undefined) delete process.env.SINGULARITY_OLLAMA_MODEL;
      else process.env.SINGULARITY_OLLAMA_MODEL = prev;
    }
  });

  it("SINGULARITY_OLLAMA_MODEL overrides preferred; 14b/27b fall back to 7b", () => {
    const prev = process.env.SINGULARITY_OLLAMA_MODEL;
    process.env.SINGULARITY_OLLAMA_MODEL = "qwen2.5-coder:14b";
    try {
      const r = resolveSingularityOllamaModel();
      assert.equal(r.preferred, "qwen2.5-coder:14b");
      assert.equal(r.fallback, "qwen2.5-coder:7b");
    } finally {
      process.env.SINGULARITY_OLLAMA_MODEL = "qwen3.8:27b";
      const r27 = resolveSingularityOllamaModel();
      assert.equal(r27.preferred, "qwen3.8:27b");
      assert.equal(r27.fallback, "qwen2.5-coder:7b");
      if (prev === undefined) delete process.env.SINGULARITY_OLLAMA_MODEL;
      else process.env.SINGULARITY_OLLAMA_MODEL = prev;
    }
  });

  it("config knobs.model wins when env unset", () => {
    const prev = process.env.SINGULARITY_OLLAMA_MODEL;
    delete process.env.SINGULARITY_OLLAMA_MODEL;
    try {
      const r = resolveSingularityOllamaModel({ model: "hermes3:8b", fallbackModel: "qwen2.5-coder:7b" });
      assert.equal(r.preferred, "hermes3:8b");
      assert.equal(r.fallback, "qwen2.5-coder:7b");
    } finally {
      if (prev === undefined) delete process.env.SINGULARITY_OLLAMA_MODEL;
      else process.env.SINGULARITY_OLLAMA_MODEL = prev;
    }
  });
});
