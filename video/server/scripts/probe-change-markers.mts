/** Render one Merge Sort swap/merge frame with DOI markers for Gate 6 evidence. */
import fs from "node:fs";
import path from "node:path";
import { mergeSortSteps, renderArrayBarsPng } from "../src/direction/algorithmViz.js";

const outDir = path.resolve("data/_viz_probe/change_markers");
fs.mkdirSync(outDir, { recursive: true });
const frames = mergeSortSteps();
const target =
  frames.find((f) => f.label === "merge_done" && (f.changed || []).length > 0) ||
  frames.find((f) => (f.changed || []).length > 0) ||
  frames[Math.min(5, frames.length - 1)]!;
const png = path.join(outDir, `merge_doi_${target.label}.png`);
await renderArrayBarsPng(png, target, { width: 1080, height: 1920, kind: "merge_sort" });
console.log(
  JSON.stringify(
    {
      label: target.label,
      changed: target.changed,
      array: target.array,
      png,
      bytes: fs.statSync(png).size,
    },
    null,
    2
  )
);
