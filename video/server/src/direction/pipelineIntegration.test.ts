import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getFFmpegCommand } from "../utils/platform.js";
import { resolveShotAssets } from "./shotAssets.js";
import type { StockCandidate } from "../providers/adapters/stockCandidate.js";
import {
  applyRenderedClasses,
  cinematicDirectorEnabled,
  cinematicQaCheck,
  makeShotFallback,
  planCinematicProduction,
  runCinematicQaLoop,
  sceneResultsFromShots,
} from "./pipelineIntegration.js";
import { directSequence } from "./director.js";
import type { CinematicQaReport, CreativeBrief, DirectedSequence, ShotSpec } from "./types.js";

const brief: CreativeBrief = {
  topic: "Tại sao cafe mang đi 'rẻ' lại đắt hơn bạn nghĩ",
  language: "vi",
  durationSec: 15,
  spokenText:
    "Cafe mang đi mỗi ngày trông rẻ. Thực tế, chi phí bao bì nhựa, nắp và giấy gói đều được tính vào giá. " +
    "Bạn có thể giảm chi phí bằng cách mang bình cá nhân. Lưu lại để xem lại.",
};

let tmp = "";
const images: string[] = [];

function makeImage(file: string, source: string, size: string): void {
  const lavfi = source.startsWith("testsrc") ? `${source}=s=${size}:d=1` : `color=c=${source}:s=${size}:d=1`;
  execFileSync(getFFmpegCommand(), ["-y", "-v", "error", "-f", "lavfi", "-i", lavfi, "-frames:v", "1", file]);
}

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m301-integ-"));
  const specs: Array<[string, string]> = [
    ["testsrc", "720x1280"],
    ["testsrc2", "720x1280"],
    ["red", "640x1136"],
    ["blue", "600x1066"],
  ];
  specs.forEach(([c, s], i) => {
    const f = path.join(tmp, `src_${i}.png`);
    makeImage(f, c, s);
    images.push(f);
  });
});

