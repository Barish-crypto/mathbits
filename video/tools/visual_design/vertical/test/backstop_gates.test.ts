// Backstop defect-injection tests — verdicts 64d945e8 (package b5538bd3)
// and e75d9602 (package 2c555f6b). Paul injected 31 cases outside the
// previous test suite and the production validator let them through;
// every case class he named is reproduced here and must REJECT, while the
// clean production plan / timing manifest / DesignPlan still pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSampleProductionPlan, validateProductionPlan } from "../src/production_plan.ts";
import { buildSampleTimingManifest, validateTimingManifest } from "../src/timing_manifest.ts";
import { buildCoferVerticalDesignPlan, validateDesignPlan } from "../src/visual_scenes_vertical.ts";

const cloneP = () => JSON.parse(JSON.stringify(buildSampleProductionPlan()));
const cloneM = () => JSON.parse(JSON.stringify(buildSampleTimingManifest()));
const cloneD = () => JSON.parse(JSON.stringify(buildCoferVerticalDesignPlan()));
const scene = (p: any) => p.scenes[0];
const el = (p: any, id: string) => scene(p).elements.find((e: any) => e.id === id);
const evP = (p: any, id: string) => scene(p).animationEvents.find((e: any) => e.id === id);
const evM = (m: any, id: string) => m.animationEvents.find((e: any) => e.id === id);
const has = (errs: string[], ...subs: string[]) =>
  errs.some((e) => subs.every((s) => e.includes(s)));

// ---------- G2 learner text at production parity (diacritic-insensitive) --
test("backstop G2: unaccented 'MO PHONG & SO DO CO CHE' overlay rejected", () => {
  const p = cloneP();
  scene(p).overlayCues[0].text = "MO PHONG & SO DO CO CHE";
  assert.ok(has(validateProductionPlan(p), "planning/grammar"));
});
test("backstop G2: accented 'MÔ PHỎNG & SƠ ĐỒ CƠ CHẾ' overlay rejected", () => {
  const p = cloneP();
  scene(p).overlayCues[0].text = "MÔ PHỎNG & SƠ ĐỒ CƠ CHẾ";
  assert.ok(has(validateProductionPlan(p), "planning/grammar"));
});
test("backstop G2: caption 'Nguyen ly van hanh' (unaccented) rejected", () => {
  const p = cloneP();
  scene(p).caption = "Nguyen ly van hanh";
  scene(p).captionClaimIds = [];
  assert.ok(has(validateProductionPlan(p), "caption", "planning/grammar"));
});
test("backstop G2: caption 'Nguyên lý vận hành' rejected", () => {
  const p = cloneP();
  scene(p).caption = "Nguyên lý vận hành";
  scene(p).captionClaimIds = [];
  assert.ok(has(validateProductionPlan(p), "caption", "planning/grammar"));
});
test("backstop G2: pill labelled visual_intent rejected", () => {
  const p = cloneP();
  scene(p).elements.push({ id: "pill-intent", kind: "pill", label: "visual_intent",
    rect: { x: 96, y: 1340, w: 420, h: 56 }, fontSize: 32 });
  scene(p).overlayCues = [];
  assert.ok(has(validateProductionPlan(p), "pill-intent", "planning/grammar"));
});
test("backstop G2: scene-number label 'CẢNH 3' overlay rejected", () => {
  const p = cloneP();
  scene(p).overlayCues[0].text = "CẢNH 3 | Dự trữ toàn cầu";
  assert.ok(has(validateProductionPlan(p), "planning/grammar"));
});
test("backstop G2: footer KEY overlay rejected", () => {
  const p = cloneP();
  scene(p).overlayCues[0].text = "KEY";
  assert.ok(has(validateProductionPlan(p), "planning/grammar"));
});
test("backstop G2: planning text in production title rejected", () => {
  const p = cloneP();
  scene(p).title = "CANH 1 | MO PHONG & SO DO CO CHE";
  scene(p).titleClaimIds = [];
  assert.ok(has(validateProductionPlan(p), "title", "planning/grammar"));
});
test("backstop G2: DesignPlan title/caption unaccented planning text rejected", () => {
  const d = cloneD();
  d.scenes[0].title = "MO PHONG & SO DO CO CHE";
  d.scenes[0].titleClaimIds = [];
  d.scenes[1].caption = "Nguyen ly van hanh";
  d.scenes[1].captionClaimIds = [];
  const errs = validateDesignPlan(d);
  assert.ok(has(errs, "title", "planning/grammar"));
  assert.ok(has(errs, "caption", "planning/grammar"));
});

