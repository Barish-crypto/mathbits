import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildCoferVerticalDesignPlan, validateDesignPlan, wrapTextLines,
  CAPTION_MAX_LINES, CAPTION_PAD_X,
} from "../src/visual_scenes_vertical.ts";

const clone = () => JSON.parse(JSON.stringify(buildCoferVerticalDesignPlan()));
const errorsOf = (p: any) => validateDesignPlan(p);

// --- clean plan + layout facts ------------------------------------------------

test("vertical plan passes validator, canvas is true 9:16 1080x1920", () => {
  const plan = buildCoferVerticalDesignPlan();
  assert.deepEqual(validateDesignPlan(plan), []);
  assert.equal(plan.canvas.w, 1080);
  assert.equal(plan.canvas.h, 1920);
  assert.equal(plan.scenes.length, 3);
});

test("hook scene: hero 56,70% punch + proportional labeled bars, chip clear of bar tail", () => {
  const s = buildCoferVerticalDesignPlan().scenes[0];
  const hero = s.elements.find((e) => e.kind === "hero_number");
  assert.equal(hero?.label, "56,70%");
  assert.ok((hero?.fontSize ?? 0) >= 200);
  const bars = s.elements.filter((e) => e.kind === "bar");
  assert.equal(bars.length, 3);
  const pxPerPercent = bars.map((b) => b.rect.w / (b.value ?? 1));
  for (const p of pxPerPercent) assert.ok(Math.abs(p - pxPerPercent[0]) < 0.2);
  // Visible width ratio USD/EUR equals value ratio 56,70/20,60 ≈ 2,75.
  const usd = bars.find((b) => b.id === "bar-usd")!;
  const eur = bars.find((b) => b.id === "bar-eur")!;
  assert.ok(Math.abs(usd.rect.w / eur.rect.w - 56.7 / 20.6) < 0.02);
  // Every chip starts strictly after its bar tail (no covered tail).
  for (const chip of s.elements.filter((e) => e.kind === "chip")) {
    const bar = s.elements.find((e) => e.id === chip.forId)!;
    assert.ok(chip.rect.x >= bar.rect.x + bar.rect.w, `${chip.id} covers ${bar.id} tail`);
    assert.equal(chip.claimId, bar.claimId);
  }
});

test("every caption wraps to at most 2 lines at declared font/width", () => {
  const plan = buildCoferVerticalDesignPlan();
  for (const s of plan.scenes) {
    const lines = wrapTextLines(s.caption, s.captionFontSize, plan.zones.caption.w - 2 * CAPTION_PAD_X);
    assert.ok(lines.length <= CAPTION_MAX_LINES, `${s.id} caption ${lines.length} lines`);
  }
});

test("network nodes light in loop order, vault drains in beats (downward)", () => {
  const plan = buildCoferVerticalDesignPlan();
  const orders = plan.scenes[1].elements.filter((e) => e.kind === "node")
    .map((e) => (e.animation as { order: number }).order).sort();
  assert.deepEqual(orders, [0, 1, 2, 3, 4, 5]);
  const vault = plan.scenes[2].elements.find((e) => e.kind === "vault");
  const a = vault?.animation as { beats: number; fromLevel: number; toLevel: number };
  assert.equal(a.beats, 4);
  assert.ok(a.toLevel < a.fromLevel);
});

// --- round-1/2 defect injections (kept) ---------------------------------------

test("defect: landscape canvas rejected", () => {
  const p = clone(); p.canvas = { w: 1280, h: 720 };
  assert.ok(errorsOf(p).some((e) => e.includes("9:16")));
});

test("defect: planning label rejected", () => {
  const p = clone(); p.scenes[0].elements[3].label = "CẢNH 1 | MÔ PHỎNG & SƠ ĐỒ CƠ CHẾ";
  assert.ok(errorsOf(p).length > 0);
});

test("defect: KEY footer label rejected", () => {
  const p = clone(); p.scenes[2].elements.push({ id: "f", kind: "text", label: "KEY", rect: { x: 100, y: 1600, w: 200, h: 40 }, fontSize: 32 });
  assert.ok(errorsOf(p).length > 0);
});

