/**
 * Timeout render/ffmpeg đồng bộ sàn 900s: Birthday 42s từng nhận đúng
 * 420s (42 x 10s) và ffmpeg bị giết giữa render tốt khi máy bận
 * (job m811_job_1797745195927_48f7a0). Lỗi timeout phải giữ stderr.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveExportTimeoutMs } from "./videoExporter.js";
import { DEFAULT_EXPORT_TIMEOUT_MS } from "./security.js";
import { trackedExecFile } from "../utils/trackedExec.js";

describe("export render timeout", () => {
  it("sàn 900s cho video ngắn, gồm Birthday 42s", () => {
    assert.equal(DEFAULT_EXPORT_TIMEOUT_MS, 900_000);
    assert.equal(resolveExportTimeoutMs(42), 900_000);
    assert.equal(resolveExportTimeoutMs(90), 900_000);
    assert.equal(resolveExportTimeoutMs(0), 900_000);
  });

  it("scale theo duration khi dài hơn 90s, trần 30 phút", () => {
    assert.equal(resolveExportTimeoutMs(120), 1_200_000);
    assert.equal(resolveExportTimeoutMs(600), 1_800_000);
  });

  it("explicit timeoutMs hợp lệ vẫn thắng, giá trị hỏng rơi về sàn", () => {
    assert.equal(resolveExportTimeoutMs(42, 120_000), 120_000);
    assert.equal(resolveExportTimeoutMs(42, 0), 900_000);
    assert.equal(resolveExportTimeoutMs(42, Number.NaN), 900_000);
  });

  it("lỗi timeout của trackedExecFile giữ đuôi stderr", async () => {
    await assert.rejects(
      trackedExecFile(
        process.execPath,
        [
          "-e",
          "require('node:fs').writeSync(2, 'ffmpeg-progress-marker\\n'); setTimeout(() => {}, 30000)",
        ],
        { timeout: 5_000 }
      ),
      (err: Error & { code?: string; stderr?: string }) => {
        assert.match(err.message, /Command timed out after 5000ms/);
        assert.match(err.message, /ffmpeg-progress-marker/);
        assert.equal(err.code, "ETIMEDOUT");
        assert.match(err.stderr ?? "", /ffmpeg-progress-marker/);
        return true;
      }
    );
  });
});
