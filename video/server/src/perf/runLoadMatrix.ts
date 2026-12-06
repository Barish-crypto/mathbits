/**
 * CLI: npx tsx src/perf/runLoadMatrix.ts
 * Writes JSON under data/m17_baseline/ and prints a table.
 */
import fs from "node:fs";
import path from "node:path";
import { formatLoadReport, runM17LoadMatrix } from "./loadHarness.js";

async function main(): Promise<void> {
  const outDir = path.resolve("data/m17_baseline/load_matrix");
  const report = await runM17LoadMatrix({ outDir });
  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, `report_${Date.now()}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  console.log(formatLoadReport(report));
  console.log(`wrote ${jsonPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
