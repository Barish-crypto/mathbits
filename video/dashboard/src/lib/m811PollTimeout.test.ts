/**
 * Regression: poll job M8.11 phải có timeout. Thiếu AbortSignal thì một
 * fetch treo giữ pollInFlight=true mãi, dashboard đứng yên ở trạng thái
 * cũ và nút CREATE khóa theo dù job server đã xong/lỗi.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

describe("M8.11 job poll timeout", () => {
  it("pollJob fetch carries AbortSignal.timeout like status/create", () => {
    const src = fs.readFileSync(
      path.resolve(here, "../components/M811AutonomousCreator.tsx"),
      "utf8"
    );
    const pollStart = src.indexOf("const pollJob");
    assert.ok(pollStart >= 0, "pollJob not found");
    const pollBlock = src.slice(pollStart, pollStart + 1200);
    assert.match(pollBlock, /autonomous-creator\/jobs\//);
    assert.match(
      pollBlock,
      /signal:\s*AbortSignal\.timeout\(15000\)/,
      "poll fetch must time out so a hung request cannot wedge polling"
    );
  });
});
