import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseFetchJson } from "./parseFetchJson.js";

function fakeRes(status: number, body: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  } as Response;
}

describe("parseFetchJson", () => {
  it("parses JSON body", async () => {
    const out = await parseFetchJson<{ a: number }>(fakeRes(200, '{"a":1}'));
    assert.equal(out.ok, true);
    assert.equal(out.data.a, 1);
    assert.equal(out.a, 1);
  });

  it("throws with raw text when not JSON", async () => {
    await assert.rejects(
      () => parseFetchJson(fakeRes(502, "<html>bad gateway</html>")),
      /bad gateway|html/i
    );
  });

  it("empty body becomes {} with ok from status", async () => {
    const out = await parseFetchJson(fakeRes(204, ""));
    assert.equal(out.ok, true);
    assert.deepEqual(out.data, {});
    const err = await parseFetchJson(fakeRes(500, ""));
    assert.equal(err.ok, false);
    assert.deepEqual(err.data, {});
  });
});
