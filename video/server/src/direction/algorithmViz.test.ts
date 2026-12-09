import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ALGORITHM_FREE_DURATION_MAX_SEC,
  attachAlgorithmVisuals,
  binarySearchSteps,
  bubbleSortSteps,
  buildArrayBarsLavfi,
  buildArrayBarsSvg,
  buildGraphBoardLavfi,
  buildSearchBoardSvg,
  clampAlgorithmDurationSec,
  annotateArrayChanges,
  compactCodeWindow,
  detectAlgorithmVizKind,
  expandMotionFrames,
  framesForTopic,
  LABELED_ALGO_PNG_MIN_BYTES,
  fractionalLayoutCx,
  lerpVizFrame,
  makeDrawTextWriter,
  mergeSortSteps,
  motionProfileFor,
  preferredAlgorithmDurationSec,
  readAlgorithmTimeline,
  renderAlgorithmClipMp4,
  renderArrayBarsPng,
  sampleBinarySearchFrames,
  sampleBubbleSortFrames,
  sanitizeMathBitsDurationClaims,
  sanitizeMathBitsTopic,
  sliceStepsForShot,
  stepPacingWeight,
  timelinePathForPoster,
  vizFrameAt,
} from "./algorithmViz.js";
import { executeBubbleSort } from "../knowledge/algorithms/bubbleSort.js";
import { explainProductionMode } from "./sceneComposer.js";

