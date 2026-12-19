/**
 * Guard: server display strings must stay verbatim — no keyword-replacement
 * injection.
 *
 * A past "honesty" sweep rewrote server copy by prefixing labels with
 * "Valid 9:16 CREATE" / "CREATE <noun>" / "Valid/Invalid CREATE" (e.g.
 * honestLabel read "Valid 9:16 CREATE local revenue ledger", job history
 * "Valid 9:16 CREATE completed ...", OpenAPI summaries "Valid 9:16 CREATE
 * M8.8 quality gate" with "CREATE validation" sprinkled after). The
 * dashboard renders these strings verbatim (honestLabel, job
 * detail/history, warnings, post_ready), so the injection must not
 * reappear anywhere in server source.
 *
 * CREATE itself stays legal as the button/flow/job name ("press CREATE",
 * "CREATE job", "CREATE lock", "CREATE is paused") and in the fixed
 * internal names CREATE baseline/suite/spine/plan/stage timeout. SQL
 * CREATE TABLE/INDEX is obviously exempt.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { M69_V1_ROUTE_CATALOG } from "./m69/openapi.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = here;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.ts$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
      out.push(full);
    }
  }
  return out;
}

// Following words that keep CREATE as a flow/job/button name (or SQL),
// not an injected label prefix.
const ALLOWED_AFTER_CREATE = new Set([
  "job",
  "jobs",
  "lock",
  "button",
  "flow",
  "baseline",
  "suite",
  "spine",
  "plan",
  "stage",
  "is",
  "stays",
  "for",
  "TABLE",
  "INDEX",
]);

describe("server labels are verbatim (no keyword-replacement injection)", () => {
  it("server source contains no injected CREATE label phrasing", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(srcRoot)) {
      const rel = path.relative(srcRoot, file);
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (/Valid 9:16 CREATE/.test(line)) {
          offenders.push(`${rel}:${idx + 1}: injected 'Valid 9:16 CREATE'`);
        }
        if (/\b(?:Valid|Invalid) CREATE\b/.test(line)) {
          offenders.push(`${rel}:${idx + 1}: injected 'Valid/Invalid CREATE'`);
        }
        // CREATE <noun> only counts in code/string lines; full-line
        // comments may still describe the CREATE flow attributively.
        const trimmed = line.trimStart();
        if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
          return;
        }
        for (const m of line.matchAll(/(?<![A-Za-z0-9_])CREATE ([A-Za-z][A-Za-z0-9_-]*)/g)) {
          if (!ALLOWED_AFTER_CREATE.has(m[1]!)) {
            offenders.push(
              `${rel}:${idx + 1}: CREATE prefixed onto plain noun '${m[1]}'`
            );
          }
        }
      });
    }
    assert.deepEqual(offenders, []);
  });

  it("singularity config honestLabel is plain (dashboard renders it verbatim)", () => {
    const configPath = path.resolve(
      here,
      "..",
      "..",
      ".evolution",
      "singularity",
      "config.json"
    );
    if (!fs.existsSync(configPath)) return;
    const cfg = JSON.parse(fs.readFileSync(configPath, "utf8")) as {
      honestLabel?: string;
    };
    assert.doesNotMatch(cfg.honestLabel ?? "", /Valid 9:16 CREATE|Valid CREATE|Invalid CREATE/);
  });

  it("OpenAPI summaries are plain, CREATE kept only as job/lock name", () => {
    for (const route of M69_V1_ROUTE_CATALOG) {
      assert.doesNotMatch(route.summary, /Valid 9:16 CREATE/);
      assert.doesNotMatch(route.summary, /\b(?:Valid|Invalid) CREATE\b/);
    }
    const status = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "GET" && r.path === "/api/v1/autonomous-creator/status"
    );
    assert.match(status?.summary ?? "", /Get status: active CREATE job/);
    assert.match(status?.summary ?? "", /Recent gallery/);
    const download = M69_V1_ROUTE_CATALOG.find(
      (r) =>
        r.method === "GET" && r.path === "/api/v1/autonomous-creator/jobs/{id}/download"
    );
    assert.match(download?.summary ?? "", /invalid artifacts as not downloadable/);
  });
});
