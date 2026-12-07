import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getFFmpegCommand } from "../utils/platform.js";
import type { EditDecision, ShotSpec } from "./types.js";
import {
  MAX_HOLD_SEC,
  MIN_SHOT_SEC,
  SAFE_XFADE,
  XFADE_CANDIDATES,
  buildXfadeChain,
  clipDurationsForXfade,
  detectBlackAndFreeze,
  isCut,
  parseDetectSegments,
  planEdit,
  probeDurationSec,
  probeXfadeSafety,
  rhythmStats,
  snapCutsToPauses,
  xfadeNameFor,
  xfadeOffsets,
  type EditShotInput,
} from "./editingEngine.js";

function ffmpegAvailable(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function shot(
  i: number,
  startSec: number,
  durationSec: number,
  purpose: ShotSpec["narrativePurpose"],
  extra: Partial<EditShotInput> = {}
): EditShotInput {
  return {
    shotId: `shot-${i + 1}`,
    narrativePurpose: purpose,
    shotType: "medium",
    cameraMovement: "static",
    durationSec,
    startSec,
    continuityReferences: [],
    ...extra,
  };
}

/** Builds contiguous shots from [purpose, duration, extra] tuples. */
function seq(specs: Array<[ShotSpec["narrativePurpose"], number, Partial<EditShotInput>?]>): { shots: EditShotInput[]; total: number } {
  let t = 0;
  const shots = specs.map(([p, d, extra], i) => {
    const s = shot(i, t, d, p, extra);
    t += d;
    return s;
  });
  return { shots, total: t };
}

function sum(ds: EditDecision[]): number {
  return ds.reduce((a, d) => a + d.durationSec, 0);
}

function nonCutCount(ds: EditDecision[]): number {
  return ds.filter((d, i) => i > 0 && !isCut(d.transitionIn)).length;
}

const typical = seq([
  ["hook", 1.6, { cameraMovement: "push_in", shotType: "close_up", segmentId: "seg-1" }],
  ["context", 2.4, { shotType: "wide", segmentId: "seg-2", environment: "office" }],
  ["context", 2.2, { shotType: "medium", segmentId: "seg-2", environment: "office" }],
  ["problem", 3.0, { shotType: "close_up", segmentId: "seg-3", environment: "street" }],
  ["problem", 2.8, { shotType: "medium", segmentId: "seg-3", environment: "street" }],
  ["emphasis", 1.8, { shotType: "extreme_close_up", segmentId: "seg-4", environment: "street" }],
  ["explanation", 3.1, { shotType: "wide", segmentId: "seg-5", environment: "kitchen" }],
  ["payoff", 3.6, { shotType: "medium", segmentId: "seg-6", environment: "kitchen" }],
  ["cta", 2.5, { shotType: "close_up", segmentId: "seg-7", environment: "studio" }],
]);

describe("xfadeNameFor / SAFE_XFADE", () => {
  it("maps kinds to xfade names", () => {
    assert.equal(xfadeNameFor("hard_cut"), null);
    assert.equal(xfadeNameFor("match_cut"), null);
    assert.equal(xfadeNameFor("crossfade"), "fade");
    assert.equal(xfadeNameFor("dissolve"), SAFE_XFADE.has("dissolve") ? "dissolve" : "fade");
    assert.equal(xfadeNameFor("whip_left"), "smoothleft");
    assert.equal(xfadeNameFor("whip_right"), "smoothright");
    assert.equal(xfadeNameFor("zoom_through"), "zoomin");
    assert.equal(xfadeNameFor("fade_black"), "fadeblack");
    for (const k of ["crossfade", "dissolve", "whip_left", "whip_right", "zoom_through", "fade_black"] as const) {
      assert.ok(SAFE_XFADE.has(xfadeNameFor(k)!), k);
    }
  });

  it("parses blackdetect / freezedetect output", () => {
    const err =
      "[blackdetect @ 0] black_start:1.766667 black_end:1.833333 black_duration:0.0666667\n" +
      "[freezedetect @ 0] lavfi.freezedetect.freeze_start: 2.5\n[freezedetect @ 0] lavfi.freezedetect.freeze_end: 3\n";
    assert.deepEqual(parseDetectSegments(err, "black"), [{ startSec: 1.766667, endSec: 1.833333, durationSec: 0.0666667 }]);
    assert.deepEqual(parseDetectSegments(err, "freeze"), [{ startSec: 2.5, endSec: 3, durationSec: 0.5 }]);
  });
});

describe("planEdit", () => {
  it("covers [0,totalSec] exactly at various fps", () => {
    for (const fps of [24, 25, 30, 60]) {
      for (const total of [15, 23.37, 41.9, 60]) {
        const scale = total / typical.total;
        const shots = typical.shots.map((s) => ({ ...s, startSec: s.startSec * scale, durationSec: s.durationSec * scale }));
        const ds = planEdit(shots, { totalSec: total, fps });
        assert.equal(ds.length, shots.length);
        assert.ok(Math.abs(sum(ds) - total) <= 1 / fps + 1e-9, `fps=${fps} total=${total} sum=${sum(ds)}`);
        assert.equal(ds[0]!.startSec, 0);
        for (let i = 0; i < ds.length; i++) {
          const d = ds[i]!;
          assert.ok(Math.abs(d.durationSec * fps - Math.round(d.durationSec * fps)) < 1e-6, "frame quantised");
          assert.ok(Math.abs(d.transitionSec * fps - Math.round(d.transitionSec * fps)) < 1e-6, "td quantised");
          if (i > 0) assert.ok(Math.abs(d.startSec - (ds[i - 1]!.startSec + ds[i - 1]!.durationSec)) < 1e-9);
        }
      }
    }
  });

  it("is deterministic and gives every decision a reason", () => {
    const a = planEdit(typical.shots, { totalSec: typical.total, fps: 30 });
    const b = planEdit(typical.shots, { totalSec: typical.total, fps: 30 });
    assert.deepEqual(a, b);
    for (const d of a) assert.ok(d.reason.length > 5, d.shotId);
  });

  it("never transitions into the first shot and applies narrative rules", () => {
    const ds = planEdit(typical.shots, { totalSec: typical.total, fps: 30 });
    assert.equal(ds[0]!.transitionIn, "hard_cut");
    assert.equal(ds[0]!.transitionSec, 0);
    const byId = Object.fromEntries(ds.map((d) => [d.shotId, d]));
    assert.equal(byId["shot-2"]!.transitionIn, "whip_right"); // energetic hook → context
    assert.ok(isCut(byId["shot-3"]!.transitionIn)); // same segment
    assert.equal(byId["shot-3"]!.transitionSec, 0);
    assert.ok(isCut(byId["shot-5"]!.transitionIn));
    assert.ok(nonCutCount(ds) <= Math.floor((ds.length - 1) / 2));
    for (const d of ds) if (isCut(d.transitionIn)) assert.equal(d.transitionSec, 0);
  });

  it("uses match_cut for continuity references and dissolve 0.4 for payoff after problem", () => {
    const { shots, total } = seq([
      ["context", 2.5, { segmentId: "a" }],
      ["problem", 2.5, { segmentId: "b", shotType: "wide" }],
      ["payoff", 2.5, { segmentId: "c", shotType: "close_up" }],
      ["cta", 2.5, { segmentId: "d", continuityReferences: ["shot-3"] }],
      ["cta", 2.5, { segmentId: "d" }],
    ]);
    const ds = planEdit(shots, { totalSec: total, fps: 30 });
    assert.equal(ds[2]!.transitionIn, "dissolve");
    assert.ok(Math.abs(ds[2]!.transitionSec - 0.4) < 1e-9);
    assert.equal(ds[3]!.transitionIn, "match_cut");
    assert.match(ds[3]!.reason, /continuity/);
    const cf = seq([
      ["context", 2.5, { segmentId: "a", environment: "beach" }],
      ["explanation", 2.5, { segmentId: "b", environment: "office" }],
      ["example", 2.5, { segmentId: "c", environment: "office" }],
    ]);
    const cds = planEdit(cf.shots, { totalSec: cf.total, fps: 30 });
    assert.equal(cds[1]!.transitionIn, "crossfade");
    assert.ok(cds[1]!.transitionSec >= 0.25 && cds[1]!.transitionSec <= 0.35);
    assert.equal(cds[2]!.transitionIn, "hard_cut");
    assert.match(cds[2]!.reason, /same environment/);
  });

  it("allows at most one whip and one zoom_through", () => {
    const specs: Array<[ShotSpec["narrativePurpose"], number, Partial<EditShotInput>?]> = [];
    for (let k = 0; k < 4; k++) {
      specs.push(["hook", 1.5, { cameraMovement: "pan_left", segmentId: `h${k}` }]);
      specs.push(["context", 2.5, { segmentId: `c${k}`, shotType: "wide" }]);
      specs.push(["emphasis", 2, { segmentId: `e${k}`, shotType: "close_up" }]);
    }
    const { shots, total } = seq(specs);
    const ds = planEdit(shots, { totalSec: total, fps: 30 });
    const whips = ds.filter((d) => d.transitionIn === "whip_left" || d.transitionIn === "whip_right");
    const zooms = ds.filter((d) => d.transitionIn === "zoom_through");
    assert.equal(whips.length, 1);
    assert.equal(whips[0]!.transitionIn, "whip_left");
    assert.equal(zooms.length, 1);
    assert.ok(nonCutCount(ds) <= Math.floor((ds.length - 1) / 2));
  });

  it("caps non-cut transitions at 50% of boundaries and records demotions", () => {
    const envs = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const { shots, total } = seq(envs.map((e, i) => ["explanation", 2.5, { segmentId: `s${i}`, environment: e }]));
    const ds = planEdit(shots, { totalSec: total, fps: 30 });
    assert.equal(nonCutCount(ds), Math.floor(7 / 2));
    assert.ok(ds.some((d) => /demoted to hard_cut/.test(d.reason)));
    assert.ok(Math.abs(rhythmStats(ds).nonCutRatio - 3 / 7) < 1e-6);
  });

  it("enforces min shot by borrowing from neighbours within ±20%", () => {
    const { shots, total } = seq([
      ["context", 3.0, { segmentId: "a" }],
      ["context", 0.5, { segmentId: "a" }],
      ["context", 3.0, { segmentId: "a" }],
    ]);
    const ds = planEdit(shots, { totalSec: total, fps: 30 });
    assert.ok(ds[1]!.durationSec >= MIN_SHOT_SEC - 1e-9, `${ds[1]!.durationSec}`);
    for (const i of [0, 2]) assert.ok(ds[i]!.durationSec >= 3.0 * 0.8 - 1e-9);
    assert.match(ds[1]!.reason, /retimed/);
    assert.ok(Math.abs(sum(ds) - total) < 1e-9);
  });

  it("keeps over-long holds, flags long_hold and only retimes within ±20%", () => {
    const { shots, total } = seq([
      ["context", 3.0, { segmentId: "a" }],
      ["explanation", 6.0, { segmentId: "b" }],
      ["example", 3.0, { segmentId: "c" }],
    ]);
    const ds = planEdit(shots, { totalSec: total, fps: 30 });
    assert.ok(ds[1]!.durationSec > MAX_HOLD_SEC);
    assert.ok(ds[1]!.durationSec >= 6.0 * 0.8 - 1e-9);
    assert.match(ds[1]!.reason, /long_hold/);
    for (const i of [0, 2]) assert.ok(ds[i]!.durationSec <= MAX_HOLD_SEC + 1e-9);
    const p = seq([["context", 3, { segmentId: "a" }], ["payoff", 4.0, { segmentId: "b" }], ["cta", 3, { segmentId: "c" }]]);
    const pds = planEdit(p.shots, { totalSec: p.total, fps: 30 });
    assert.doesNotMatch(pds[1]!.reason, /long_hold/); // payoff allowed up to 4.2s
  });

  it("makes hooks punchier toward 1.0–2.0s when neighbours allow", () => {
    const { shots, total } = seq([
      ["hook", 2.4, { segmentId: "a" }],
      ["context", 2.0, { segmentId: "b" }],
    ]);
    const ds = planEdit(shots, { totalSec: total, fps: 30 });
    assert.ok(ds[0]!.durationSec < 2.4 && ds[0]!.durationSec >= 2.4 * 0.8 - 1e-9, `${ds[0]!.durationSec}`);
  });
});

describe("xfade render math", () => {
  const ds = planEdit(typical.shots, { totalSec: typical.total, fps: 30 });

  it("clip durations minus overlaps equal the total; offsets equal incoming starts", () => {
    const clips = clipDurationsForXfade(ds);
    const offs = xfadeOffsets(ds);
    const overlap = offs.reduce((a, o) => a + o.durationSec, 0);
    assert.ok(Math.abs(clips.reduce((a, b) => a + b, 0) - overlap - typical.total) < 1e-9);
    for (const o of offs) {
      assert.equal(o.offsetSec, ds[o.index]!.startSec);
      assert.equal(o.durationSec, ds[o.index]!.transitionSec);
      assert.ok(clips[o.index - 1]! >= ds[o.index - 1]!.durationSec + o.durationSec - 1e-9);
    }
    assert.equal(offs.length, nonCutCount(ds));
  });

  it("groups hard-cut runs with concat and xfades between groups", () => {
    const g = buildXfadeChain(ds);
    assert.ok(g.endsWith("[vout]"));
    assert.equal((g.match(/xfade=/g) ?? []).length, xfadeOffsets(ds).length);
    assert.match(g, /concat=n=\d+:v=1:a=0/);
    for (let i = 0; i < ds.length; i++) assert.ok(g.includes(`[${i}:v]`));
    assert.match(g, /settb=AVTB\[g0\]/);
    assert.equal(buildXfadeChain(ds.slice(0, 1)), "[0:v]settb=AVTB[vout]");
    assert.equal(buildXfadeChain(ds.slice(0, 1), { fps: 30 }), "[0:v]fps=30,settb=AVTB[vout]");
  });
});

describe("snapCutsToPauses", () => {
  const base: EditDecision[] = [
    { shotId: "a", startSec: 0, durationSec: 2, transitionIn: "hard_cut", transitionSec: 0, reason: "first" },
    { shotId: "b", startSec: 2, durationSec: 2, transitionIn: "hard_cut", transitionSec: 0, reason: "x" },
    { shotId: "c", startSec: 4, durationSec: 2, transitionIn: "crossfade", transitionSec: 0.3, reason: "y" },
  ];

  it("moves cuts ≤0.15s onto real word gaps and keeps totals exact", () => {
    const words = [
      { startSec: 1.5, endSec: 1.9 },
      { startSec: 2.0, endSec: 2.5 }, // gap 1.9–2.0 next to cut 2.0 → already inside, no move
      { startSec: 3.6, endSec: 3.9 },
      { startSec: 4.1, endSec: 4.6 }, // gap 3.9–4.1 contains 4.0 → keep
    ];
    const kept = snapCutsToPauses(base, words);
    assert.deepEqual(kept.map((d) => d.startSec), [0, 2, 4]);

    const words2 = [
      { startSec: 1.0, endSec: 2.1 },
      { startSec: 2.2, endSec: 3.0 }, // gap 2.1–2.2, cut 2.0 → snap to 2.13/2.17
      { startSec: 3.0, endSec: 4.5 }, // no gap near 4.0 within 0.15 → unchanged
      { startSec: 4.5, endSec: 5.0 },
    ];
    const snapped = snapCutsToPauses(base, words2, { fps: 30 });
    const cut = snapped[1]!.startSec;
    assert.ok(cut >= 2.1 && cut <= 2.2, `cut=${cut}`);
    assert.ok(Math.abs(cut - 2) <= 0.15 + 1e-9);
    assert.match(snapped[1]!.reason, /snapped \+0\.\d+s to word gap 2\.10–2\.20s/);
    assert.equal(snapped[2]!.startSec, 4);
    assert.ok(Math.abs(sum(snapped) - 6) < 1e-9);
    assert.ok(Math.abs(snapped[0]!.durationSec + snapped[1]!.durationSec - 4) < 1e-9);
  });

  it("does not move when no gap exists or the gap is too far", () => {
    const contiguous = [
      { startSec: 0, endSec: 2.05 },
      { startSec: 2.05, endSec: 6 },
    ];
    assert.deepEqual(snapCutsToPauses(base, contiguous).map((d) => d.startSec), [0, 2, 4]);
    const far = [
      { startSec: 0, endSec: 2.3 },
      { startSec: 2.4, endSec: 6 },
    ];
    assert.deepEqual(snapCutsToPauses(base, far).map((d) => d.startSec), [0, 2, 4]);
  });
});

describe("rhythmStats", () => {
  it("computes mean, cv, min, max and non-cut ratio", () => {
    const ds: EditDecision[] = [
      { shotId: "a", startSec: 0, durationSec: 1, transitionIn: "hard_cut", transitionSec: 0, reason: "r" },
      { shotId: "b", startSec: 1, durationSec: 3, transitionIn: "crossfade", transitionSec: 0.3, reason: "r" },
    ];
    assert.deepEqual(rhythmStats(ds), { meanSec: 2, cv: 0.5, minSec: 1, maxSec: 3, nonCutRatio: 1 });
    assert.deepEqual(rhythmStats([]), { meanSec: 0, cv: 0, minSec: 0, maxSec: 0, nonCutRatio: 0 });
  });
});

describe("ffmpeg verification", () => {
  const hasFfmpeg = ffmpegAvailable();
  let dir = "";
  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "edit-engine-"));
  });
  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("buildXfadeChain renders 5 clips to the planned total within one frame", { skip: !hasFfmpeg }, async () => {
    const fps = 30;
    const { shots, total } = seq([
      ["hook", 1.5, { cameraMovement: "push_in", segmentId: "s1" }],
      ["context", 1.4, { segmentId: "s2", shotType: "wide" }],
      ["context", 1.2, { segmentId: "s2", shotType: "close_up" }],
      ["problem", 1.6, { segmentId: "s3", shotType: "wide" }],
      ["payoff", 1.8, { segmentId: "s4", shotType: "medium" }],
    ]);
    const ds = planEdit(shots, { totalSec: total, fps });
    assert.ok(xfadeOffsets(ds).length >= 1 && ds.some((d, i) => i > 0 && isCut(d.transitionIn)), "mix of cuts and xfades");
    const clipDurs = clipDurationsForXfade(ds);
    const ff = getFFmpegCommand();
    const srcs = ["testsrc2", "mandelbrot", "smptehdbars", "rgbtestsrc", "testsrc"];
    const inputs: string[] = [];
    clipDurs.forEach((dur, i) => {
      const p = path.join(dir, `c${i}.mp4`);
      execFileSync(ff, [
        "-y", "-v", "error", "-f", "lavfi", "-i", `${srcs[i]}=s=270x480:r=${fps}`,
        "-t", String(dur), "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-r", String(fps), p,
      ]);
      inputs.push("-i", p);
    });
    const out = path.join(dir, "joined.mp4");
    execFileSync(ff, [
      "-y", "-v", "error", ...inputs, "-filter_complex", buildXfadeChain(ds, { fps }), "-map", "[vout]",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", out,
    ]);
    const dur = await probeDurationSec(out);
    assert.ok(Math.abs(dur - total) <= 1 / fps + 1e-6, `rendered ${dur}s vs planned ${total}s`);
    const { black } = await detectBlackAndFreeze(out);
    assert.deepEqual(black, [], "no black seams");
  });

  it("re-probes SAFE_XFADE: every safe transition still has no unintended black", { skip: !hasFfmpeg, timeout: 300_000 }, async () => {
    const results = await probeXfadeSafety({ workDir: dir });
    assert.equal(results.length, XFADE_CANDIDATES.length);
    for (const r of results) {
      if (SAFE_XFADE.has(r.transition)) {
        assert.ok(r.safe, `${r.transition}: ${JSON.stringify({ d: r.durationSec, b: r.blackSegments, f: r.freezeSegments.length, e: r.error })}`);
      }
    }
    const fb = results.find((r) => r.transition === "fadeblack")!;
    assert.ok(fb.blackSegments.length >= 1, "fadeblack is intentionally black → detector works");
  });
});
