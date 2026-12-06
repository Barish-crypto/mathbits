import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const videoRoot = path.resolve(here, "../..");

function stripDockerComments(src: string): string {
  return src
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim();
      if (t.startsWith("#")) return "";
      // YAML/Dockerfile inline: drop trailing # comments for simple scans
      const hash = line.indexOf(" #");
      return hash >= 0 ? line.slice(0, hash) : line;
    })
    .join("\n");
}

describe("docker hardening (M16)", () => {
  it("Dockerfile must not swallow npm install failures", () => {
    const raw = fs.readFileSync(path.join(here, "../Dockerfile"), "utf8");
    const df = stripDockerComments(raw);
    assert.equal(/\|\|\s*true/.test(df), false);
    assert.match(df, /npm (ci|install)/);
    assert.ok(/npm run build|npx tsc/.test(df), "must compile TypeScript");
    assert.match(df, /dist\/index\.js/);
  });

  it(".dockerignore excludes secrets and databases", () => {
    const rootIgnore = fs.readFileSync(path.join(videoRoot, ".dockerignore"), "utf8");
    assert.match(rootIgnore, /\.env/);
    assert.match(rootIgnore, /\*\.db/);
    assert.match(rootIgnore, /node_modules/);
    const serverIgnorePath = path.join(here, "../.dockerignore");
    if (fs.existsSync(serverIgnorePath)) {
      const s = fs.readFileSync(serverIgnorePath, "utf8");
      assert.match(s, /\.env|\*\.db|node_modules/);
    }
  });

  it("compose has healthcheck and no GPU device wiring", () => {
    const raw = fs.readFileSync(path.join(videoRoot, "docker-compose.yml"), "utf8");
    const yml = stripDockerComments(raw);
    assert.match(yml, /healthcheck:/i);
    // Comments may mention nvidia as "NOT wired" — only fail on real device claims
    assert.equal(/\bgpus\s*:/i.test(yml), false);
    assert.equal(/runtime:\s*nvidia/i.test(yml), false);
    assert.equal(/device_requests:/i.test(yml), false);
    assert.match(yml, /COST_MODE/);
  });
});
