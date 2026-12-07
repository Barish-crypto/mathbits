import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  isUsableSecret,
  ProviderNotConfiguredError,
  resolveProviderMode,
  withRetryAndTimeout,
  resolveRetryOptions,
  sleep,
} from "./providerUtils.js";
import { LLMGateway } from "./llmGateway.js";
import { ImageProvider } from "./imageProvider.js";
import { VoiceProvider } from "./voiceProvider.js";
import { VideoProvider } from "./videoProvider.js";
import { StorageProvider } from "./storageProvider.js";

function withEnv(vars: Record<string, string | undefined>, fn: () => void | Promise<void>) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    const value = vars[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const key of Object.keys(vars)) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    });
}

describe("providerUtils", () => {
  it("detects placeholder secrets", () => {
    assert.equal(isUsableSecret(undefined), false);
    assert.equal(isUsableSecret(""), false);
    assert.equal(isUsableSecret("your_image_api_key_here"), false);
    assert.equal(isUsableSecret("sk-live-real-looking-key"), true);
  });

  it("resolveProviderMode defaults to real", async () => {
    await withEnv({ IMAGE_PROVIDER: undefined, PROVIDER_MODE: undefined }, () => {
      assert.equal(resolveProviderMode("IMAGE_PROVIDER"), "real");
    });
    await withEnv({ IMAGE_PROVIDER: "mock" }, () => {
      assert.equal(resolveProviderMode("IMAGE_PROVIDER"), "mock");
    });
  });

  it("withRetryAndTimeout retries then succeeds", async () => {
    let attempts = 0;
    const value = await withRetryAndTimeout(
      async () => {
        attempts += 1;
        if (attempts < 2) throw new Error("transient");
        return "ok";
      },
      { retries: 2, timeoutMs: 5_000, baseDelayMs: 1, label: "retry-test" }
    );
    assert.equal(value, "ok");
    assert.equal(attempts, 2);
  });

  it("withRetryAndTimeout times out", async () => {
    await assert.rejects(
      () =>
        withRetryAndTimeout(
          async (signal) => {
            await new Promise((resolve, reject) => {
              signal.addEventListener("abort", () => {
                const err = new Error("aborted");
                err.name = "AbortError";
                reject(err);
              });
            });
            return "never";
          },
          { retries: 0, timeoutMs: 20, baseDelayMs: 1, label: "timeout-test" }
        ),
      /aborted|timeout-test/i
    );
  });

  it("withRetryAndTimeout does not retry HTTP 429", async () => {
    let attempts = 0;
    await assert.rejects(
      () =>
        withRetryAndTimeout(
          async () => {
            attempts += 1;
            throw new Error("images HTTP 429: daily limit");
          },
          { retries: 3, timeoutMs: 5_000, baseDelayMs: 1, label: "429-test" }
        ),
      /429/
    );
    assert.equal(attempts, 1);
  });

  it("sleep no-ops on NaN/Infinity (never setTimeout(NaN))", async () => {
    const t0 = Date.now();
    await sleep(Number.NaN);
    await sleep(Number.POSITIVE_INFINITY);
    await sleep(-1);
    assert.ok(Date.now() - t0 < 50);
  });

  it("resolveRetryOptions rejects NaN timeout/retries (env Number fail-open)", () => {
    const bad = resolveRetryOptions({ retries: Number("x"), timeoutMs: Number("y"), baseDelayMs: Number("z") });
    assert.equal(bad.retries, 2);
    assert.equal(bad.timeoutMs, 30_000);
    assert.equal(bad.baseDelayMs, 400);
    const ok = resolveRetryOptions({ retries: 1, timeoutMs: 5_000, baseDelayMs: 10 });
    assert.equal(ok.retries, 1);
    assert.equal(ok.timeoutMs, 5_000);
    assert.equal(ok.baseDelayMs, 10);
  });
});

describe("LLMGateway modes", () => {
  it("mock mode returns mock without needing keys", async () => {
    await withEnv(
      {
        LLM_PROVIDER: "mock",
        FREELLM_API_KEY: undefined,
        OPENAI_API_KEY: undefined,
        GEMINI_API_KEY: undefined,
      },
      async () => {
        const gw = new LLMGateway();
        const res = await gw.chat("auto", [{ role: "user", content: "hi" }]);
        assert.equal(res.mode, "mock");
        assert.equal(res.provider, "mock");
        assert.match(res.content, /MOCK/);
      }
    );
  });

  it("real mode throws when freellmapi credentials missing", async () => {
    await withEnv(
      {
        LLM_PROVIDER: "real",
        PROVIDER_MODE: "real",
        COST_MODE: "free_only",
        FREELLM_API_KEY: "your_key_here",
        FREELLM_BASE_URL: "http://127.0.0.1:3040/v1",
        OPENAI_API_KEY: undefined,
        GEMINI_API_KEY: undefined,
      },
      async () => {
        const gw = new LLMGateway();
        // ollama is always registered as local free fallback
        assert.equal(gw.isConfigured("ollama"), true);
        assert.equal(gw.isConfigured("freellmapi"), false);
        await assert.rejects(
          () => gw.chat("freellmapi", [{ role: "user", content: "hi" }]),
          (err: unknown) => {
            assert.ok(err instanceof ProviderNotConfiguredError);
            return true;
          }
        );
      }
    );
  });

  it("loads freellmapi when key is usable (plus ollama)", async () => {
    await withEnv(
      {
        LLM_PROVIDER: "real",
        COST_MODE: "free_only",
        FREELLM_API_KEY: "freellm-test-key-abc123",
        FREELLM_BASE_URL: "http://127.0.0.1:3040/v1",
        OPENAI_API_KEY: undefined,
        GEMINI_API_KEY: undefined,
      },
      () => {
        const gw = new LLMGateway();
        assert.ok(gw.listConfiguredProviders().includes("freellmapi"));
        assert.ok(gw.listConfiguredProviders().includes("ollama"));
        assert.equal(gw.isConfigured("freellmapi"), true);
      }
    );
  });
});