// ---------- P9 entity mandatory -------------------------------------------
test("backstop P9: claim entity dropped + bar relabelled EUR rejected", () => {
  const p = cloneP();
  delete p.claims[0].entity;
  el(p, "bar-usd").label = "EUR — euro";
  const errs = validateProductionPlan(p);
  assert.ok(has(errs, "bar-usd", "declares no entity"));
});
test("backstop P9: chip claim without entity rejected", () => {
  const p = cloneP();
  delete p.claims[1].entity;
  assert.ok(has(validateProductionPlan(p), "chip-eur", "declares no entity"));
});
test("backstop P9: hero claim without entity rejected", () => {
  const p = cloneP();
  delete p.claims[0].entity;
  assert.ok(has(validateProductionPlan(p), "hero-number", "declares no entity"));
});

// ---------- G7 ratio / G6 generic ------------------------------------------
test("backstop G7: USD/EUR bar widths swapped rejected (ratio gate)", () => {
  const p = cloneP();
  el(p, "bar-usd").rect.w = 253;
  el(p, "bar-eur").rect.w = 697;
  el(p, "chip-eur").rect.x = 811; // keep chip clear so ratio is the defect
  assert.ok(has(validateProductionPlan(p), "bar widths not proportional"));
});
test("backstop G6: generic A bar label rejected", () => {
  const p = cloneP();
  el(p, "bar-usd").label = "A";
  assert.ok(has(validateProductionPlan(p), "generic A/B"));
});
test("backstop G6: generic B node rejected", () => {
  const p = cloneP();
  scene(p).elements.push({ id: "node-b", kind: "node", label: "B",
    rect: { x: 96, y: 1340, w: 320, h: 90 }, fontSize: 34 });
  scene(p).overlayCues = [];
  const errs = validateProductionPlan(p);
  assert.ok(has(errs, "node-b", "generic A/B") || has(errs, "node-b", "without a real label"));
});
test("backstop G6: unlabelled node rejected", () => {
  const p = cloneP();
  scene(p).elements.push({ id: "node-x", kind: "node",
    rect: { x: 96, y: 1340, w: 320, h: 90 }, fontSize: 34 });
  scene(p).overlayCues = [];
  assert.ok(has(validateProductionPlan(p), "node-x", "without a real label"));
});

// ---------- Overlap: every solid pair + zones ------------------------------
test("backstop overlap: overlay over text label rejected", () => {
  const p = cloneP();
  scene(p).overlayCues[0].rect = { x: 96, y: 950, w: 420, h: 56 }; // over label-usd
  assert.ok(has(validateProductionPlan(p), "overlay", "label-usd"));
});
test("backstop overlap: overlay over title zone rejected", () => {
  const p = cloneP();
  scene(p).overlayCues[0].rect = { x: 96, y: 120, w: 420, h: 56 };
  assert.ok(has(validateProductionPlan(p), "overlay overlaps title"));
});
test("backstop overlap: chip under/over its bar rejected", () => {
  const p = cloneP();
  el(p, "chip-usd").rect = { x: 400, y: 1014, w: 190, h: 54 }; // on top of bar-usd
  assert.ok(has(validateProductionPlan(p), "chip-usd", "bar-usd", "overlap"));
});
test("backstop overlap: bar inside caption zone rejected", () => {
  const p = cloneP();
  el(p, "bar-eur").rect.y = 1540;
  el(p, "chip-eur").rect.y = 1544;
  assert.ok(has(validateProductionPlan(p), "bar-eur", "caption zone"));
});
test("backstop overlap: hero inside caption zone rejected", () => {
  const p = cloneP();
  el(p, "hero-number").rect = { x: 72, y: 1460, w: 936, h: 270 };
  assert.ok(has(validateProductionPlan(p), "hero-number", "caption zone"));
});
test("backstop overlap: bar over bar rejected", () => {
  const p = cloneP();
  el(p, "bar-eur").rect.y = 1010; // same row as bar-usd
  assert.ok(has(validateProductionPlan(p), "bar-usd", "bar-eur", "overlap"));
});
test("backstop overlap: text over text rejected", () => {
  const p = cloneP();
  el(p, "label-eur").rect.y = 958; // same box as label-usd
  assert.ok(has(validateProductionPlan(p), "label-usd", "label-eur", "overlap"));
});

