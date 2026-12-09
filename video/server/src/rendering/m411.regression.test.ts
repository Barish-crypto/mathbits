import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertProfileBitrateFloor,
  encodeProfileFor,
  ffmpegEncodeArgs,
  PROFILE_VERTICAL_1080p30,
} from "./encodeProfiles.js";
import {
  aggregateM41Status,
  buildM41QualityReport,
  checkAvSyncSkew,
  type M41Check,
} from "./m41QualityGate.js";
import { detectAlgorithmVizKind, buildGraphBoardSvg } from "../direction/algorithmViz.js";
import { runSimulation } from "../layers/simulationEngine/sims.js";

describe("M4.1.1 encode / QC regressions", () => {
  it("does not pass CRF alongside constrained -b:v", () => {
    const args = ffmpegEncodeArgs(encodeProfileFor("vertical_9x16"));
    assert.ok(args.includes("-b:v"));
    assert.ok(args.includes("2.5M"));
    assert.ok(!args.includes("-crf"));
    assert.ok(args.includes("-ar"));
    assert.ok(args.includes("48000"));
  });

  it("bitrate floor rejects below 350 and accepts exact floor", () => {
    assert.equal(PROFILE_VERTICAL_1080p30.minVideoBitrateKbps, 350);
    assert.equal(assertProfileBitrateFloor(349, PROFILE_VERTICAL_1080p30).ok, false);
    assert.equal(assertProfileBitrateFloor(350, PROFILE_VERTICAL_1080p30).ok, true);
    assert.equal(assertProfileBitrateFloor(200, PROFILE_VERTICAL_1080p30).ok, false);
  });

  it("human NOT_VERIFIED keeps overall NOT_VERIFIED without failing automatedOk", () => {
    const checks: M41Check[] = [
      {
        id: "resolution",
        category: "technical",
        status: "PASS",
        detail: "1080x1920",
        automated: true,
      },
      {
        id: "mobile_typography_human",
        category: "human",
        status: "NOT_VERIFIED",
        detail: "inspect frames",
        automated: false,
      },
    ];
    assert.equal(aggregateM41Status(checks), "NOT_VERIFIED");
    const report = buildM41QualityReport({ jobId: "m411", outputPath: null, checks });
    assert.equal(report.overall, "NOT_VERIFIED");
    assert.equal(report.automatedOk, true);
  });

  it("AV sync still warns above 1.5s skew (threshold not weakened)", () => {
    assert.equal(checkAvSyncSkew(55, 53.5).status, "PASS");
    assert.equal(checkAvSyncSkew(55, 53).status, "WARNING");
  });
});

describe("M4.1.1 graph routing / frontier regressions", () => {
  it("BFS/DFS topics with queue/stack words still route to graph (not stack_queue)", () => {
    assert.equal(
      detectAlgorithmVizKind("BFS vs DFS — FIFO hàng đợi và LIFO ngăn xếp", "general"),
      "graph"
    );
    assert.equal(
      detectAlgorithmVizKind("BFS dùng hàng đợi FIFO và stack frontier", "data-structures"),
      "graph"
    );
    assert.equal(detectAlgorithmVizKind("Stack vs Queue cơ bản", "data-structures"), "stack_queue");
  });

  it("graph SVG frontier strip labels QUEUE FIFO vs STACK LIFO from algoName", () => {
    const base = {
      index: 0,
      label: "step",
      array: [1, 1, 1, 1, 1],
      highlight: [0],
      frontier: [0, 1],
      title: "demo",
      layout: "graph" as const,
      status: "đã thăm 0/5",
      caption: "frontier",
      codeLine: 2,
    };
    const bfs = buildGraphBoardSvg(1080, 1920, { ...base, algoName: "BFS" });
    const dfs = buildGraphBoardSvg(1080, 1920, { ...base, algoName: "DFS" });
    assert.match(bfs, /QUEUE FIFO/);
    assert.ok(!bfs.includes("STACK LIFO"));
    assert.match(dfs, /STACK LIFO/);
    assert.ok(!dfs.includes("QUEUE FIFO"));
  });

  it("sim-bfs-dfs-v3 keeps unique keys and both BFS and DFS frames", () => {
    const sim = runSimulation("graph", {
      shotCount: 36,
      topic: "BFS vs DFS — FIFO hàng đợi và LIFO ngăn xếp",
    });
    assert.match(sim.simId, /bfs-dfs-v3/);
    const keys = sim.frames.map(
      (f) => `${f.algoName}|${f.status}|${f.caption}|${(f.highlight || []).join(",")}`
    );
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(sim.frames.some((f) => f.algoName === "BFS"));
    assert.ok(sim.frames.some((f) => f.algoName === "DFS"));
    assert.ok(sim.frames.some((f) => (f.frontier || []).length > 0));
  });
});
