// Defect-injection tests for the production-plan validator. Each injected
// defect reproduces a failure Paul named on production CREATE b442987
// (verdict c9ed5481): G3 overlay/caption, G5 freeze, G7 chip/clipping,
// G9 visual leading narration, plus P1/P11 + P9 on the production shape.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSampleProductionPlan, validateProductionPlan } from "../src/production_plan.ts";

const clone = () => JSON.parse(JSON.stringify(buildSampleProductionPlan()));
const errs = (p: any) => validateProductionPlan(p);
const scene = (p: any) => p.scenes[0];

test("clean production-shaped plan passes all gates", () => {
  assert.deepEqual(errs(clone()), []);
});

test("P1/P11: grow_count event ending after scene duration rejected", () => {
  const p = clone();
  scene(p).animationEvents.find((e: any) => e.id === "ev-chip-usd").endSec = 5.9;
  assert.ok(errs(p).some((e: string) => e.includes("ev-chip-usd") && e.includes("scene duration")));
});

test("G7: unfinished count-up reports the wrong end-of-scene chip value", () => {
  const p = clone();
  // Reproduce production scene 1: chip reads ~55,98% instead of 56,70%.
  const ev = scene(p).animationEvents.find((e: any) => e.id === "ev-chip-usd");
  ev.startSec = 2.4; ev.endSec = 5.09; // at t=5 fraction ~0,987 -> ~55,98
  assert.ok(errs(p).some((e: string) => e.includes("count-up unfinished") && e.includes("56,70%")));
});

test("P9: USD bar relabelled EUR under USD claim rejected on production shape", () => {
  const p = clone();
  scene(p).elements.find((e: any) => e.id === "bar-usd").label = "EUR — euro";
  assert.ok(errs(p).some((e: string) => e.includes("bar-usd") && e.includes("entity EUR")));
});

test("G3: overlay bbox covering the EUR bar rejected", () => {
  const p = clone();
  scene(p).overlayCues.push({
    id: "ov-bad", text: "Euro yếu hơn hẳn", rect: { x: 96, y: 1180, w: 460, h: 80 },
    startSec: 3.5, endSec: 4.8, fontSize: 36,
  });
  assert.ok(errs(p).some((e: string) => e.includes("ov-bad") && e.includes("bar-eur")));
});

test("G3: overlay clipped off the safe zone rejected", () => {
  const p = clone();
  scene(p).overlayCues[0].rect = { x: 820, y: 1340, w: 420, h: 56 }; // runs past right safe edge
  assert.ok(errs(p).some((e: string) => e.includes("overlay") && e.includes("clipped")));
});

test("G3: stale overlay ending after scene end rejected", () => {
  const p = clone();
  scene(p).overlayCues[0].endSec = 6.2;
  assert.ok(errs(p).some((e: string) => e.includes("stale text")));
});

test("G3: two overlays overlapping space+time with different text rejected", () => {
  const p = clone();
  scene(p).overlayCues.push({
    id: "ov-new", text: "Chữ mới đè chữ cũ", rect: { x: 96, y: 1340, w: 420, h: 56 },
    startSec: 4.0, endSec: 4.95, fontSize: 32,
  });
  assert.ok(errs(p).some((e: string) => e.includes("stale text on stage")));
});

test("G3: caption wrapping to 3 lines rejected (production scene 11)", () => {
  const p = clone();
  scene(p).caption = "USD chiếm 56,70% dự trữ toàn cầu, euro chỉ 20,60%, và khoảng cách này gần như không đổi suốt hai thập kỷ qua — vì sao?";
  assert.ok(errs(p).some((e: string) => e.includes("caption") && e.includes("lines")));
});

