import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCoferVerticalDesignPlan, validateDesignPlan } from "../src/visual_scenes_vertical.ts";

const clone = () => JSON.parse(JSON.stringify(buildCoferVerticalDesignPlan()));

test("vertical plan passes validator, canvas is true 9:16 1080x1920", () => {
  const plan = buildCoferVerticalDesignPlan();
  assert.deepEqual(validateDesignPlan(plan), []);
  assert.equal(plan.canvas.w, 1080);
  assert.equal(plan.canvas.h, 1920);
  assert.equal(plan.scenes.length, 3);
});

test("hook scene: hero 56,70% punch + proportional labeled bars", () => {
  const s = buildCoferVerticalDesignPlan().scenes[0];
  const hero = s.elements.find((e) => e.kind === "hero_number");
  assert.equal(hero?.label, "56,70%");
  assert.ok((hero?.fontSize ?? 0) >= 200);
  const bars = s.elements.filter((e) => e.kind === "bar");
  assert.equal(bars.length, 3);
  const pxPerPercent = bars.map((b) => b.rect.w / (b.value ?? 1));
  for (const p of pxPerPercent) assert.ok(Math.abs(p - pxPerPercent[0]) < 0.2);
});

test("defect: landscape canvas rejected", () => {
  const p = clone(); p.canvas = { w: 1280, h: 720 };
  assert.ok(validateDesignPlan(p).some((e) => e.includes("9:16")));
});

test("defect: planning label rejected", () => {
  const p = clone(); p.scenes[0].elements[3].label = "CẢNH 1 | MÔ PHỎNG & SƠ ĐỒ CƠ CHẾ";
  assert.ok(validateDesignPlan(p).length > 0);
});

test("defect: KEY footer label rejected", () => {
  const p = clone(); p.scenes[2].elements.push({ id: "f", kind: "text", label: "KEY", rect: { x: 100, y: 1600, w: 200, h: 40 }, fontSize: 32 });
  assert.ok(validateDesignPlan(p).length > 0);
});

test("defect: generic A/B bar rejected", () => {
  const p = clone();
  const bar = p.scenes[0].elements.find((e) => e.kind === "bar"); bar.label = "A";
  assert.ok(validateDesignPlan(p).length > 0);
});

test("defect: unlabeled node and edge rejected", () => {
  const p = clone();
  p.scenes[1].elements.find((e) => e.kind === "node").label = "";
  p.scenes[1].elements.find((e) => e.kind === "edge").label = "";
  assert.ok(validateDesignPlan(p).length >= 2);
});

test("defect: caption overlapping chip rejected", () => {
  const p = clone();
  const chip = p.scenes[0].elements.find((e) => e.kind === "chip");
  chip.rect = { x: 100, y: 1520, w: 190, h: 54 };
  assert.ok(validateDesignPlan(p).some((e) => e.includes("caption")));
});

test("defect: clipped chip text rejected", () => {
  const p = clone();
  const chip = p.scenes[0].elements.find((e) => e.kind === "chip");
  chip.rect.w = 90;
  assert.ok(validateDesignPlan(p).some((e) => e.includes("clipped")));
});

test("defect: tiny font rejected for phone daylight", () => {
  const p = clone();
  p.scenes[1].elements.find((e) => e.kind === "edge").fontSize = 18;
  assert.ok(validateDesignPlan(p).some((e) => e.includes("minimum")));
});

test("defect: element escaping safe zone rejected", () => {
  const p = clone();
  p.scenes[0].elements.find((e) => e.kind === "chip").rect.x = 950;
  assert.ok(validateDesignPlan(p).some((e) => e.includes("safe zone")));
});

test("defect: overlapping text boxes rejected", () => {
  const p = clone();
  const t = p.scenes[2].elements.find((e) => e.id === "tank-note");
  t.rect = { x: 120, y: 980, w: 600, h: 48 };
  assert.ok(validateDesignPlan(p).some((e) => e.includes("overlap")));
});

test("defect: static scene rejected", () => {
  const p = clone();
  for (const e of p.scenes[1].elements) delete e.animation;
  assert.ok(validateDesignPlan(p).some((e) => e.includes("static")));
});

test("network nodes light in loop order, vault drains in beats", () => {
  const plan = buildCoferVerticalDesignPlan();
  const orders = plan.scenes[1].elements.filter((e) => e.kind === "node")
    .map((e) => (e.animation as { order: number }).order).sort();
  assert.deepEqual(orders, [0, 1, 2, 3, 4, 5]);
  const vault = plan.scenes[2].elements.find((e) => e.kind === "vault");
  assert.equal((vault?.animation as { beats: number }).beats, 4);
});
