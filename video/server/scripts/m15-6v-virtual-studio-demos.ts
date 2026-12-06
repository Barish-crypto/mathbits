/**
 * M15.6V — produce 5 Virtual Studio demos; require ≥2 ffprobe-valid MP4s.
 * $0 · local only · no push/deploy.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { produceViaVirtualStudio } from "../src/virtualProduction/pipelineHook.js";
import { assertNoThirteenthAgent } from "../src/virtualProduction/agentMapping.js";
import type { RenderMode } from "../src/virtualProduction/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEMO_ROOT = path.resolve(__dirname, "../outputs/virtual_studio/demos");

const DEMOS: Array<{
  id: string;
  topic: string;
  mode: RenderMode;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  useFreeLlm: boolean;
}> = [
  {
    id: "demo1-25d-hook",
    topic: "Virtual studio hook — faceless brand",
    mode: "2.5d",
    durationSec: 3,
    width: 540,
    height: 960,
    fps: 24,
    useFreeLlm: false,
  },
  {
    id: "demo2-25d-orbit-feel",
    topic: "Parallax product reveal",
    mode: "2.5d",
    durationSec: 4,
    width: 540,
    height: 960,
    fps: 24,
    useFreeLlm: false,
  },
  {
    id: "demo3-true3d-set",
    topic: "True3D abstract set",
    mode: "true3d",
    durationSec: 2,
    width: 360,
    height: 640,
    fps: 24,
    useFreeLlm: false,
  },
  {
    id: "demo4-true3d-crane",
    topic: "True3D crane move",
    mode: "true3d",
    durationSec: 2,
    width: 360,
    height: 640,
    fps: 24,
    useFreeLlm: false,
  },
  {
    id: "demo5-25d-freellm-or-fallback",
    topic: "CameraPlan FreeLLM or fallback",
    mode: "2.5d",
    durationSec: 3,
    width: 540,
    height: 960,
    fps: 24,
    useFreeLlm: true,
  },
];

async function main() {
  assertNoThirteenthAgent();
  fs.mkdirSync(DEMO_ROOT, { recursive: true });
  const rows: Array<Record<string, unknown>> = [];
  let probedOk = 0;

  for (const d of DEMOS) {
    console.log(`\n=== ${d.id} (${d.mode}, ${d.durationSec}s) ===`);
    const started = Date.now();
    try {
      const out = await produceViaVirtualStudio({
        topic: d.topic,
        mode: d.mode,
        durationSec: d.durationSec,
        width: d.width,
        height: d.height,
        fps: d.fps,
        useFreeLlm: d.useFreeLlm,
        jobId: d.id,
      });
      const dest = path.join(DEMO_ROOT, `${d.id}.mp4`);
      fs.copyFileSync(out.result.outputPath, dest);
      const meta = {
        id: d.id,
        ok: true,
        mode: d.mode,
        outputPath: dest,
        ffprobeDurationSec: out.result.ffprobeDurationSec,
        frameCount: out.result.frameCount,
        planSource: out.result.plan.source,
        mappedAgent: "VideoGeneratorAgent",
        ms: Date.now() - started,
      };
      if (out.result.ffprobeDurationSec != null && out.result.ffprobeDurationSec > 0.5) {
        probedOk += 1;
      }
      rows.push(meta);
      console.log(JSON.stringify(meta));
    } catch (e) {
      const meta = {
        id: d.id,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
        ms: Date.now() - started,
      };
      rows.push(meta);
      console.error(JSON.stringify(meta));
    }
  }

  const summary = {
    total: DEMOS.length,
    ok: rows.filter((r) => r.ok).length,
    ffprobeOk: probedOk,
    agentCountAssert: 12,
    demoRoot: DEMO_ROOT,
    rows,
  };
  fs.writeFileSync(path.join(DEMO_ROOT, "SUMMARY.json"), JSON.stringify(summary, null, 2));
  console.log("\nSUMMARY", JSON.stringify(summary, null, 2));

  if (summary.ok < 5) {
    console.error(`PARTIAL: only ${summary.ok}/5 demos produced`);
    process.exitCode = 2;
  } else if (probedOk < 2) {
    console.error(`PARTIAL: only ${probedOk}/2+ ffprobe MP4s`);
    process.exitCode = 2;
  } else {
    console.log(`COMPLETE demos: ${summary.ok}/5 with ffprobeOk=${probedOk}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