describe("algorithmViz", () => {
  it("detects bubble sort and samples real execution states", () => {
    assert.equal(detectAlgorithmVizKind("Merge Sort vs Bubble Sort", "sorting"), "sorting");
    assert.equal(detectAlgorithmVizKind("Bubble Sort hoạt động thế nào", "sorting"), "bubble_sort");
    const frames = sampleBubbleSortFrames(5, [4, 2, 3]);
    assert.equal(frames.length, 5);
    assert.equal(frames[0]!.label, "initial");
    assert.equal(frames[frames.length - 1]!.label, "done");
    assert.deepEqual(frames[frames.length - 1]!.array, [2, 3, 4]);
    const full = executeBubbleSort({ array: [4, 2, 3] });
    assert.ok(full.steps.length >= frames.length);
  });

  it("bubble boards carry VI titles, O(n²), and pass status", () => {
    const steps = bubbleSortSteps([5, 1, 4, 2]);
    assert.equal(steps[0]!.algoName, "Bubble Sort");
    assert.equal(steps[0]!.complexity, "O(n^2)");
    assert.equal(steps[0]!.title, "Mảng ban đầu");
    const swap = steps.find((s) => s.label === "swap");
    assert.ok(swap);
    assert.match(swap!.title, /Đổi chỗ/i);
    assert.match(String(swap!.status), /pass|bước/i);
    assert.ok(swap!.markers?.lo != null && swap!.markers?.hi === swap!.markers.lo + 1);
    const pass2 = steps.find(
      (s) => typeof s.dim?.length === "number" && s.dim.length > 0 && s.label !== "done"
    );
    assert.ok(pass2, "later passes dim the locked suffix");
    const done = steps[steps.length - 1]!;
    assert.equal(done.title, "Đã sắp xếp xong");
    assert.equal(done.dim?.length, done.array.length);
    const lavfi = buildArrayBarsLavfi(1080, 1920, swap!, "_drawfont.ttf");
    assert.equal(swap!.codeLine, 7);
    assert.match(lavfi, /Bubble/);
    assert.match(lavfi, /O\(n/);
    assert.match(lavfi, /e76f51/); // swap accent
    assert.match(lavfi, /text=j/);
    assert.match(lavfi, /j\+1/);
    assert.match(lavfi, /bubble_sort/);
    assert.match(lavfi, /swapped/);
    assert.equal(clampAlgorithmDurationSec(90), ALGORITHM_FREE_DURATION_MAX_SEC);
    assert.equal(clampAlgorithmDurationSec(15), 20); // floor for readable pace
    assert.ok(clampAlgorithmDurationSec(22) >= 20 && clampAlgorithmDurationSec(22) <= 25);
  });

  it("weighted pacing lingers on swap/done longer than plain compare", () => {
    const steps = bubbleSortSteps([5, 1, 4]);
    assert.ok(steps.length >= 4);
    const swapIdx = steps.findIndex((s) => s.label === "swap");
    assert.ok(swapIdx > 0);
    // Mid-timeline should not already be on the final board (was too fast before).
    const early = vizFrameAt(steps, 0.15);
    const late = vizFrameAt(steps, 0.92);
    assert.notEqual(early.label, "done");
    assert.ok(late.label === "done" || late.label === "early_exit" || late.label === "compare" || late.label === "swap");
    assert.ok(stepPacingWeight({ label: "swap" }) > stepPacingWeight({ label: "compare" }));
    assert.ok(stepPacingWeight({ label: "done" }) > stepPacingWeight({ label: "compare" }));
    assert.ok(preferredAlgorithmDurationSec(13) >= 20);
    assert.ok(preferredAlgorithmDurationSec(13) <= 25);
  });

  it("bubble lerp morphs bar heights between swap steps", () => {
    const steps = bubbleSortSteps([5, 1, 4]);
    const swapIdx = steps.findIndex((s) => s.label === "swap");
    assert.ok(swapIdx > 0);
    const a = steps[swapIdx - 1]!;
    const b = steps[swapIdx]!;
    const mid = lerpVizFrame(a, b, 0.5);
    assert.equal(mid.array.length, a.array.length);
    // Labels stay discrete ints; continuous morph lives in heights.
    assert.ok(mid.array.every((v) => Number.isInteger(v)));
    assert.ok(mid.heights && mid.heights.length === mid.array.length);
    const morphing = mid.heights!.some((v, i) => {
      const lo = Math.min(a.array[i]!, b.array[i]!);
      const hi = Math.max(a.array[i]!, b.array[i]!);
      return hi > lo && v > lo && v < hi;
    });
    assert.ok(morphing || a.array.every((v, i) => v === b.array[i]), "heights morph or arrays equal");
  });

  it("Gradient Descent cursorX lerps continuously and board is signature lavfi", () => {
    const { kind, frames } = framesForTopic("Gradient Descent là gì", 20, "graphs-ml");
    assert.equal(kind, "gradient");
    assert.ok(frames.length >= 40, "dense GD keyframes");
    const a = frames[2]!;
    const b = frames[3]!;
    const mid = lerpVizFrame(a, b, 0.5);
    assert.ok(typeof mid.cursorX === "number");
    assert.ok(
      Math.abs((mid.cursorX || 0) - ((a.cursorX || 0) + (b.cursorX || 0)) / 2) < 0.05
    );
    // Mid-shot should not sit stuck on an integer hop for long — glide present.
    const midShot = vizFrameAt(frames, 0.45);
    assert.ok(typeof midShot.cursorX === "number");
    assert.ok(!Number.isInteger(midShot.cursorX!) || Math.abs(midShot.cursorX! - 3) < 0.2);
    const lavfi = buildArrayBarsLavfi(1080, 1920, midShot);
    assert.match(lavfi, /gradient_descent\.py/i);
    assert.match(lavfi, /LOSS/i);
    assert.doesNotMatch(lavfi, /binary_search\.py/i);
  });

  it("motion profiles cover major kinds with smooth FPS + low hold", () => {
    for (const kind of [
      "gradient",
      "binary_search",
      "bubble_sort",
      "graph",
      "hash_map",
      "stack_queue",
      "recursion",
      "big_o",
    ]) {
      const p = motionProfileFor(kind);
      assert.ok(p.motionFps >= 20, kind);
      assert.ok(p.hold <= 0.35, kind);
      // Graph uses unique teaching keys (12) — pad-denseMinSteps caused freezedetect on job-free-1796770062179.
      assert.ok(p.denseMinSteps >= (kind === "graph" ? 12 : 28), kind);
    }
    assert.ok(motionProfileFor("graph").hold <= 0.1);
    assert.ok(motionProfileFor("gradient").hold < motionProfileFor("bubble_sort").hold);
    const layouts = [{ cx: 100 }, { cx: 200 }, { cx: 300 }];
    assert.equal(fractionalLayoutCx(layouts, 1.5), 250);
    assert.equal(fractionalLayoutCx(layouts, 0), 100);
  });

  it("job-free-1796770062179: graph morph lavfi moves scrub + glow between steps", () => {
    const { frames } = framesForTopic("BFS vs DFS", 12);
    assert.ok(frames.length >= 2);
    const mid = lerpVizFrame(frames[0]!, frames[1]!, 0.4);
    assert.ok(mid.cursorX != null && mid.cursorX > 0 && mid.cursorX < 1);
    const a = buildGraphBoardLavfi(1080, 1920, { ...frames[0]!, cursorX: 0 });
    const b = buildGraphBoardLavfi(1080, 1920, { ...mid, cursorX: mid.cursorX });
    assert.notEqual(a, b, "morph scrub/glow must change lavfi pixels");
    assert.match(b, /drawbox=x=\d+:y=\d+:w=\d+:h=28/);
    // Global scrub keeps moving even across hold pads.
    const f0 = vizFrameAt(frames, 0.2);
    const f1 = vizFrameAt(frames, 0.21);
    assert.ok((f0.cursorX ?? 0) < (f1.cursorX ?? 0));
    assert.notEqual(
      buildGraphBoardLavfi(1080, 1920, f0),
      buildGraphBoardLavfi(1080, 1920, f1)
    );
  });

  it("Binary Search markers stay fractional during morph (pointer glide)", () => {
    const steps = binarySearchSteps();
    assert.ok(steps.length >= 3);
    const a = steps[0]!;
    const b = steps[1]!;
    const mid = lerpVizFrame(a, b, 0.4);
    if (a.markers?.mid != null && b.markers?.mid != null && a.markers.mid !== b.markers.mid) {
      assert.ok(typeof mid.markers?.mid === "number");
      assert.ok(!Number.isInteger(mid.markers!.mid!));
    }
    const hold = motionProfileFor("binary_search").hold;
    assert.ok(hold < 0.5, "search morph dominates segment");
  });

  it("Binary Search board copy is VI teaching (no English init caption) + topic sanitize drops 15s", () => {
    const steps = binarySearchSteps();
    assert.ok(steps.every((s) => !/sorted array - init/i.test(`${s.caption} ${s.title}`)));
    assert.ok(steps.some((s) => /mang da sort|lo|hi|mid|tim/i.test(`${s.caption} ${s.title} ${s.status}`)));
    assert.equal(sanitizeMathBitsTopic("Binary Search trong 15 giây"), "Binary Search");
    assert.match(sanitizeMathBitsDurationClaims("Hoc Binary Search trong 15 giây"), /20–25 giây/);
    assert.equal(motionProfileFor("binary_search").motionFps, 24);
  });

  it("binary search frames use TikTok-style cells, target 24 @ index 2", () => {
    const steps = sampleBinarySearchFrames(32);
    assert.ok(steps.every((f) => f.layout === "cells"));
    assert.equal(steps[0]!.markers?.target, 24);
    assert.deepEqual(steps[0]!.array, [11, 18, 24, 37, 45, 58, 63, 79]);
    assert.equal(steps[0]!.algoName, "Binary Search");
    assert.equal(steps[0]!.complexity, "O(log n)");
    assert.equal(steps[0]!.codeLine, 2);
    assert.ok(steps.some((f) => f.label === "mid" && f.markers?.mid === 2 && f.highlight.includes(2)));
    const found = steps.find((f) => f.label === "found");
    assert.ok(found);
    assert.equal(found!.highlight[0], 2);
    assert.equal(found!.codeLine, 6);
    assert.ok(/t[iì]m t[aạ]i (?:ô )?\[?2\]?|found at 2/i.test(found!.status || ""));
  });

  it("framesForTopic uses the bubble-sort engine id", () => {
    const r = framesForTopic("Bubble Sort hoạt động thế nào", 4, "sorting");
    assert.equal(r.kind, "bubble_sort");
    assert.equal(r.engineId, "exec-bubble-sort-v1");
    assert.ok(r.frames.every((f) => f.array.length === 5));
  });

  it("O(1) topic maps to big_o with constant-time frames, not sort bars", () => {
    const topic = "O(1) nghĩa là gì";
    assert.equal(detectAlgorithmVizKind(topic, "general"), "big_o");
    assert.equal(detectAlgorithmVizKind(topic, "sorting"), "big_o");
    const r = framesForTopic(topic, 8, "sorting");
    assert.equal(r.kind, "big_o");
    assert.ok(r.frames.every((f) => !/unordered|ordered/i.test(f.title || "")));
    assert.ok(r.frames.every((f) => !/trước khi sort|sau khi sort/.test(f.caption || "")));
    assert.ok(r.frames.every((f) => /O\(1\)/i.test(f.title || "")));
    assert.ok(r.frames.some((f) => f.array.length >= 5 && f.highlight?.length === 1));
    assert.equal(r.frames[r.frames.length - 1]!.complexity, "O(1)");
  });

  it("framesForTopic binary search uses lo/mid/hi steps not linear scan", () => {
    const r = framesForTopic("Binary Search tìm kiếm nhị phân", 8, "sorting");
    assert.equal(r.kind, "binary_search");
    assert.equal(r.engineId, "exec-binary-search-v1");
    assert.ok(r.frames.every((f) => f.layout === "cells"));
    assert.ok(r.frames.some((f) => f.markers?.lo != null && f.markers?.hi != null));
    assert.ok(r.frames.some((f) => f.markers?.mid != null));
    assert.ok(r.frames.some((f) => (f.dim || []).length > 0));
    assert.ok(r.frames.some((f) => typeof f.codeLine === "number"));
    assert.ok(!r.frames.every((f) => f.label === "binary_search" && f.title === "sorted array"));
    const titles = new Set(r.frames.map((f) => f.title));
    assert.ok(titles.has("Binary Search") || [...titles].some((t) => /mid = 24|found 24/i.test(t)));
  });

  it("builds lavfi bars that highlight compare indexes and draw numbers", () => {
    const vf = buildArrayBarsLavfi(
      1080,
      1920,
      {
        array: [5, 2, 8],
        highlight: [0, 1],
        dim: [2],
        label: "compare",
        title: "So sánh",
        caption: "giữ nguyên",
        algoName: "Bubble Sort",
        markers: { lo: 0, hi: 1 },
      },
      "_drawfont.ttf"
    );
    assert.match(vf, /drawbox/);
    assert.match(vf, /0xe9c46a/); // compare highlight
    assert.match(vf, /0x52b788/); // locked/sorted suffix
    assert.match(vf, /drawtext/);
    assert.match(vf, /fontfile=_drawfont\.ttf/);
    assert.match(vf, /text=5/);
    assert.match(vf, /text=j/);
    assert.match(vf, /drawbox=.*h=4/); // active [j,j+1] bracket
  });

  it("Merge Sort frames carry codeLine for compact panel", () => {
    const frames = mergeSortSteps();
    assert.ok(frames.length > 3);
    for (const f of frames) {
      assert.equal(f.algoName, "Merge Sort");
      assert.ok(typeof f.codeLine === "number" && f.codeLine! >= 1);
    }
    const divide = frames.find((f) => f.label === "divide");
    const compare = frames.find((f) => f.label === "merge_compare");
    assert.ok(divide);
    assert.ok(compare);
    assert.equal(divide!.codeLine, 3);
    assert.equal(compare!.codeLine, 10);
    const lavfi = buildArrayBarsLavfi(1080, 1920, compare!, "C:/Windows/Fonts/consola.ttf");
    assert.match(lavfi, /merge_sort|L\[i\]|stable/i);
  });

  it("marks DOI indexes where array values or focus actually change", () => {
    const bub = bubbleSortSteps([4, 2, 3]);
    assert.deepEqual(bub[0]!.changed, []);
    const swap = bub.find((f) => f.label === "swap");
    assert.ok(swap);
    assert.ok((swap!.changed || []).length >= 2, "swap must mark both exchanged indexes");
    const lavfi = buildArrayBarsLavfi(1080, 1920, swap!, "C:/Windows/Fonts/consola.ttf");
    assert.match(lavfi, /DOI|thay doi|0x22d3ee/);

    const bin = binarySearchSteps();
    const withFocus = bin.find((f, i) => i > 0 && (f.changed || []).length > 0);
    assert.ok(withFocus, "binary search should mark new mid/focus");

    const manual = annotateArrayChanges([
      { index: 0, label: "a", array: [1, 2], highlight: [0], title: "t" },
      { index: 1, label: "b", array: [2, 1], highlight: [0, 1], title: "t" },
    ]);
    assert.deepEqual(manual[1]!.changed, [0, 1]);
  });

  it("compactCodeWindow keeps ≤3 lines centered on the active step", () => {
    const lines = [
      "def bubble_sort(a):",
      "    n = len(a)",
      "    for i in range(n):",
      "        swapped = False",
      "        for j in range(n - 1 - i):",
      "            if a[j] > a[j + 1]:",
      "                a[j], a[j + 1] = a[j + 1], a[j]",
      "                swapped = True",
      "        if not swapped:",
      "            break",
    ];
    const win = compactCodeWindow(lines, 7, 3);
    assert.equal(win.lines.length, 3);
    assert.equal(win.lines[win.focusIndex]!.ln, 7);
    assert.match(win.lines[win.focusIndex]!.text, /a\[j\], a\[j \+ 1\]/);
    assert.ok(win.lines.every((l) => l.ln >= 6 && l.ln <= 8));
  });

  it("builds search board lavfi with cells, pointers, and compact code snippet", () => {
    const mid = sampleBinarySearchFrames(32).find((f) => f.label === "mid" && f.markers?.mid === 2)!;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "viz-dt-"));
    try {
      const writer = makeDrawTextWriter(dir);
      const vf = buildArrayBarsLavfi(1080, 1920, mid, "_drawfont.ttf", writer);
      assert.match(vf, /textfile=_dt_/);
      assert.match(vf, /text=mid/);
      assert.match(vf, /text=lo/);
      assert.match(vf, /text=hi/);
      assert.match(vf, /1e3a8a/); // highlighted code line
      const files = fs.readdirSync(dir).filter((f) => f.endsWith(".txt"));
      assert.ok(files.length >= 3);
      const blob = files.map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
      assert.match(blob, /binary_search\.py/);
      assert.match(blob, /mid = \(lo \+ hi\) \/\/ 2/);
      // Compact window — not the whole 10-line file.
      assert.doesNotMatch(blob, /def binary_search[\s\S]*hi = mid - 1/);
      assert.match(vf, /fontsize=34:fontcolor=0xf8fafc|fontsize=34:fontcolor=0xcbd5e1/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("bubble board lavfi uses compact code snippet not full IDE dump", () => {
    const swap = sampleBubbleSortFrames(24).find((f) => f.label === "swap")!;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "viz-bubble-"));
    try {
      const writer = makeDrawTextWriter(dir);
      const vf = buildArrayBarsLavfi(1080, 1920, swap, "_drawfont.ttf", writer);
      assert.match(vf, /1e3a8a/);
      const blob = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith(".txt"))
        .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
        .join("\n");
      assert.match(blob, /bubble_sort\.py/);
      assert.match(blob, /a\[j\], a\[j \+ 1\]|a\[j \+ 1\], a\[j\]/);
      // Full 10-line dump would include both def + break; snippet around swap should not.
      assert.ok(
        !blob.includes("def bubble_sort") || !blob.includes("break"),
        "should not embed the entire bubble_sort.py body"
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("SVG search board includes cells, pointers, code highlight", () => {
    const mid = sampleBinarySearchFrames(32).find((f) => f.label === "found")!;
    const svg = buildArrayBarsSvg(1080, 1920, mid, { kind: "binary_search" });
    assert.match(svg, /fill="#000000"/);
    assert.match(svg, /Binary Search/);
    assert.match(svg, /O\(log n\)/);
    assert.match(svg, />mid</);
    assert.match(svg, /binary_search\.py/);
    assert.match(svg, /#1e3a8a/);
    const alt = buildSearchBoardSvg(1080, 1920, mid);
    assert.match(alt, /found 24|24/);
  });

  it("SVG bar fallback includes lo/mid/hi labels and target", () => {
    const svg = buildArrayBarsSvg(
      1080,
      1920,
      {
        index: 0,
        label: "check_mid",
        array: [1, 2, 4, 5, 8],
        highlight: [2],
        dim: [0, 1],
        markers: { lo: 0, mid: 2, hi: 4, target: 5 },
        title: "mid = 4",
        caption: "4 < 5",
      },
      { kind: "binary_search" }
    );
    assert.match(svg, /<text[^>]*>mid<\/text>/);
    assert.match(svg, /<text[^>]*>lo<\/text>/);
    assert.match(svg, /<text[^>]*>hi<\/text>/);
    assert.match(svg, /target 5/);
    assert.match(svg, /<line/);
  });

  it("keeps algorithm_viz stills on 2d and realtime timelines on stock_composite", () => {
    const still = explainProductionMode(
      {
        shotType: "medium",
        visualAssets: [
          {
            assetId: "algorithm_viz:x",
            localPath: "C:/tmp/x.png",
            provider: "algorithm_viz",
            kind: "ai_image",
          },
        ],
        alignment: {
          score: 0.95,
          confidence: "high",
          method: "procedural_by_construction",
          matchedTerms: [],
          contradictions: [],
          notes: [],
        },
      } as never,
      { hasStock: true, proceduralAvailable: true }
    );
    assert.equal(still.mode, "2d_composition");
    assert.equal(still.ruleId, "algorithm_viz_still");
    const realtime = explainProductionMode(
      {
        shotType: "medium",
        visualAssets: [
          {
            assetId: "algorithm_viz:x:timeline",
            localPath: "C:/tmp/x.png",
            provider: "algorithm_viz",
            kind: "ai_image",
            attribution: { algorithmTimeline: "C:/tmp/x.timeline.json", realtime: true },
          },
        ],
        alignment: {
          score: 0.95,
          confidence: "high",
          method: "procedural_by_construction",
          matchedTerms: [],
          contradictions: [],
          notes: [],
        },
      } as never,
      { hasStock: true, proceduralAvailable: true }
    );
    assert.equal(realtime.mode, "stock_composite");
    assert.equal(realtime.ruleId, "algorithm_viz_realtime");
  });

  it("evaluates binary-search boards as f(t) with pointer motion", () => {
    const steps = binarySearchSteps();
    assert.ok(steps.length >= 4);
    const slice = sliceStepsForShot(steps, 0, 3);
    assert.ok(slice.length >= 2);
    const a = vizFrameAt(slice, 0);
    const b = vizFrameAt(slice, 1);
    assert.equal(a.label, slice[0]!.label);
    assert.equal(b.label, slice[slice.length - 1]!.label);
    const motion = expandMotionFrames(slice, 1.0, 10);
    assert.ok(motion.length >= 8);
    const mid = lerpVizFrame(steps[0]!, steps[2]!, 0.5);
    assert.ok(mid.markers?.lo != null || mid.markers?.hi != null);
  });

  it("attachAlgorithmVisuals writes per-shot timelines (not prebaked MP4)", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "algo-viz-"));
    try {
      const shots = [1, 2].map((i) => ({
        shotId: `shot-${i}`,
        index: i - 1,
        startSec: (i - 1) * 1.2,
        durationSec: 1.2,
        narrativePurpose: i === 1 ? ("hook" as const) : ("explanation" as const),
        shotType: "medium" as const,
        cameraMovement: "push_in" as const,
        subject: "x",
        subjectAction: "y",
        environment: "z",
        composition: "centered" as const,
        depthOfField: "medium" as const,
        colorPalette: ["teal"],
        lighting: "day" as const,
        transitionIn: "cut" as const,
        visualAssets: [] as [],
        continuityReferences: [] as string[],
        productionMode: "2d_composition" as const,
        focalLengthMm: 35,
      }));
      const attached = await attachAlgorithmVisuals(shots as never, dir, {
        topic: "Bubble Sort hoạt động thế nào",
        brandId: "xam-nhung-co-tam",
        nicheId: "sorting",
      });
      assert.ok(attached);
      assert.equal(attached!.kind, "bubble_sort");
      assert.equal(attached!.engineId, "exec-bubble-sort-v1");
      // One continuous board for the whole duration (not one still per director beat).
      assert.equal(attached!.shots.length, 1);
      const s = attached!.shots[0]!;
      // Short director beats are stretched to a readable teaching pace (~20–25s).
      assert.ok(s.durationSec >= 20 && s.durationSec <= 25, `dur=${s.durationSec}`);
      const asset = s.visualAssets[0]!;
      assert.equal(asset.provider, "algorithm_viz");
      assert.equal(asset.kind, "ai_image");
      assert.match(asset.localPath, /algo_board\.png$/i);
      assert.ok(fs.existsSync(asset.localPath));
      assert.ok(fs.statSync(asset.localPath).size >= LABELED_ALGO_PNG_MIN_BYTES);
      const tlPath = timelinePathForPoster(asset.localPath);
      assert.ok(fs.existsSync(tlPath));
      const tl = readAlgorithmTimeline(tlPath);
      assert.ok(tl.steps.length >= 2);
      assert.ok(Math.abs(tl.durationSec - s.durationSec) < 1e-6);
      assert.equal(asset.attribution?.realtime, true);
      assert.equal(asset.attribution?.singleBoard, true);
      assert.equal(s.productionMode, "stock_composite");
      assert.equal(s.cameraMovement, "static");
      const meta = JSON.parse(fs.readFileSync(path.join(dir, "algorithm_viz.json"), "utf8")) as {
        animated?: boolean;
        realtime?: boolean;
        singleBoard?: boolean;
        model?: string;
        motion?: unknown[];
      };
      assert.equal(meta.animated, true);
      assert.equal(meta.realtime, true);
      assert.equal(meta.singleBoard, true);
      assert.equal(meta.model, "state_f_t");
      assert.ok(Array.isArray(meta.motion) && meta.motion.length === 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("attachAlgorithmVisuals binary-search timeline encodes via f(t)", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "algo-bs-"));
    try {
      const shots = [1, 2].map((i) => ({
        shotId: `shot-${i}`,
        index: i - 1,
        startSec: (i - 1) * 1.2,
        durationSec: 1.2,
        narrativePurpose: i === 1 ? ("hook" as const) : ("explanation" as const),
        shotType: "medium" as const,
        cameraMovement: "push_in" as const,
        subject: "x",
        subjectAction: "y",
        environment: "z",
        composition: "centered" as const,
        depthOfField: "medium" as const,
        colorPalette: ["teal"],
        lighting: "day" as const,
        transitionIn: "cut" as const,
        visualAssets: [] as [],
        continuityReferences: [] as string[],
        productionMode: "2d_composition" as const,
        focalLengthMm: 35,
      }));
      const attached = await attachAlgorithmVisuals(shots as never, dir, {
        topic: "Binary Search tìm kiếm nhị phân",
        brandId: "xam-nhung-co-tam",
        nicheId: "sorting",
      });
      assert.equal(attached?.kind, "binary_search");
      assert.equal(attached!.shots.length, 1);
      const poster = attached!.shots[0]!.visualAssets[0]!.localPath;
      const tl = readAlgorithmTimeline(timelinePathForPoster(poster));
      assert.ok(tl.steps.length >= 2);
      assert.ok(tl.steps.every((f) => f.layout === "cells"));
      const meta = JSON.parse(fs.readFileSync(path.join(dir, "algorithm_viz.json"), "utf8")) as {
        frames: Array<{ layout?: string; markers?: { mid?: number }; codeLine?: number }>;
        searchTarget: number;
        animated?: boolean;
        realtime?: boolean;
        singleBoard?: boolean;
        denseStepCount?: number;
      };
      assert.equal(meta.singleBoard, true);
      assert.equal(meta.searchTarget, 24);
      assert.equal(meta.animated, true);
      assert.equal(meta.realtime, true);
      assert.ok((meta.denseStepCount || 0) >= 4);
      assert.ok(meta.frames.some((f) => f.markers?.mid != null));
      const probe = path.join(dir, "probe_bs_motion.mp4");
      const clip = await renderAlgorithmClipMp4(probe, tl.steps, {
        durationSec: 0.8,
        motionFps: 8,
        outFps: 24,
      });
      assert.ok(clip.frameCount >= 4);
      assert.ok(fs.existsSync(clip.mp4Path));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("REGRESSION job-free-1796812556715: Binary Search HUD has Vietnamese diacritics, speed-duel arena & continuous motion", () => {
    const steps = binarySearchSteps();
    const a = vizFrameAt(steps, 0.21);
    const b = vizFrameAt(steps, 0.24);
    assert.equal(a.time01, 0.21);
    assert.equal(b.time01, 0.24);
    assert.ok((a.totalSteps ?? 0) >= 8);
    assert.ok(steps.some((s) => /Mảng đã sắp xếp|Bỏ nửa phải|Tìm thấy 24/i.test(`${s.title} ${s.caption}`)));

    const capturedA: string[] = [];
    const capturedB: string[] = [];
    const lavfiA = buildArrayBarsLavfi(
      1080,
      1920,
      a,
      "_drawfont.ttf",
      (_id, text) => {
        capturedA.push(text);
        return `${_id}.txt`;
      },
      "_drawfont_ui.ttf"
    );
    const lavfiB = buildArrayBarsLavfi(
      1080,
      1920,
      b,
      "_drawfont.ttf",
      (_id, text) => {
        capturedB.push(text);
        return `${_id}.txt`;
      },
      "_drawfont_ui.ttf"
    );
    assert.notEqual(lavfiA, lavfiB, "consecutive frames must animate continuously (no frozen slideshow)");
    assert.match(lavfiA, /_drawfont_ui\.ttf/, "must render Vietnamese UI text with UI font");
    const blob = capturedA.join("\n");
    assert.match(blob, /KHÔNG GIAN TÌM KIẾM/);
    assert.match(blob, /1,000,000/);
    assert.match(blob, /25,000x/);
    assert.match(blob, /binary_search\.py/);
  });
});