// ---------- G9 production: lag, claim sync, speech, caption entity --------
test("backstop G9: animation finishing 2,3s after its cue rejected (lag)", () => {
  const p = cloneP();
  scene(p).durationSec = 8;
  evP(p, "ev-bar-eur").endSec = 7.3; // cue-2 ends 5,0 -> lag 2,3s
  assert.ok(has(validateProductionPlan(p), "ev-bar-eur", "lags narration cue"));
});
test("backstop G9: lag boundary 0,5s passes, 0,51s fails", () => {
  const ok = cloneP();
  scene(ok).durationSec = 6;
  evP(ok, "ev-bar-eur").endSec = 5.5;
  assert.ok(!validateProductionPlan(ok).some((e) => e.includes("lags narration")));
  const bad = cloneP();
  scene(bad).durationSec = 6;
  evP(bad, "ev-bar-eur").endSec = 5.51;
  assert.ok(has(validateProductionPlan(bad), "lags narration cue"));
});
test("backstop G9: EUR event bound to USD cue rejected (claim sync)", () => {
  const p = cloneP();
  evP(p, "ev-bar-eur").cueId = "cue-1"; // cue-1 claims USD only
  assert.ok(has(validateProductionPlan(p), "ev-bar-eur", "event/cue claim sync"));
});
test("backstop G9: event without claimId rejected", () => {
  const p = cloneP();
  delete evP(p, "ev-bar-usd").claimId;
  assert.ok(has(validateProductionPlan(p), "ev-bar-usd", "no claimId"));
});
test("backstop G9: cue of 45 words in 2,5s rejected (speech sanity)", () => {
  const p = cloneP();
  scene(p).narrationCues[0].text = Array(45).fill("dự").join(" ");
  assert.ok(has(validateProductionPlan(p), "cue-1", "speech rate"));
});
test("backstop G9: caption naming EUR under USD-only claim rejected (no number)", () => {
  const p = cloneP();
  scene(p).caption = "Euro vẫn đứng sau rất xa.";
  scene(p).captionClaimIds = ["cofer-usd-share"];
  assert.ok(has(validateProductionPlan(p), "caption", "entity EUR"));
});
test("backstop G9: narration cues overlapping by 0,01s rejected", () => {
  const p = cloneP();
  scene(p).narrationCues[1].startSec = 2.49;
  assert.ok(has(validateProductionPlan(p), "cue-2", "overlaps previous"));
});
test("backstop: morph of 4s rejected in production plan", () => {
  const p = cloneP();
  scene(p).animationEvents.push({ id: "ev-morph-long", kind: "morph", targetId: "bars",
    startSec: 0.5, endSec: 4.5, cueId: "cue-2", claimId: "cofer-usd-share",
    easing: "ease-in-out", fromState: "bars", toState: "network" });
  assert.ok(has(validateProductionPlan(p), "ev-morph-long", "morph duration 4.00s"));
});
test("backstop: overlay naming EUR without claimId rejected", () => {
  const p = cloneP();
  scene(p).overlayCues[0].text = "EUR yếu hơn hẳn";
  assert.ok(has(validateProductionPlan(p), "overlay", "entity EUR", "no claimId"));
});
test("backstop: text element naming EUR without claimId rejected", () => {
  const p = cloneP();
  delete el(p, "label-eur").claimId;
  assert.ok(has(validateProductionPlan(p), "label-eur", "entity EUR", "no claimId"));
});
test("backstop G5: repeated declared pulses cannot fill a freeze", () => {
  const p = cloneP();
  scene(p).animationEvents = scene(p).animationEvents.filter(
    (e: any) => ["ev-hero", "ev-hero-count"].includes(e.id));
  for (let i = 0; i < 3; i++) {
    scene(p).animationEvents.push({ id: `ev-pulse-${i}`, kind: "pulse", targetId: "bar-usd",
      startSec: 2.4 + i * 0.87, endSec: 3.27 + i * 0.87, cueId: "cue-2", claimId: "cofer-usd-share" });
  }
  const errs = validateProductionPlan(p);
  assert.ok(has(errs, "freeze"));
});
test("backstop title timing: title leading its cue by 2s rejected", () => {
  const p = cloneP();
  scene(p).titleCueId = "cue-2";
  scene(p).titleStartSec = 0.5; // cue-2 starts 2,5
  assert.ok(has(validateProductionPlan(p), "title", "leading its narration cue"));
});