test("defect: generic A/B bar rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.kind === "bar").label = "A";
  assert.ok(errorsOf(p).length > 0);
});

test("defect: unlabeled node and edge rejected", () => {
  const p = clone();
  p.scenes[1].elements.find((e: any) => e.kind === "node").label = "";
  p.scenes[1].elements.find((e: any) => e.kind === "edge").label = "";
  assert.ok(errorsOf(p).length >= 2);
});

test("defect: caption overlapping chip rejected", () => {
  const p = clone();
  const chip = p.scenes[0].elements.find((e: any) => e.kind === "chip");
  chip.rect = { x: 100, y: 1560, w: 190, h: 54 };
  assert.ok(errorsOf(p).some((e) => e.includes("caption")));
});

test("defect: clipped chip text rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.kind === "chip").rect.w = 90;
  assert.ok(errorsOf(p).some((e) => e.includes("clipped")));
});

test("defect: tiny font rejected for phone daylight", () => {
  const p = clone();
  p.scenes[1].elements.find((e: any) => e.kind === "edge").fontSize = 18;
  assert.ok(errorsOf(p).some((e) => e.includes("minimum")));
});

test("defect: element escaping safe zone rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.kind === "chip").rect.x = 950;
  assert.ok(errorsOf(p).some((e) => e.includes("safe zone")));
});

test("defect: overlapping text boxes rejected", () => {
  const p = clone();
  p.scenes[2].elements.find((e: any) => e.id === "tank-note").rect = { x: 120, y: 986, w: 600, h: 48 };
  assert.ok(errorsOf(p).some((e) => e.includes("overlap")));
});

test("defect: static scene rejected", () => {
  const p = clone();
  for (const e of p.scenes[1].elements) delete e.animation;
  assert.ok(errorsOf(p).some((e) => e.includes("static")));
});

// --- G7 defect injections (Paul verdict 307871f3: all five used to pass) -----

test("G7a defect: reserve vault filling up instead of draining rejected", () => {
  const p = clone();
  const vault = p.scenes[2].elements.find((e: any) => e.id === "vault");
  vault.animation.fromLevel = 0.42;
  vault.animation.toLevel = 0.88;
  vault.level = 0.88;
  assert.ok(errorsOf(p).some((e) => e.includes("drain down")), errorsOf(p).join("\n"));
});

test("G7b defect: USD/EUR bar widths swapped rejected (proportion)", () => {
  const p = clone();
  const usd = p.scenes[0].elements.find((e: any) => e.id === "bar-usd");
  const eur = p.scenes[0].elements.find((e: any) => e.id === "bar-eur");
  [usd.rect.w, eur.rect.w] = [eur.rect.w, usd.rect.w];
  assert.ok(errorsOf(p).some((e) => e.includes("not proportional")), errorsOf(p).join("\n"));
});

test("G7c defect: chip 20,60% attached to the 56,70 bar rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "chip-usd").label = "20,60%";
  assert.ok(errorsOf(p).some((e) => e.includes("does not match claim")), errorsOf(p).join("\n"));
});

test("G7c defect: chip claimId swapped to EUR claim on USD bar rejected", () => {
  const p = clone();
  const chip = p.scenes[0].elements.find((e: any) => e.id === "chip-usd");
  chip.claimId = "cofer-eur-share";
  chip.label = "20,60%";
  assert.ok(errorsOf(p).some((e) => e.includes("label-value mismatch")), errorsOf(p).join("\n"));
});

test("G7d defect: topic pill clipped out of safe zone rejected", () => {
  const p = clone();
  p.scenes[0].elements.push({
    id: "topic-pill", kind: "pill", label: "Dự trữ toàn cầu",
    rect: { x: 920, y: 340, w: 260, h: 54 }, fontSize: 32,
  });
  assert.ok(errorsOf(p).some((e) => e.includes("topic-pill") && e.includes("safe zone")), errorsOf(p).join("\n"));
});

test("G7d defect: grammar/scene-type name on a pill rejected", () => {
  const p = clone();
  p.scenes[0].elements.push({
    id: "topic-pill", kind: "pill", label: "bar_chart grammar",
    rect: { x: 96, y: 340, w: 340, h: 54 }, fontSize: 32,
  });
  assert.ok(errorsOf(p).some((e) => e.includes("grammar")), errorsOf(p).join("\n"));
});

