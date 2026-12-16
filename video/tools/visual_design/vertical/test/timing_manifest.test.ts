// Defect-injection tests for the narration timing manifest
// (package 2c555f6b): picture must transform with every sentence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSampleTimingManifest, validateTimingManifest } from "../src/timing_manifest.ts";

const clone = () => JSON.parse(JSON.stringify(buildSampleTimingManifest()));
const errs = (m: any) => validateTimingManifest(m);

test("clean 20s sample manifest passes (8 cues, 4 morphing scenes)", () => {
  const m = buildSampleTimingManifest();
  assert.deepEqual(validateTimingManifest(m), []);
  assert.equal(m.totalDurationSec, 20);
  assert.equal(m.narrationCues.length, 8);
  assert.equal(m.animationEvents.filter((e) => e.kind === "morph").length, 3);
});

test("narration cue with no animation beat rejected", () => {
  const m = clone();
  m.animationEvents = m.animationEvents.filter((e: any) => e.cueId !== "cue-5");
  assert.ok(errs(m).some((e: string) => e.includes("cue-5") && e.includes("no overlapping")));
});

test("freeze > 1s rejected even though brief allowed 2s (Paul threshold)", () => {
  const m = clone();
  // Remove the lock-in beats: picture stands still 7,4s..12,5s.
  m.animationEvents = m.animationEvents.filter((e: any) => !["ev-edges-light", "ev-nodes-beat"].includes(e.id));
  assert.ok(errs(m).some((e: string) => e.includes("freeze") && e.includes("> 1s")));
});

test("freeze of 1,5s passes only if threshold explicitly relaxed to 2s", () => {
  const m = clone();
  m.animationEvents.find((e: any) => e.id === "ev-nodes-beat").startSec = 11.4;
  m.animationEvents.find((e: any) => e.id === "ev-edges-light").endSec = 9.9;
  assert.ok(errs(m).some((e: string) => e.includes("freeze")));
  assert.ok(!validateTimingManifest(m, { maxFreezeSec: 2 }).some((e: string) => e.includes("freeze")));
});

test("visual leading narration by 3,5s rejected (G9)", () => {
  const m = clone();
  const ev = m.animationEvents.find((e: any) => e.id === "ev-vault-drain");
  ev.startSec = 11.5; ev.endSec = 13.5; ev.sceneId = "lockin"; // cue-7 starts 15 -> lead 3,5s
  assert.ok(errs(m).some((e: string) => e.includes("ev-vault-drain") && e.includes("G9")));
});

test("morph without easing rejected", () => {
  const m = clone();
  delete m.animationEvents.find((e: any) => e.id === "ev-morph-bars-network").easing;
  assert.ok(errs(m).some((e: string) => e.includes("ev-morph-bars-network") && e.includes("easing")));
});

test("morph with unknown easing rejected", () => {
  const m = clone();
  m.animationEvents.find((e: any) => e.id === "ev-morph-bars-network").easing = "bounce-whatever";
  assert.ok(errs(m).some((e: string) => e.includes("not in allowed set")));
});

test("morph same-state / snap morph rejected", () => {
  const m = clone();
  const ev = m.animationEvents.find((e: any) => e.id === "ev-morph-network-vault");
  ev.toState = ev.fromState;
  const ev2 = m.animationEvents.find((e: any) => e.id === "ev-morph-vault-recap");
  ev2.endSec = ev2.startSec + 0.1;
  const e = errs(m);
  assert.ok(e.some((x: string) => x.includes("no transformation")));
  assert.ok(e.some((x: string) => x.includes("snap")));
});

test("event ending after scene end rejected (P1/P11 on manifest)", () => {
  const m = clone();
  m.animationEvents.find((e: any) => e.id === "ev-recap-count").endSec = 20.8;
  assert.ok(errs(m).some((e: string) => e.includes("ev-recap-count") && e.includes("scene recap end")));
});

test("event bound to unknown cue / cue with unknown claim rejected", () => {
  const m = clone();
  m.animationEvents[0].cueId = "cue-99";
  m.narrationCues[0].claimIds = ["claim-khong-ton-tai"];
  const e = errs(m);
  assert.ok(e.some((x: string) => x.includes("unknown narration cueId")));
  assert.ok(e.some((x: string) => x.includes("unknown claimId")));
});

test("overlapping narration cues rejected", () => {
  const m = clone();
  m.narrationCues[1].startSec = 2.0;
  assert.ok(errs(m).some((e: string) => e.includes("overlaps previous")));
});
