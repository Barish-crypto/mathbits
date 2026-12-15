import { test } from "node:test";
import assert from "node:assert/strict";
import { presentWarnings } from "./warningPresentation.js";

// Exact Chameleon job warnings Abigail pasted 2026-12-15.
const CHAMELEON = [
  "SaaS credits low: 5 remaining on plan free",
  'P1_COVERAGE_LEGACY: No P1 curated semantic for "Chameleon Camouflage Myth"; using the existing M8.10 semantic pipeline (not claimed as P1 curated).',
  "TOPIC_BRIEF: Ngoài curated/thuật toán executable: chỉ làm explainer dựa trên claim canonical đã qua domain check, không khẳng định số liệu ngoài bằng chứng.",
  "TOPIC_BRIEF_DOWNGRADED: explainer_only — Ngoài curated/thuật toán executable: chỉ làm explainer dựa trên claim canonical đã qua domain check, không khẳng định số liệu ngoài bằng chứng.",
  "DESIGN_PLAN_RENDER: DesignPlan C_explainer_voice/concept_explainer lái render: 90s, 15 planned scenes, audio=voice_and_music",
  "DESIGN_PLAN_RENDER: Board đã tự render headline hook + stat pills + caption: tắt overlay Format B của plan khi render để không đè stage/pills (cue vẫn nằm trong DesignPlan cho QA)",
  "DESIGN_PLAN_RENDER: Đường mắt: upper_left -> upper_right -> center_left (focal/motion từng scene, caption anchor đối diện)",
  "DESIGN_PLAN_RENDER: M8.10 compose nhận storyboard directive: scene count/timing/representation từ plan lái scene thật qua adapter M8.7 (gộp/tách scene nguồn, giữ model binding); exporter vẫn nhận sceneDurationsSec cùng profile",
  "DESIGN_PLAN_STORYBOARD: DesignPlan storyboard lái compose: 3 scene nguồn → 15 scene plan, representation=concept_explainer, tổng 90s.",
  "DESIGN_PLAN_STORYBOARD: Plan nhiều scene hơn compose: scene tách dùng lại model binding thật của scene nguồn.",
  "Subtitle auto-repair: cue 1",
  "Subtitle auto-repair: cue 2",
  "Subtitle auto-repair: cue 3",
  "Auto-repair lesson recorded (3 compound split(s) fixed before render)",
];

test("Chameleon warnings: 14 raw lines become 3 user lines", () => {
  const { userWarnings, debugWarnings } = presentWarnings(CHAMELEON);
  assert.equal(userWarnings.length, 3);
  assert.match(userWarnings[0]!, /còn 5 lượt/);
  assert.match(userWarnings[1]!, /ngoài danh sách có sẵn/);
  assert.match(userWarnings[2]!, /tự sửa 3 chỗ/);
  // Internals preserved for provenance, deduplicated.
  assert.ok(debugWarnings.some((w) => w.startsWith("P1_COVERAGE_LEGACY")));
  assert.ok(debugWarnings.some((w) => w.startsWith("DESIGN_PLAN_RENDER")));
  assert.equal(new Set(debugWarnings).size, debugWarnings.length);
  // No raw internal codes in user lines.
  for (const line of userWarnings) assert.doesNotMatch(line, /^[A-Z][A-Z0-9_]{2,}:/);
});

test("duplicate user warnings collapse to one", () => {
  const { userWarnings } = presentWarnings([
    "SaaS credits low: 5 remaining on plan free",
    "SaaS credits low: 5 remaining on plan free",
  ]);
  assert.equal(userWarnings.length, 1);
});