test("G7e defect: edge label bbox moved onto a node rejected", () => {
  const p = clone();
  const edge = p.scenes[1].elements.find((e: any) => e.kind === "edge");
  const node = p.scenes[1].elements.find((e: any) => e.id === edge.toId);
  edge.labelRect = { x: node.rect.x + 40, y: node.rect.y + 30, w: edge.labelRect.w, h: 52 };
  assert.ok(errorsOf(p).some((e) => e.includes("overlaps data element")), errorsOf(p).join("\n"));
});

test("G7e defect: text label covering a bar rejected", () => {
  const p = clone();
  const label = p.scenes[0].elements.find((e: any) => e.id === "label-usd");
  label.rect = { x: 96, y: 1010, w: 640, h: 44 }; // exactly over bar-usd
  assert.ok(errorsOf(p).some((e) => e.includes("overlaps data element")), errorsOf(p).join("\n"));
});

// --- claimId gates -------------------------------------------------------------

test("claim defect: bar without claimId rejected", () => {
  const p = clone();
  delete p.scenes[0].elements.find((e: any) => e.id === "bar-usd").claimId;
  assert.ok(errorsOf(p).some((e) => e.includes("claimId")), errorsOf(p).join("\n"));
});

test("claim defect: duplicate claimId rejected", () => {
  const p = clone();
  p.claims.push({ claimId: "cofer-usd-share", value: 56.7, valueLabel: "56,70%" });
  assert.ok(errorsOf(p).some((e) => e.includes("duplicate claimId")), errorsOf(p).join("\n"));
});

test("claim defect: unknown claimId on element rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "hero-number").claimId = "cofer-unknown";
  assert.ok(errorsOf(p).some((e) => e.includes("unknown claimId")), errorsOf(p).join("\n"));
});

test("claim defect: caption number not matching declared claim rejected", () => {
  const p = clone();
  p.scenes[0].caption = "USD chiếm 57,70% dự trữ toàn cầu, euro chỉ 20,60% — vì sao?";
  assert.ok(errorsOf(p).some((e) => e.includes("does not match any declared claim")), errorsOf(p).join("\n"));
});

test("claim defect: unclaimed number in title rejected", () => {
  const p = clone();
  p.scenes[1].title = "6 vòng khóa giữ USD\nở trung tâm";
  assert.ok(errorsOf(p).some((e) => e.includes("does not match any declared claim")), errorsOf(p).join("\n"));
});

// --- caption cap + chip-over-bar ----------------------------------------------

test("defect: caption wrapping to 3 lines rejected", () => {
  const p = clone();
  p.scenes[2].caption =
    "Muốn tỷ giá không đổi, ngân hàng trung ương phải bán dự trữ mỗi khi thị trường đẩy giá đi xa hơn nữa.";
  assert.ok(errorsOf(p).some((e) => e.includes("lines > 2")), errorsOf(p).join("\n"));
});

test("defect: chip covering the bar tail rejected", () => {
  const p = clone();
  const bar = p.scenes[0].elements.find((e: any) => e.id === "bar-usd");
  const chip = p.scenes[0].elements.find((e: any) => e.id === "chip-usd");
  chip.rect.x = bar.rect.x + bar.rect.w - 104; // the old ~104px covered tail
  assert.ok(errorsOf(p).some((e) => e.includes("overlaps data element")), errorsOf(p).join("\n"));
});

// --- verdict c9ed5481: P1/P11 animation end <= scene duration ---------------

test("P1: grow_count ending after scene duration is rejected (chip unfinished)", () => {
  const p = clone();
  const chip = p.scenes[0].elements.find((e: any) => e.id === "chip-usd");
  chip.animation.end = p.scenes[0].durationSec + 0.8; // count-up still running at scene end
  assert.ok(errorsOf(p).some((e: string) => e.includes("chip-usd") && e.includes("scene duration")));
});

