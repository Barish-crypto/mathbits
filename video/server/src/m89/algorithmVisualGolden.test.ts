import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { M87ExperienceComposerEngine } from "../m87/index.js";
import { buildSceneSimulationSnapshots } from "./sceneSimulationStates.js";
import { buildSceneMotionGraphics } from "./motionGraphics.js";
import { runVisualFrameQa } from "../m811/visualFrameQa.js";
import { getFFmpegCommand } from "../utils/platform.js";

/**
 * Golden: thuật toán cốt lõi phải kể chuyện bằng chuyển động chiếm khung
 * (Abigail 2026-12-14: hook đã có ở cover/caption, không chữ lớn giữa
 * khung, cần hình sinh động trực quan) — kể cả đường fallback không có
 * Python viral engine. Binary search: nửa bị loại rơi xuống, khung
 * [low..high] thu hẹp. Merge sort: thanh chia hai nửa rồi di chuyển về
 * đúng vị trí đã sắp xếp.
 */
async function renderTopic(topic: string): Promise<{ mp4: string; graphs: string[]; texts: string[] }> {
  const composer = new M87ExperienceComposerEngine();
  const exp = await composer.composeFromTopic({ topic });
  const snaps = buildSceneSimulationSnapshots(exp, exp.scenes.length);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "algo-visual-golden-"));
  const graphs: string[] = [];
  const texts: string[] = [];
  const parts: string[] = [];
  const sceneDur = 3;
  for (let i = 0; i < Math.min(3, exp.scenes.length); i++) {
    const { lavfiSource, vf, renderedTexts } = buildSceneMotionGraphics({
      experience: exp,
      scene: exp.scenes[i]!,
      sceneIndex: i,
      totalScenes: 3,
      sceneDurationSec: sceneDur,
      sceneStartOffsetSec: i * sceneDur,
      totalDurationSec: sceneDur * 3,
      width: 540,
      height: 960,
      fps: 24,
      metrics: snaps?.[i] ? Object.entries(snaps[i]!.outputs).map(([k, v]) => [k, String(v)]) : [["LEVEL", "CORE"]],
      simulationSnapshot: snaps?.[i],
    });
    graphs.push(vf);
    texts.push(...renderedTexts);
    const part = path.join(dir, `scene${i}.mp4`);
    execFileSync(
      getFFmpegCommand(),
      ["-hide_banner", "-y", "-f", "lavfi", "-i", lavfiSource, "-vf", vf,
       "-t", String(sceneDur), "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", part],
      { stdio: "pipe", timeout: 120_000 }
    );
    parts.push(part);
  }
  const list = path.join(dir, "list.txt");
  fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n"));
  const mp4 = path.join(dir, "joined.mp4");
  execFileSync(
    getFFmpegCommand(),
    ["-hide_banner", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", mp4],
    { stdio: "pipe", timeout: 60_000 }
  );
  return { mp4, graphs, texts };
}

describe("Algorithm visual golden — motion tells the story", () => {
  it("Binary Search fallback: eliminated half drops, range bracket shrinks, vivid QA passes", async () => {
    const { mp4, graphs, texts } = await renderTopic("Binary Search");
    assert.match(graphs[0]!, /floor\(52\*min\(1,max\(0,\(t-/, "eliminated cells must drop by time expression");
    assert.match(graphs[0]!, /sin\(t\*6\)/, "probe cell must pulse");
    assert.ok(!texts.some((t) => /TARGET = 31 \(|CHIA ĐỂ TRỊ \|/.test(t)), `no old centerpiece garbage: ${texts.join(" / ")}`);
    const qa = await runVisualFrameQa({ mp4Path: mp4, durationSec: 9, sceneCount: 3 });
    assert.equal(qa.placeholderMosaic, false);
    assert.equal(qa.motionDetected, true);
    assert.ok((qa.stageOccupancyFraction ?? 0) >= 0.06, `occupancy=${qa.stageOccupancyFraction}`);
  });

  it("Merge Sort fallback: bars split then travel to sorted slots, vivid QA passes", async () => {
    const { mp4, graphs, texts } = await renderTopic("Merge Sort");
    const joined = graphs.join("\n");
    assert.match(joined, /sin\(3\.14159\*min\(1,max\(0,\(t-|floor\(\d+\*min\(1,max\(0\.12,\(t-/, "bars must travel/grow into sorted slots");
    assert.ok(!texts.some((t) => /TARGET = 31 \(|CHIA ĐỂ TRỊ \|/.test(t)), `no old centerpiece garbage: ${texts.join(" / ")}`);
    const qa = await runVisualFrameQa({ mp4Path: mp4, durationSec: 9, sceneCount: 3 });
    assert.equal(qa.placeholderMosaic, false);
    assert.equal(qa.motionDetected, true);
    assert.ok((qa.stageOccupancyFraction ?? 0) >= 0.06, `occupancy=${qa.stageOccupancyFraction}`);
  });
});
