/**
 * Parseable assertions for M16 Docker artifacts (no daemon required).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(here, "..");
const videoRoot = path.resolve(serverRoot, "..");

function read(relFromVideo: string): string {
  return fs.readFileSync(path.join(videoRoot, relFromVideo), "utf8");
}

/** Drop full-line `#` comments so prose cannot trip install-hardening scans. */
function stripHashComments(src: string): string {
  return src
    .split(/\r?\n/)
    .map((line) => (line.trim().startsWith("#") ? "" : line))
    .join("\n");
}

describe("M16 Docker artifacts", () => {
  it("Dockerfile fails closed on install (no || true) and prefers real dist CMD", () => {
    const raw = read("server/Dockerfile");
    const df = stripHashComments(raw);
    assert.doesNotMatch(df, /\|\|\s*true/);
    assert.doesNotMatch(df, /npm\s+install\s+.*2>\/dev\/null/);
    assert.match(df, /FROM\s+node:22-slim/);
    assert.match(df, /ffmpeg/i);
    assert.match(df, /npm\s+ci/);
    assert.match(df, /tsconfig\.build\.json/);
    assert.match(df, /mkdir\s+-p\s+\/data\s+\/outputs\s+\/uploads/);
    assert.match(df, /CMD\s*\[\s*"node"\s*,\s*"dist\/index\.js"\s*\]/);
    assert.doesNotMatch(df, /nvidia|nvenc|cuda/i);
  });

  it("docker-compose keeps free_only default, healthcheck, server/ volumes, no GPU block", () => {
    const yml = read("docker-compose.yml");
    assert.match(yml, /COST_MODE=\$\{COST_MODE:-free_only\}/);
    assert.match(yml, /healthcheck:/);
    assert.match(yml, /\/health/);
    assert.match(yml, /\.\/server\/data:\/data/);
    assert.match(yml, /\.\/server\/outputs:\/outputs/);
    assert.match(yml, /\.\/server\/uploads:\/uploads/);
    assert.doesNotMatch(yml, /devices:|nvidia\.com\/gpu|runtime:\s*nvidia/i);
    assert.match(yml, /Hybrid|MO-DASHBOARD/i);
  });

  it("docker-compose keeps SQLite off the Windows bind mount (WAL -shm cannot mmap there)", () => {
    const yml = stripHashComments(read("docker-compose.yml"));
    const dbEnv = yml.match(/DATABASE_PATH=(\S+)/);
    assert.ok(dbEnv, "compose must set DATABASE_PATH");
    assert.doesNotMatch(dbEnv[1], /^\/data\//, "DATABASE_PATH must not live on the ./server/data bind mount");
    assert.match(dbEnv[1], /\/dbdata\//);
    assert.match(yml, /^\s*-\s*dbdata:\/dbdata\s*$/m);
    assert.match(yml, /^volumes:\s*\n(?:\s+\w+:\s*\n)*\s+dbdata:/m);
  });

  it(".dockerignore files exclude secrets, node_modules, dbs, and heavy FE artifacts", () => {
    for (const rel of [".dockerignore", "server/.dockerignore"]) {
      const body = read(rel);
      assert.match(body, /\.env/);
      assert.match(body, /node_modules/);
      assert.match(body, /\*\.db/);
    }
    const rootIgnore = read(".dockerignore");
    assert.match(rootIgnore, /dashboard\/\.next/);
    assert.match(rootIgnore, /\.git/);
  });

  it("smoke + sqlite backup/restore scripts exist", () => {
    for (const rel of [
      "scripts/docker-smoke.md",
      "scripts/docker-smoke.ps1",
      "scripts/backup-sqlite.ps1",
      "scripts/restore-sqlite.ps1",
    ]) {
      assert.ok(fs.existsSync(path.join(videoRoot, rel)), rel);
    }
    const restore = read("scripts/restore-sqlite.ps1");
    assert.match(restore, /\.bak/);
    assert.match(restore, /never overwrites|Never overwrite|preserved as/i);
  });

  it("tsconfig.build.json excludes tests for production image compile", () => {
    const cfg = JSON.parse(read("server/tsconfig.build.json")) as {
      exclude?: string[];
    };
    assert.ok(cfg.exclude?.some((e) => e.includes("*.test.ts")));
  });
});