after(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

function fakeReport(
  seq: DirectedSequence,
  fails: Array<{ id: string; shotId: string; component: "camera" | "asset" }>
): CinematicQaReport {
  return {
    videoPath: "x.mp4",
    analyzedAt: new Date().toISOString(),
    methods: ["fake"],
    limitations: [],
    technical: { width: 1080, height: 1920, fps: 30, durationSec: seq.totalSec, videoCodec: "h264", audioCodec: "aac", hasAudio: true },
    metrics: {
      blackSegments: 0,
      frozenSegments: fails.length,
      frozenSec: fails.length,
      detectedCuts: seq.shots.length - 1,
      plannedShots: seq.shots.length,
      distinctShotVisuals: seq.shots.length,
      meanMotion: 1,
      motionPerShot: [],
      colorConsistency: 1,
      shotDurationCv: 0.2,
      alignmentMean: 0.5,
      motionClassCounts: {} as CinematicQaReport["metrics"]["motionClassCounts"],
    },
    findings: fails.map((f) => ({ ...f, category: "cinematic" as const, severity: "fail" as const, message: f.id, evidence: [] })),
    passed: fails.length === 0,
  };
}

describe("cinematicDirectorEnabled", () => {
  it("is on by default and off only when explicitly disabled", () => {
    assert.equal(cinematicDirectorEnabled({}), true);
    assert.equal(cinematicDirectorEnabled({ CINEMATIC_DIRECTOR: "1" }), true);
    for (const v of ["0", "false", "OFF", "legacy"]) assert.equal(cinematicDirectorEnabled({ CINEMATIC_DIRECTOR: v }), false);
  });
});

describe("planCinematicProduction", () => {
  it("directs, retrieves one relevant asset per shot and writes shot_plan.json", async () => {
    const workDir = path.join(tmp, "job-a");
    let n = 0;
    const pixabay = async (query: string): Promise<StockCandidate[]> => {
      const q = query.toLowerCase();
      const tags = /coffee|cafe|cup/.test(q)
        ? "coffee, takeaway, paper cup, woman, hand, street"
        : /money|price|cost|wallet|bill/.test(q)
          ? "money, cash, wallet, price tag, receipt"
          : /bottle|tumbler|reusable/.test(q)
            ? "reusable bottle, tumbler, person, hand"
            : "person, woman, phone, notes, smartphone, curious";
      return Array.from({ length: 3 }, (_, i) => ({
        provider: "pixabay" as const,
        photoId: `${++n}`,
        metadataText: tags,
        width: 1080,
        height: 1920,
        downloadUrl: `https://example.invalid/${n}.jpg`,
        sourceUrl: "",
        author: "",
        authorUrl: "",
        license: "Pixabay",
        licenseUrl: "",
        query,
        rank: i,
      }));
    };
    let k = 0;
    const download = async (_c: StockCandidate, outPath: string) => {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.copyFileSync(images[k++ % images.length], outPath);
      return { localPath: outPath, bytes: fs.statSync(outPath).size };
    };
    const res = await planCinematicProduction({
      brief,
      jobId: "job-a",
      workDir,
      rememberIds: false,
      resolveAssets: (inp) => resolveShotAssets({ ...inp, skipStock: false, search: { pixabay }, download }),
    });
    const seq = res.sequence;
    assert.equal(seq.version, "m30.1");
    assert.ok(seq.shots.length >= 3, `shots ${seq.shots.length}`);
    assert.ok(Math.abs(seq.totalSec - 15) < 0.05, `total ${seq.totalSec}`);
    for (const s of seq.shots) {
      assert.ok(s.visualAssets.length >= 1, `${s.shotId} has an asset`);
      assert.ok(s.alignment, `${s.shotId} has alignment`);
      assert.ok(s.camera, `${s.shotId} has a compiled camera`);
      assert.notEqual(s.camera?.motionClass, "true_3d", "stock stills are never labelled true 3D");
    }
    assert.ok(fs.existsSync(path.join(workDir, "shot_plan.json")));
    assert.ok(fs.existsSync(path.join(workDir, "visual_report.json")));
    const persisted = JSON.parse(fs.readFileSync(path.join(workDir, "shot_plan.json"), "utf8"));
    assert.equal(persisted.shots.length, seq.shots.length);
    assert.equal(res.visualReport.scenes.length, seq.shots.length);
    assert.ok(!res.visualReport.failReasons.includes("no_ken_burns_motion"));
    assert.ok(res.diversity.totalShots === seq.shots.length);
  });

  it("falls back to an AI still, then a procedural plate, when no stock is usable", async () => {
    const workDir = path.join(tmp, "job-b");
    const generateImage = async (_prompt: string, outPath: string) => {
      fs.copyFileSync(images[0], outPath);
      return { localPath: outPath, provider: "pollinations" };
    };
    const fb = makeShotFallback({ workDir, palette: ["warm"], generateImage, procedural: true });
    const shot = { shotId: "shot-9", subject: "cup", subjectAction: "", environment: "", shotType: "close_up" } as unknown as ShotSpec;
    const ai = await fb(shot);
    assert.equal(ai?.kind, "ai_image");
    assert.ok(ai?.localPath && fs.existsSync(ai.localPath));

    const failing = makeShotFallback({
      workDir,
      palette: [],
      generateImage: async () => {
        throw new Error("offline");
      },
      procedural: true,
    });
    const proc = await failing(shot);
    assert.equal(proc?.kind, "procedural");
    const none = await makeShotFallback({ workDir, palette: [], procedural: false })(shot);
    assert.equal(none, null);

    for (const provider of ["pixabay", "local_svg", "ffmpeg_local"]) {
      const notAi = makeShotFallback({
        workDir,
        palette: [],
        generateImage: async (_p, outPath) => {
          fs.copyFileSync(images[0], outPath);
          return { localPath: outPath, provider };
        },
        procedural: true,
      });
      assert.equal((await notAi(shot))?.kind, "procedural", `${provider} is not accepted as an AI still`);
    }
  });

  it("revises only the failing shot, keeps an improvement, and records it", async () => {
    const workDir = path.join(tmp, "job-loop");
    fs.mkdirSync(workDir, { recursive: true });
    const out = path.join(workDir, "final.mp4");
    fs.copyFileSync(images[0], out);
    const seq = directSequence(brief, { jobId: "loop", fps: 30, proceduralAvailable: false });
    const target = seq.shots[1]!.shotId;
    let analyses = 0;
    const analyze = async (_p: string, s: DirectedSequence): Promise<CinematicQaReport> =>
      fakeReport(s, analyses++ === 0 ? [{ id: `freeze:${target}`, shotId: target, component: "camera" }] : []);
    const rerendered: string[][] = [];
    const res = await runCinematicQaLoop({
      sequence: seq,
      outputPath: out,
      workDir,
      render: { audio: {} as never, subtitles: [], width: 1080, height: 1920, fps: 30 },
      analyze,
      rerender: async (inp) => {
        rerendered.push(inp.shotIds);
        const rollbackPath = path.join(workDir, `final.v${inp.version}.mp4`);
        fs.copyFileSync(inp.previousOutputPath, rollbackPath);
        return { rerendered: inp.shotIds, reused: [], rollbackPath, version: inp.version } as never;
      },
    });
    assert.deepEqual(rerendered, [[target]]);
    assert.equal(res.report.passed, true);
    assert.equal(res.revisions.length, 1);
    assert.equal(res.revisions[0]!.qaBefore.fails, 1);
    assert.equal(res.revisions[0]!.qaAfter?.fails, 0);
    assert.equal(res.sequence.revisions, 1);
    assert.ok(fs.existsSync(path.join(workDir, "cinematic_revisions.json")));
    assert.ok(fs.existsSync(path.join(workDir, "final.v1.mp4")));
  });

  it("stops after MAX_REVISION_ATTEMPTS and rolls back a revision that made QA worse", async () => {
    const workDir = path.join(tmp, "job-worse");
    fs.mkdirSync(workDir, { recursive: true });
    const out = path.join(workDir, "final.mp4");
    fs.copyFileSync(images[0], out);
    const original = fs.readFileSync(out);
    const seq = directSequence(brief, { jobId: "worse", fps: 30, proceduralAvailable: false });
    const a = seq.shots[0]!.shotId;
    const b = seq.shots[1]!.shotId;
    let calls = 0;
    const analyze = async (_p: string, s: DirectedSequence) =>
      fakeReport(s, calls++ === 0 ? [{ id: `freeze:${a}`, shotId: a, component: "camera" }] : [
        { id: `freeze:${a}`, shotId: a, component: "camera" },
        { id: `freeze:${b}`, shotId: b, component: "camera" },
      ]);
    const res = await runCinematicQaLoop({
      sequence: seq,
      outputPath: out,
      workDir,
      render: { audio: {} as never, subtitles: [], width: 1080, height: 1920, fps: 30 },
      analyze,
      rerender: async (inp) => {
        const rollbackPath = path.join(workDir, `final.v${inp.version}.mp4`);
        fs.copyFileSync(inp.previousOutputPath, rollbackPath);
        fs.copyFileSync(images[1], inp.outputPath);
        return { rerendered: inp.shotIds, reused: [], rollbackPath, version: inp.version } as never;
      },
    });
    assert.equal(res.revisions.length, 1);
    assert.equal(res.report.passed, false);
    assert.deepEqual(fs.readFileSync(out), original, "worse revision rolled back");
    assert.equal(res.sequence.revisions, 0);
    assert.equal(cinematicQaCheck(res.report).passed, false);
    assert.equal(cinematicQaCheck(null).passed, false);
  });

  it("labels shots by what the renderer actually produced", () => {
    const seq = directSequence(brief, { jobId: "labels", fps: 30, proceduralAvailable: true });
    const [a, b] = seq.shots;
    const out = applyRenderedClasses(seq, [
      { shotId: a!.shotId, motionClass: "true_3d", productionMode: "procedural_3d" },
      { shotId: b!.shotId, motionClass: b!.camera!.motionClass, productionMode: b!.productionMode },
    ]);
    assert.equal(out.shots[0]!.camera?.motionClass, "true_3d");
    assert.equal(out.shots[0]!.productionMode, "procedural_3d");
    assert.ok(out.shots[0]!.renderingInstructions?.some((r) => r.startsWith("rendered_as:procedural_3d/true_3d")));
    assert.equal(out.shots[1], seq.shots[1], "unchanged shot keeps its identity");
    assert.equal(applyRenderedClasses(seq, undefined), seq);
  });

  it("never runs more than two revision rounds", async () => {
    const workDir = path.join(tmp, "job-cap");
    fs.mkdirSync(workDir, { recursive: true });
    const out = path.join(workDir, "final.mp4");
    fs.copyFileSync(images[0], out);
    const seq = directSequence(brief, { jobId: "cap", fps: 30, proceduralAvailable: false });
    const id = seq.shots[0]!.shotId;
    let rounds = 0;
    const res = await runCinematicQaLoop({
      sequence: seq,
      outputPath: out,
      workDir,
      render: { audio: {} as never, subtitles: [], width: 1080, height: 1920, fps: 30 },
      analyze: async (_p, s) => fakeReport(s, [{ id: `freeze:${id}`, shotId: id, component: "camera" }]),
      rerender: async (inp) => {
        rounds++;
        const rollbackPath = path.join(workDir, `final.v${inp.version}.mp4`);
        fs.copyFileSync(inp.previousOutputPath, rollbackPath);
        return { rerendered: inp.shotIds, reused: [], rollbackPath, version: inp.version } as never;
      },
    });
    assert.equal(rounds, 2);
    assert.equal(res.revisions.length, 2);
    assert.equal(res.report.passed, false);
  });

  it("maps shots onto legacy scene results without claiming static motion for moving shots", async () => {
    const workDir = path.join(tmp, "job-c");
    const res = await planCinematicProduction({
      brief,
      jobId: "job-c",
      workDir,
      skipStock: true,
      rememberIds: false,
      generateImage: async (_p, outPath) => {
        fs.copyFileSync(images[1], outPath);
        return { localPath: outPath, provider: "pollinations" };
      },
    });
    const scenes = sceneResultsFromShots(res.sequence);
    assert.equal(scenes.length, res.sequence.shots.length);
    res.sequence.shots.forEach((s, i) => {
      if (s.cameraMovement !== "static") assert.notEqual(scenes[i].motion, "static");
      assert.equal(scenes[i].asset.kind, "ai_image");
    });
  });
});
