import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertResourcesForRender,
  checkDiskSpace,
  checkMemory,
  getResourceSnapshot,
  getResourceThresholds,
  isResourcePreflightEnabled,
  type DiskCheck,
  type MemoryCheck,
} from "./resourcePreflight.js";

describe("resourcePreflight", () => {
  it("isResourcePreflightEnabled respects RESOURCE_PREFLIGHT=0", () => {
    assert.equal(isResourcePreflightEnabled({}), true);
    assert.equal(isResourcePreflightEnabled({ RESOURCE_PREFLIGHT: "0" }), false);
    assert.equal(isResourcePreflightEnabled({ RESOURCE_PREFLIGHT: "false" }), false);
    assert.equal(isResourcePreflightEnabled({ RESOURCE_PREFLIGHT: "1" }), true);
  });

  it("getResourceThresholds defaults and coerces env", () => {
    assert.deepEqual(getResourceThresholds({}), {
      minFreeDiskMb: 1024,
      maxRssMb: 0,
      memoryFailClosed: false,
    });
    assert.equal(getResourceThresholds({ MIN_FREE_DISK_MB: "2048" }).minFreeDiskMb, 2048);
    assert.equal(getResourceThresholds({ MAX_RSS_MB: "512" }).maxRssMb, 512);
    assert.equal(getResourceThresholds({ MAX_RSS_MB: "0" }).maxRssMb, 0);
    assert.equal(
      getResourceThresholds({ MEMORY_FAIL_CLOSED: "1" }).memoryFailClosed,
      true
    );
  });

  it("checkDiskSpace returns a reading or an explicit skip reason", () => {
    const disk = checkDiskSpace(process.cwd());
    assert.ok(typeof disk.path === "string" && disk.path.length > 0);
    if (disk.freeMb != null) {
      assert.ok(Number.isFinite(disk.freeMb) && disk.freeMb >= 0);
      assert.ok(disk.freeBytes != null && disk.freeBytes >= 0);
      assert.ok(["statfs", "powershell", "wmic"].includes(disk.source));
    } else {
      assert.equal(disk.source, "skipped");
      assert.ok(typeof disk.reason === "string" && disk.reason.length > 0);
    }
  });

  it("checkMemory reports real RSS/freemem/totalmem", () => {
    const mem = checkMemory();
    assert.ok(mem.rssBytes > 0);
    assert.ok(mem.totalBytes > 0);
    assert.ok(mem.freeBytes >= 0);
    assert.ok(mem.rssMb > 0);
  });

  it("getResourceSnapshot exposes ops fields without inventing GPU", () => {
    const snap = getResourceSnapshot(process.cwd());
    assert.ok(snap.freemem >= 0);
    assert.ok(snap.totalmem > 0);
    assert.ok(snap.rss > 0);
    assert.ok(typeof snap.uptime === "number" && snap.uptime >= 0);
    assert.match(snap.node, /^v\d+/);
    assert.ok(snap.gpuClaim === "unproven" || snap.gpuClaim === "cpu-only");
    assert.equal(typeof snap.preflightEnabled, "boolean");
  });

  it("assertResourcesForRender no-ops when RESOURCE_PREFLIGHT=0", () => {
    assert.doesNotThrow(() =>
      assertResourcesForRender(process.cwd(), {
        env: { RESOURCE_PREFLIGHT: "0", MIN_FREE_DISK_MB: "999999999" },
        checkDisk: (): DiskCheck => ({
          ok: false,
          path: "/tmp",
          freeMb: 1,
          freeBytes: 1024 * 1024,
          source: "statfs",
        }),
      })
    );
  });

  it("assertResourcesForRender fail-closed when disk below MIN_FREE_DISK_MB", () => {
    assert.throws(
      () =>
        assertResourcesForRender(process.cwd(), {
          env: { MIN_FREE_DISK_MB: "4096", RESOURCE_PREFLIGHT: "1" },
          checkDisk: (): DiskCheck => ({
            ok: true,
            path: "C:\\mock",
            freeMb: 100,
            freeBytes: 100 * 1024 * 1024,
            source: "statfs",
          }),
        }),
      /Insufficient disk space for render/
    );
  });

  it("assertResourcesForRender does not throw when freeMb unknown (skipped)", () => {
    assert.doesNotThrow(() =>
      assertResourcesForRender(process.cwd(), {
        env: { MIN_FREE_DISK_MB: "999999", RESOURCE_PREFLIGHT: "1" },
        checkDisk: (): DiskCheck => ({
          ok: true,
          path: "C:\\mock",
          freeMb: null,
          freeBytes: null,
          source: "skipped",
          reason: "probe unavailable",
        }),
      })
    );
  });

  it("assertResourcesForRender memory warn-only by default when MAX_RSS_MB exceeded", () => {
    assert.doesNotThrow(() =>
      assertResourcesForRender(process.cwd(), {
        env: {
          RESOURCE_PREFLIGHT: "1",
          MAX_RSS_MB: "64",
          MEMORY_FAIL_CLOSED: "0",
          MIN_FREE_DISK_MB: "1",
        },
        checkDisk: (): DiskCheck => ({
          ok: true,
          path: "C:\\mock",
          freeMb: 10_000,
          freeBytes: 10_000 * 1024 * 1024,
          source: "statfs",
        }),
        checkMem: (): MemoryCheck => ({
          ok: true,
          rssMb: 512,
          rssBytes: 512 * 1024 * 1024,
          freeMb: 2048,
          freeBytes: 2048 * 1024 * 1024,
          totalMb: 8192,
          totalBytes: 8192 * 1024 * 1024,
        }),
      })
    );
  });

  it("assertResourcesForRender memory fail-closed when MEMORY_FAIL_CLOSED=1", () => {
    assert.throws(
      () =>
        assertResourcesForRender(process.cwd(), {
          env: {
            RESOURCE_PREFLIGHT: "1",
            MAX_RSS_MB: "64",
            MEMORY_FAIL_CLOSED: "1",
            MIN_FREE_DISK_MB: "1",
          },
          checkDisk: (): DiskCheck => ({
            ok: true,
            path: "C:\\mock",
            freeMb: 10_000,
            freeBytes: 10_000 * 1024 * 1024,
            source: "statfs",
          }),
          checkMem: (): MemoryCheck => ({
            ok: true,
            rssMb: 512,
            rssBytes: 512 * 1024 * 1024,
            freeMb: 2048,
            freeBytes: 2048 * 1024 * 1024,
            totalMb: 8192,
            totalBytes: 8192 * 1024 * 1024,
          }),
        }),
      /Insufficient memory for render/
    );
  });

  it("MAX_RSS_MB=0 disables memory threshold entirely", () => {
    assert.doesNotThrow(() =>
      assertResourcesForRender(process.cwd(), {
        env: {
          RESOURCE_PREFLIGHT: "1",
          MAX_RSS_MB: "0",
          MEMORY_FAIL_CLOSED: "1",
          MIN_FREE_DISK_MB: "1",
        },
        checkDisk: (): DiskCheck => ({
          ok: true,
          path: "C:\\mock",
          freeMb: 10_000,
          freeBytes: 10_000 * 1024 * 1024,
          source: "statfs",
        }),
        checkMem: (): MemoryCheck => ({
          ok: true,
          rssMb: 99999,
          rssBytes: 99999 * 1024 * 1024,
          freeMb: 1,
          freeBytes: 1024 * 1024,
          totalMb: 8192,
          totalBytes: 8192 * 1024 * 1024,
        }),
      })
    );
  });
});