describe("Image/Voice/Video providers", () => {
  it("image real mode refuses placeholder credentials", async () => {
    await withEnv({ IMAGE_PROVIDER: "real", IMAGE_API_KEY: "your_image_api_key_here" }, async () => {
      const provider = new ImageProvider();
      await assert.rejects(() => provider.generate("a cat"), ProviderNotConfiguredError);
    });
  });

  it("image mock mode returns mock url", async () => {
    await withEnv({ IMAGE_PROVIDER: "mock", IMAGE_API_KEY: "" }, async () => {
      const provider = new ImageProvider();
      const result = await provider.generate("a cat");
      assert.equal(result.mode, "mock");
      assert.equal(result.provider, "mock");
      assert.match(result.url, /^mock:\/\//);
    });
  });

  it("voice real mode refuses missing credentials", async () => {
    await withEnv({ VOICE_PROVIDER: "real", VOICE_API_KEY: "" }, async () => {
      const provider = new VoiceProvider();
      await assert.rejects(() => provider.generate("hello", "job-1"), ProviderNotConfiguredError);
    });
  });

  it("voice mock mode returns mock audio", async () => {
    await withEnv({ VOICE_PROVIDER: "mock" }, async () => {
      const provider = new VoiceProvider();
      const result = await provider.generate("hello", "job-1");
      assert.equal(result.mode, "mock");
      assert.equal(result.provider, "mock");
    });
  });

  it("video real mode refuses incomplete config", async () => {
    await withEnv(
      { VIDEO_PROVIDER: "real", VIDEO_API_KEY: "abc", VIDEO_BASE_URL: "" },
      async () => {
        const provider = new VideoProvider();
        await assert.rejects(() => provider.generate("clip"), ProviderNotConfiguredError);
      }
    );
  });

  it("video mock mode returns mock clip", async () => {
    await withEnv({ VIDEO_PROVIDER: "mock" }, async () => {
      const provider = new VideoProvider();
      const result = await provider.generate("clip");
      assert.equal(result.mode, "mock");
      assert.match(result.url, /^mock:\/\//);
      const status = await provider.pollStatus(result.jobId);
      assert.equal(status.mode, "mock");
      assert.equal(status.status, "completed");
    });
  });
});

describe("StorageProvider", () => {
  const outRoot = path.resolve("C:/Project/video/server/outputs/m9-storage");

  before(() => {
    fs.mkdirSync(outRoot, { recursive: true });
  });

  after(() => {
    fs.rmSync(outRoot, { recursive: true, force: true });
  });

  it("local/mock mode writes files without S3", async () => {
    await withEnv(
      {
        STORAGE_PROVIDER: "local",
        S3_ENDPOINT: undefined,
        S3_ACCESS_KEY: undefined,
        S3_SECRET_KEY: undefined,
      },
      async () => {
        const previousCwd = process.cwd();
        process.chdir(path.resolve("C:/Project/video/server"));
        try {
          const provider = new StorageProvider();
          const result = await provider.upload(Buffer.from("hello-m9"), "m9-storage/test.bin", "application/octet-stream");
          assert.equal(result.mode, "mock");
          assert.equal(result.provider, "local");
          assert.ok(fs.existsSync(result.url));
          assert.equal(fs.readFileSync(result.url, "utf8"), "hello-m9");
        } finally {
          process.chdir(previousCwd);
        }
      }
    );
  });

  it("real mode throws without S3 credentials", async () => {
    await withEnv(
      {
        STORAGE_PROVIDER: "real",
        S3_ENDPOINT: "your_endpoint",
        S3_ACCESS_KEY: "your_s3_access_key",
        S3_SECRET_KEY: "your_s3_secret_key",
      },
      async () => {
        const provider = new StorageProvider();
        await assert.rejects(
          () => provider.upload(Buffer.from("x"), "k.bin", "text/plain"),
          ProviderNotConfiguredError
        );
      }
    );
  });
});