test("G7: number clipped at frame edge rejected (gold 1.092,4 defect)", () => {
  const p = clone();
  p.claims.push({ claimId: "gold-price", value: 1092.4, valueLabel: "1.092,4", entity: "GOLD" });
  scene(p).elements.push({
    id: "chip-gold", kind: "chip", label: "Vàng 1.092,4", claimId: "gold-price",
    rect: { x: 900, y: 1340, w: 240, h: 56 }, fontSize: 34, // x+w=1140 > safe edge
  });
  assert.ok(errs(p).some((e: string) => e.includes("chip-gold") && e.includes("clipped")));
});

test("G5: long freeze inside scene rejected (production ~44,6s pattern)", () => {
  const p = clone();
  scene(p).durationSec = 50;
  scene(p).narrationCues = [{ id: "cue-1", text: "Câu kể dài.", startSec: 0, endSec: 50, claimIds: ["cofer-usd-share"] }];
  scene(p).animationEvents = [
    { id: "ev-a", kind: "punch_in", targetId: "hero-number", startSec: 0, endSec: 2.7, cueId: "cue-1", claimId: "cofer-usd-share" },
    { id: "ev-b", kind: "light_beat", targetId: "bar-usd", startSec: 47.3, endSec: 50, cueId: "cue-1", claimId: "cofer-usd-share" },
  ];
  scene(p).overlayCues = [];
  assert.ok(errs(p).some((e: string) => e.includes("freeze 44.60s")));
});

test("G5: scene with no declared animation timing rejected", () => {
  const p = clone();
  scene(p).animationEvents = [];
  assert.ok(errs(p).some((e: string) => e.includes("no animation events")));
});

test("G9: visual leading narration by 3,5s rejected (production defect)", () => {
  const p = clone();
  const ev = scene(p).animationEvents.find((e: any) => e.id === "ev-bar-eur");
  ev.startSec = 0; ev.endSec = 1.3; // cue-2 starts at 2,5 -> leads 2,5s... push cue later
  scene(p).narrationCues[1].startSec = 3.5; scene(p).narrationCues[1].endSec = 5;
  assert.ok(errs(p).some((e: string) => e.includes("ev-bar-eur") && e.includes("G9")));
});

test("G9 boundary: lead of exactly 0,5s passes, 0,51s fails", () => {
  const ok = clone();
  const evOk = scene(ok).animationEvents.find((e: any) => e.id === "ev-bar-usd");
  evOk.startSec = 2.0; // cue-2 at 2,5 -> lead 0,5
  assert.ok(!errs(ok).some((e: string) => e.includes("G9")));
  const bad = clone();
  scene(bad).animationEvents.find((e: any) => e.id === "ev-bar-usd").startSec = 1.99;
  assert.ok(errs(bad).some((e: string) => e.includes("G9")));
});

test("narration cue with no visual beat rejected", () => {
  const p = clone();
  scene(p).narrationCues.push({ id: "cue-3", text: "Câu kể không có hình.", startSec: 4.9, endSec: 5, claimIds: [] });
  for (const ev of scene(p).animationEvents) if (ev.endSec > 4.85) ev.endSec = 4.85;
  assert.ok(errs(p).some((e: string) => e.includes("cue-3") && e.includes("no overlapping")));
});

test("morph without easing / same-state morph rejected", () => {
  const p = clone();
  scene(p).animationEvents.push({ id: "ev-morph", kind: "morph", targetId: "bars", startSec: 4.5, endSec: 5, cueId: "cue-2", fromState: "bars", toState: "bars" });
  const e = errs(p);
  assert.ok(e.some((x: string) => x.includes("ev-morph") && x.includes("easing")));
  assert.ok(e.some((x: string) => x.includes("ev-morph") && x.includes("no transformation")));
});

test("overlay number not matching its claim rejected", () => {
  const p = clone();
  scene(p).overlayCues[0] = {
    id: "ov-num", text: "USD 55,98%", rect: { x: 96, y: 1340, w: 420, h: 56 },
    startSec: 3.4, endSec: 4.9, fontSize: 32, claimId: "cofer-usd-share",
  };
  assert.ok(errs(p).some((e: string) => e.includes("ov-num") && e.includes("does not match")));
});
