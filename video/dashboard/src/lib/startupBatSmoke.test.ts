/**
 * Pins MO-DASHBOARD.bat all-in-one starter rules (no network).
 * Mirrors video/scripts/check-startup-bats.ps1 intent.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const videoRoot = path.resolve(here, "../../..");
const batPath = path.join(videoRoot, "MO-DASHBOARD.bat");

describe("MO-DASHBOARD.bat all-in-one smoke", () => {
  it("documents CORS default aligned with FE :3002", () => {
    const indexTs = fs.readFileSync(
      path.join(videoRoot, "server", "src", "index.ts"),
      "utf8"
    );
    assert.match(indexTs, /127\.0\.0\.1:3002/);
    assert.doesNotMatch(indexTs, /return "http:\/\/127\.0\.0\.1:3001"/);
  });

  it("exists and encodes LAN FE/BE ports without hardcoded 192.168 IP", () => {
    assert.ok(fs.existsSync(batPath), batPath);
    const src = fs.readFileSync(batPath, "utf8");
    assert.match(src, /FE_PORT=3002/);
    assert.match(src, /BE_PORT=3000/);
    assert.match(src, /0\.0\.0\.0/);
    assert.match(src, /BACKEND_URL=/);
    assert.match(src, /BE_LAN/);
    assert.match(src, /Prefer LAN BACKEND_URL/);
    assert.match(src, /FORCE_FE_RESTART/);
    assert.match(src, /Freeing FE port|Ensuring FE port %FE_PORT% is free/);
    assert.match(src, /Get-NetTCPConnection -LocalPort %FE_PORT%/);
    assert.match(src, /\.epidemic_mcp_api_key/);
    assert.match(src, /EPIDEMIC_SOUND_MCP_API_KEY=/);
    assert.doesNotMatch(src, /MO-FE\.bat|MO-SERVER\.bat|MO-env\.bat/);
    assert.doesNotMatch(src, /set\s+"?BE_LAN=http:\/\/192\.168\.\d+\.\d+/i);
    assert.doesNotMatch(src, /192\.168\.\d+\.\d+/);
  });

  it("split starter bats stay retired", () => {
    for (const name of ["MO-FE.bat", "MO-SERVER.bat", "MO-env.bat"]) {
      assert.equal(fs.existsSync(path.join(videoRoot, name)), false, name);
    }
  });
});