// ---------- Manifest gates (package 2c555f6b) ------------------------------
test("backstop manifest: bars finishing 2,3s after cue rejected (lag)", () => {
  const m = cloneM();
  evM(m, "ev-bars-grow").endSec = 7.8; // cue-2 ends 5,5 -> lag 2,3s
  assert.ok(has(validateTimingManifest(m), "ev-bars-grow", "lags narration cue"));
});
test("backstop manifest: lag boundary 0,5s passes, 0,51s fails", () => {
  const ok = cloneM();
  evM(ok, "ev-bars-grow").endSec = 6.0;
  assert.ok(!validateTimingManifest(ok).some((e) => e.includes("lags narration")));
  const bad = cloneM();
  evM(bad, "ev-bars-grow").endSec = 6.01;
  assert.ok(has(validateTimingManifest(bad), "lags narration cue"));
});
test("backstop manifest: number 99,99% in cue text not matching claim rejected", () => {
  const m = cloneM();
  m.narrationCues[1].text = "Đô la Mỹ chiếm 99,99%, euro chỉ 20,60%.";
  assert.ok(has(validateTimingManifest(m), "cue cue-2", "99.99"));
});
test("backstop manifest: numeric cue with empty claimIds rejected", () => {
  const m = cloneM();
  m.narrationCues[1].claimIds = [];
  assert.ok(has(validateTimingManifest(m), "cue cue-2", "does not match any declared claim"));
});
test("backstop manifest: cue naming EUR without EUR claim rejected", () => {
  const m = cloneM();
  m.narrationCues[1].claimIds = ["cofer-usd-share"];
  assert.ok(has(validateTimingManifest(m), "cue cue-2", "entity EUR"));
});
test("backstop manifest: 48 words in a short cue rejected (speech sanity)", () => {
  const m = cloneM();
  m.narrationCues[1].text = Array(48).fill("dự").join(" ");
  assert.ok(has(validateTimingManifest(m), "cue cue-2", "speech rate"));
});
test("backstop manifest: cues overlapping by 0,01s rejected", () => {
  const m = cloneM();
  m.narrationCues[1].startSec = 3.09; // cue-1 ends 3,1
  assert.ok(has(validateTimingManifest(m), "cue cue-2", "overlaps previous"));
});
test("backstop manifest: repeated pulses cannot fill a freeze", () => {
  const m = cloneM();
  m.animationEvents = m.animationEvents.filter(
    (e: any) => !["ev-edges-light", "ev-nodes-beat"].includes(e.id));
  for (let i = 0; i < 5; i++) {
    m.animationEvents.push({ id: `ev-pulse-${i}`, kind: "pulse", sceneId: "lockin",
      cueId: i < 3 ? "cue-4" : "cue-5", claimId: "cofer-usd-share", targetId: "nodes",
      startSec: 7.8 + i, endSec: 8.8 + i });
  }
  assert.ok(has(validateTimingManifest(m), "freeze"));
});
test("backstop manifest: event without claimId rejected", () => {
  const m = cloneM();
  delete evM(m, "ev-bars-grow").claimId;
  assert.ok(has(validateTimingManifest(m), "ev-bars-grow", "no claimId"));
});
test("backstop manifest: EUR event bound to USD-only cue rejected", () => {
  const m = cloneM();
  evM(m, "ev-bars-eur").cueId = "cue-1";
  assert.ok(has(validateTimingManifest(m), "ev-bars-eur", "event/cue claim sync"));
});
test("backstop manifest: lock-in title at 6,0s leading cue-4 rejected (Paul case)", () => {
  const m = cloneM();
  m.titleCues.find((t: any) => t.id === "title-lockin").startSec = 6.0; // cue-4 at 7,8
  assert.ok(has(validateTimingManifest(m), "title-lockin", "leading its narration cue"));
});
test("backstop manifest: title naming USD without claim rejected", () => {
  const m = cloneM();
  m.titleCues[0].claimIds = [];
  assert.ok(has(validateTimingManifest(m), "title-hook", "entity USD"));
});
test("backstop manifest: scene titles without titleCues rejected", () => {
  const m = cloneM();
  m.titleCues = [];
  assert.ok(has(validateTimingManifest(m), "no titleCues"));
});
test("backstop manifest: morph of 4s rejected", () => {
  const m = cloneM();
  const ev = evM(m, "ev-morph-bars-network");
  ev.startSec = 5.5; ev.endSec = 9.5;
  assert.ok(has(validateTimingManifest(m), "ev-morph-bars-network", "morph duration 4.00s"));
});
test("backstop manifest sample: every cue speakable (<= 4,5 words/s)", () => {
  const m = buildSampleTimingManifest();
  for (const c of m.narrationCues) {
    const words = c.text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    const rate = words / (c.endSec - c.startSec);
    assert.ok(rate <= 4.5, `${c.id} rate ${rate.toFixed(2)} words/s`);
  }
  assert.deepEqual(validateTimingManifest(m), []);
});