test("P11 variant: bar grow_count overrun + slide_lock overrun rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "bar-eur").animation.end = 3.4;
  p.scenes[2].elements.find((e: any) => e.id === "knob").animation.end = 3.6;
  const errs = errorsOf(p);
  assert.ok(errs.some((e: string) => e.includes("bar-eur") && e.includes("scene duration")));
  assert.ok(errs.some((e: string) => e.includes("knob") && e.includes("scene duration")));
});

test("animation timing: negative start and end<=start rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "hero-number").animation.start = -0.5;
  p.scenes[0].elements.find((e: any) => e.id === "coin-hero").animation.end = 0.05;
  const errs = errorsOf(p);
  assert.ok(errs.some((e: string) => e.includes("hero-number") && e.includes("< 0")));
  assert.ok(errs.some((e: string) => e.includes("coin-hero") && e.includes("<= start")));
});

test("animation ending exactly at scene duration passes", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "chip-usd").animation.end = p.scenes[0].durationSec;
  assert.deepEqual(errorsOf(p), []);
});

// --- verdict c9ed5481: P9 label entity <-> claim binding --------------------

test("P9: USD bar relabelled 'EUR — euro' (claimId kept USD) is rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "bar-usd").label = "EUR — euro";
  assert.ok(errorsOf(p).some((e: string) => e.includes("bar-usd") && e.includes("entity")));
});

test("P9 reverse: EUR bar relabelled 'USD — đô la Mỹ' is rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "bar-eur").label = "USD — đô la Mỹ";
  assert.ok(errorsOf(p).some((e: string) => e.includes("bar-eur") && e.includes("entity")));
});

test("P9 chip variant: chip naming the wrong entity is rejected", () => {
  const p = clone();
  const chip = p.scenes[0].elements.find((e: any) => e.id === "chip-usd");
  chip.label = "EUR 56,70%";
  chip.rect.w = 280; chip.rect.x = 760; // keep box fit/overlap clean, isolate entity defect
  assert.ok(errorsOf(p).some((e: string) => e.includes("chip-usd") && e.includes("entity EUR")));
});

test("P9 hero variant: hero number naming euro under USD claim is rejected", () => {
  const p = clone();
  const hero = p.scenes[0].elements.find((e: any) => e.id === "hero-number");
  hero.label = "euro 56,70%";
  assert.ok(errorsOf(p).some((e: string) => e.includes("hero-number") && e.includes("entity EUR")));
});

test("P9 label-text variant: bar name label swapped to EUR is rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "label-usd").label = "EUR — euro";
  assert.ok(errorsOf(p).some((e: string) => e.includes("label-usd") && e.includes("entity")));
});

test("bar label naming no entity at all is rejected (swap cannot hide)", () => {
  const p = clone();
  p.scenes[0].elements.find((e: any) => e.id === "bar-usd").label = "Đồng tiền dẫn đầu";
  assert.ok(errorsOf(p).some((e: string) => e.includes("bar-usd") && e.includes("does not name")));
});

test("claim without entity on a bar is rejected (gate cannot run)", () => {
  const p = clone();
  delete p.claims.find((c: any) => c.claimId === "cofer-usd-share").entity;
  assert.ok(errorsOf(p).some((e: string) => e.includes("declares no entity")));
});

// --- freeze gate -------------------------------------------------------------

test("freeze: scene with motion only in first second is rejected", () => {
  const p = clone();
  const s = p.scenes[0];
  for (const el of s.elements) {
    if (el.animation && "start" in el.animation) { el.animation.start = 0; el.animation.end = 0.8; }
    if (el.animation?.type === "float_glow") el.animation = { type: "fade_rise", start: 0, end: 0.8 };
  }
  assert.ok(errorsOf(p).some((e: string) => e.includes("freeze") && e.includes("tail")));
});

test("freeze: head gap before first motion > 1s is rejected", () => {
  const p = clone();
  const s = p.scenes[2];
  for (const el of s.elements) {
    if (el.animation && "start" in el.animation) { el.animation.start += 1.6; el.animation.end = Math.min(3, el.animation.end + 1.6); }
    if (el.animation?.type === "float_glow") el.animation = { type: "fade_rise", start: 1.6, end: 2.4 };
  }
  assert.ok(errorsOf(p).some((e: string) => e.includes("freeze")));
});
