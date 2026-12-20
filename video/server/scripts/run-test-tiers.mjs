#!/usr/bin/env node
// Two-tier test runner: light unit/contract tests in parallel, heavy
// render/smoke tests sequentially so FFmpeg jobs stop competing for CPU
// (the cause of parallel-load timeouts in the full suite).
// Usage:
//   node scripts/run-test-tiers.mjs --list   # print classification only
//   node scripts/run-test-tiers.mjs          # light tier, then heavy tier
//   node scripts/run-test-tiers.mjs --light  # light tier only
//   node scripts/run-test-tiers.mjs --heavy  # heavy tier only
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = path.join(serverRoot, "src");

// Files that shell out to FFmpeg/Python renderers or run whole CREATE jobs.
// Keep this list explicit: a file joins the heavy tier only with a measured
// reason, never to dodge a failing gate.
const HEAVY = new Set([
  "src/m811/m811.test.ts", // single-click zero-config + real 60s MP4 smoke
  "src/m811/singularitySmoke.test.ts", // real-job smoke (~110s alone)
  "src/m811/agentIntegration.test.ts", // full autonomous jobs
  "src/m89/m89.test.ts", // renderer exports
  "src/m811/masterCampaignBenchmark.test.ts",
  "src/m811/designPlanRender.test.ts",
  "src/m811/qaFrameContentFit.test.ts", // frame extraction via FFmpeg
  "src/m811/voiceLoudness.test.ts", // loudnorm passes via FFmpeg
]);

function discover(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...discover(full));
    else if (entry.name.endsWith(".test.ts")) {
      out.push(path.relative(serverRoot, full).split(path.sep).join("/"));
    }
  }
  return out.sort();
}

const all = discover(srcRoot);
const heavy = all.filter((f) => HEAVY.has(f));
const light = all.filter((f) => !HEAVY.has(f));
const missing = [...HEAVY].filter((f) => !all.includes(f));
if (missing.length) {
  console.error(`Heavy list references missing files: ${missing.join(", ")}`);
  process.exit(2);
}

const mode = process.argv[2] ?? "--all";

// --changed: only test files in directories touched by the working tree,
// for fast lane feedback. Full suite remains the merge gate.
if (mode === "--changed") {
  const git = spawnSync("git", ["status", "--porcelain"], {
    cwd: path.resolve(serverRoot, "../.."),
    encoding: "utf8",
  });
  const touchedDirs = new Set();
  const touchedTests = new Set();
  for (const line of (git.stdout ?? "").split("\n")) {
    const file = line.slice(3).trim().replace(/^"|"$/g, "");
    const marker = "video/server/";
    const idx = file.indexOf(marker);
    if (idx < 0) continue;
    const rel = file.slice(idx + marker.length);
    if (rel.endsWith(".test.ts")) touchedTests.add(rel);
    else if (rel.startsWith("src/")) touchedDirs.add(path.posix.dirname(rel));
  }
  // Narrow selection: touched tests, same-stem tests, and tests that
  // import a touched module. Directory-wide selection is too coarse
  // when many lanes touch src/m811 at once (105 files measured).
  const touchedStems = new Set();
  for (const line of (git.stdout ?? "").split("\n")) {
    const file = line.slice(3).trim().replace(/^"|"$/g, "");
    const marker = "video/server/";
    const idx = file.indexOf(marker);
    if (idx < 0) continue;
    const rel = file.slice(idx + marker.length);
    if (rel.startsWith("src/") && !rel.endsWith(".test.ts")) {
      touchedStems.add(rel.replace(/\.(ts|py|mts|mjs)$/, ""));
    }
  }
  const selected = all.filter((f) => {
    if (touchedTests.has(f)) return true;
    const stem = f.replace(/\.test\.ts$/, "");
    if (touchedStems.has(stem)) return true;
    try {
      const body = fs.readFileSync(path.join(serverRoot, f), "utf8");
      for (const s of touchedStems) {
        const base = path.posix.basename(s);
        if (body.includes(`/${base}.js`) || body.includes(`/${base}"`) || body.includes(`/${base}'`)) return true;
      }
    } catch { /* unreadable test file: skip */ }
    return false;
  });
  console.log(`changed-scope: ${selected.length} test files`);
  for (const f of selected) console.log(`  ${HEAVY.has(f) ? "heavy" : "light"} ${f}`);
  if (process.argv[3] === "--list") process.exit(0);
  const selLight = selected.filter((f) => !HEAVY.has(f));
  const selHeavy = selected.filter((f) => HEAVY.has(f));
  let c = runTier("changed-light", selLight, 4);
  if (c === 0) c = runTier("changed-heavy", selHeavy, 1);
  process.exit(c);
}
if (mode === "--list") {
  console.log(`light: ${light.length} files (parallel)`);
  console.log(`heavy: ${heavy.length} files (sequential)`);
  for (const f of heavy) console.log(`  heavy ${f}`);
  process.exit(0);
}

function runTier(name, files, concurrency) {
  if (!files.length) return 0;
  const started = Date.now();
  console.log(`\n=== ${name}: ${files.length} files, concurrency ${concurrency} ===`);
  const res = spawnSync(
    "npx",
    ["tsx", "--test", `--test-concurrency=${concurrency}`, ...files],
    { cwd: serverRoot, stdio: "inherit", shell: process.platform === "win32" },
  );
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`=== ${name} finished in ${secs}s (exit ${res.status ?? "signal"}) ===`);
  return res.status ?? 1;
}

let code = 0;
if (mode === "--all" || mode === "--light") {
  code = runTier("light", light, Math.max(2, Math.min(4, (await import("node:os")).cpus().length)));
}
if (code === 0 && (mode === "--all" || mode === "--heavy")) {
  code = runTier("heavy", heavy, 1);
}
process.exit(code);
