import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { loadRecentStockIds, rememberStockIds, recentStockIdsPath } from "./recentStockIds.js";

describe("recentStockIds", () => {
  it("persists and reloads a ring of photo ids", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recent-stock-"));
    try {
      rememberStockIds(["a", "b", "c"], { dataDir: dir, max: 4 });
      rememberStockIds(["b", "d"], { dataDir: dir, max: 4 });
      const ids = [...loadRecentStockIds({ dataDir: dir, max: 4 })];
      assert.ok(ids.includes("d"));
      assert.ok(ids.includes("b"));
      assert.ok(fs.existsSync(recentStockIdsPath(dir)));
      assert.ok(ids.length <= 4);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("tolerates corrupt file", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recent-stock-bad-"));
    try {
      fs.writeFileSync(recentStockIdsPath(dir), "{not-json", "utf8");
      assert.equal(loadRecentStockIds({ dataDir: dir }).size, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
